import { Request, Response } from 'express';
import crypto from 'crypto';
import { prisma } from '../../lib/prisma';
import { logger } from '../../lib/logger';
import { emitToConversation, emitToOrg } from '../../lib/websocket';
import { env } from '../../config/env';
import {
  WAWebhookEntry,
  WAIncomingMessage,
  WAStatusUpdate,
  WAContact,
} from './whatsapp.types';
import { runAutomationRules } from '../automation/automation.engine';
import { syncContactToHubSpot } from '../hubspot/hubspot.service';
import { triggerBus } from '../workflow/workflow.triggers';

// ─── Verification ─────────────────────────────────────────────────────────────

export function verifyWebhook(req: Request, res: Response) {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
    res.status(200).send(challenge);
  } else {
    res.status(403).json({ error: 'Forbidden' });
  }
}

// ─── Signature validation ─────────────────────────────────────────────────────

export function validateWebhookSignature(req: Request): boolean {
  const signature = req.headers['x-hub-signature-256'] as string;
  if (!signature) return false;

  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!rawBody) return false;

  const expected = `sha256=${crypto
    .createHmac('sha256', env.WHATSAPP_WEBHOOK_VERIFY_TOKEN)
    .update(rawBody)
    .digest('hex')}`;

  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

// ─── Payload processor (pure business logic, no HTTP) ─────────────────────────
//
// Exported so the controller layer can call it after handling HTTP concerns
// (signature check + 200 ACK) independently.

export async function processWebhookPayload(
  body: { object: string; entry: WAWebhookEntry[] },
): Promise<void> {
  if (body.object !== 'whatsapp_business_account') return;

  for (const entry of body.entry) {
    for (const change of entry.changes) {
      if (change.field !== 'messages') continue;

      const { value } = change;
      const phoneNumberId = value.metadata.phone_number_id;

      const account = await prisma.whatsAppAccount.findUnique({
        where: { phoneNumberId },
        include: { organization: true },
      });

      if (!account) {
        logger.warn('Webhook for unknown phone number id', { phoneNumberId });
        continue;
      }

      await prisma.webhookLog.create({
        data: {
          organizationId: account.organizationId,
          source: 'whatsapp',
          event: change.field,
          payload: change.value as object,
        },
      });

      if (value.messages?.length) {
        for (const message of value.messages) {
          const contact = value.contacts?.find((c) => c.wa_id === message.from);
          await handleIncomingMessage(account, message, contact);
        }
      }

      if (value.statuses?.length) {
        for (const status of value.statuses) {
          await handleStatusUpdate(status);
        }
      }
    }
  }
}

// ─── Legacy express handler (kept for backwards compatibility) ─────────────────

export async function handleWebhookEvent(req: Request, res: Response) {
  if (!validateWebhookSignature(req)) {
    res.status(401).json({ error: 'Invalid signature' });
    return;
  }

  res.status(200).json({ status: 'ok' });

  const body = req.body as { object: string; entry: WAWebhookEntry[] };
  await processWebhookPayload(body).catch((err) =>
    logger.error('WhatsApp webhook processing error', { err: String(err) }),
  );
}

// ─── Incoming message handler ─────────────────────────────────────────────────

async function handleIncomingMessage(
  account: { id: string; organizationId: string },
  message: WAIncomingMessage,
  contact?: WAContact,
) {
  const contactPhone = message.from;
  const contactName = contact?.profile.name;

  const conversation = await prisma.conversation.upsert({
    where: { whatsappAccountId_contactPhone: { whatsappAccountId: account.id, contactPhone } },
    create: {
      organizationId: account.organizationId,
      whatsappAccountId: account.id,
      contactPhone,
      contactName,
      lastMessageAt: new Date(),
      unreadCount: 1,
    },
    update: {
      lastMessageAt: new Date(),
      contactName: contactName ?? undefined,
      status: 'OPEN',
      unreadCount: { increment: 1 },
    },
  });

  const content = extractContent(message);

  const saved = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      whatsappMsgId: message.id,
      direction: 'INBOUND',
      type: mapMessageType(message.type),
      content,
      status: 'DELIVERED',
      sentAt: new Date(parseInt(message.timestamp, 10) * 1000),
      metadata: message as object,
    },
  });

  emitToConversation(conversation.id, 'message:new', { conversationId: conversation.id, message: saved });
  emitToOrg(account.organizationId, 'conversation:updated', {
    conversation: { ...conversation, unreadCount: conversation.unreadCount + 1 },
  });

  syncContactToHubSpot(account.organizationId, contactPhone, contactName).catch((err) =>
    logger.error('HubSpot sync failed', { err: String(err) }),
  );

  runAutomationRules(account.organizationId, 'message.received', {
    conversationId: conversation.id,
    message: saved,
    contact: { phone: contactPhone, name: contactName },
  }).catch((err) => logger.error('Automation run failed', { err: String(err) }));

  triggerBus.dispatch('whatsapp.message.inbound', {
    organizationId: account.organizationId,
    conversationId: conversation.id,
    contactPhone,
    contactName,
    hubspotContactId: conversation.hubspotContactId ?? undefined,
    messageId: saved.id,
    messageContent: saved.content,
    messageType: saved.type,
    whatsappMsgId: saved.whatsappMsgId ?? undefined,
  });
}

// ─── Status update handler ────────────────────────────────────────────────────

async function handleStatusUpdate(status: WAStatusUpdate) {
  if (!status.id) return;

  const updates: Record<string, unknown> = { status: status.status.toUpperCase() };
  if (status.status === 'delivered') updates.deliveredAt = new Date(parseInt(status.timestamp, 10) * 1000);
  if (status.status === 'read') updates.readAt = new Date(parseInt(status.timestamp, 10) * 1000);
  if (status.status === 'failed' && status.errors?.[0]) {
    updates.errorCode = String(status.errors[0].code);
  }

  const msg = await prisma.message.updateMany({
    where: { whatsappMsgId: status.id },
    data: updates,
  });

  if (msg.count > 0) {
    const message = await prisma.message.findFirst({ where: { whatsappMsgId: status.id } });
    if (message) {
      emitToConversation(message.conversationId, 'message:status', {
        messageId: message.id,
        status: status.status.toUpperCase(),
      });
    }
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function extractContent(message: WAIncomingMessage): string {
  if (message.text?.body) return message.text.body;
  if (message.image?.caption) return message.image.caption;
  if (message.video?.caption) return message.video.caption;
  if (message.document?.filename) return message.document.filename;
  if (message.location) return `Location: ${message.location.latitude},${message.location.longitude}`;
  if (message.reaction) return `Reacted: ${message.reaction.emoji}`;
  return `[${message.type}]`;
}

function mapMessageType(type: string): 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT' | 'LOCATION' | 'STICKER' | 'REACTION' | 'INTERACTIVE' {
  const map: Record<string, 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT' | 'LOCATION' | 'STICKER' | 'REACTION' | 'INTERACTIVE'> = {
    text: 'TEXT', image: 'IMAGE', video: 'VIDEO', audio: 'AUDIO',
    document: 'DOCUMENT', location: 'LOCATION', sticker: 'STICKER',
    reaction: 'REACTION', interactive: 'INTERACTIVE',
  };
  return map[type] ?? 'TEXT';
}
