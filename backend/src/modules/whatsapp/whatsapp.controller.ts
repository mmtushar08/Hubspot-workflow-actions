import { Request, Response, NextFunction } from 'express';
import { prisma } from '../../lib/prisma';
import { logger } from '../../lib/logger';
import { encrypt } from '../../lib/encryption';
import { env } from '../../config/env';
import {
  ValidationError,
  NotFoundError,
  UnauthorizedError,
  ConflictError,
  ExternalServiceError,
} from '../../lib/errors';
import { validateWebhookSignature, processWebhookPayload } from './whatsapp.webhook';
import { sendMessage, sendTemplateMessage } from '../messages/messages.service';
import { sendMessageSchema, SendMessageResponse } from './dto/send-message.dto';
import { webhookVerifyQuerySchema } from './dto/webhook.dto';
import { connectAccountSchema } from './dto/account.dto';
import { WAWebhookEntry } from './whatsapp.types';

// ─── Controller ───────────────────────────────────────────────────────────────
//
// Handles HTTP: parse → validate → delegate to service → format response.
// No business logic lives here; all side effects belong in the service layer.

class WhatsAppController {

  // ─── Webhook: GET (Meta verification challenge) ───────────────────────────

  verifyWebhook = (req: Request, res: Response): void => {
    const parsed = webhookVerifyQuerySchema.safeParse(req.query);

    if (
      !parsed.success ||
      parsed.data['hub.mode'] !== 'subscribe' ||
      parsed.data['hub.verify_token'] !== env.WHATSAPP_WEBHOOK_VERIFY_TOKEN
    ) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    res.status(200).send(parsed.data['hub.challenge']);
  };

  // ─── Webhook: POST (incoming messages + status updates) ───────────────────
  //
  // Meta requires a 200 response within 20 s — ACK first, then process.

  handleWebhookEvent = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    if (!validateWebhookSignature(req)) {
      next(new UnauthorizedError('Invalid webhook signature'));
      return;
    }

    // Acknowledge immediately
    res.status(200).json({ received: true });

    const body = req.body as { object: string; entry: WAWebhookEntry[] };
    processWebhookPayload(body).catch((err) =>
      logger.error('WhatsApp webhook processing error', { err: String(err) }),
    );
  };

  // ─── Send message ─────────────────────────────────────────────────────────

  sendMessage = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const parsed = sendMessageSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new ValidationError('Invalid request body', parsed.error.flatten()));
      return;
    }

    const input = parsed.data;
    const { organizationId, userId } = req.auth;

    // Resolve conversation — prefer explicit conversationId, fall back to phone lookup
    const conversation = input.conversationId
      ? await prisma.conversation.findFirst({
          where: { id: input.conversationId, organizationId },
          select: { id: true },
        })
      : await prisma.conversation.findFirst({
          where: { organizationId, contactPhone: input.to },
          orderBy: { lastMessageAt: 'desc' },
          select: { id: true },
        });

    if (!conversation) {
      next(new NotFoundError('Conversation'));
      return;
    }

    try {
      const message =
        input.type === 'text'
          ? await sendMessage(conversation.id, organizationId, userId, input.content)
          : await sendTemplateMessage(
              conversation.id,
              organizationId,
              userId,
              input.templateName,
              input.language,
              input.components,
            );

      const response: SendMessageResponse = {
        messageId: message.id,
        waMessageId: message.whatsappMsgId ?? null,
        conversationId: conversation.id,
        status: message.status,
      };

      res.status(201).json(response);
    } catch (err) {
      next(new ExternalServiceError('WhatsApp API', (err as Error).message));
    }
  };

  // ─── Message status (polling endpoint) ────────────────────────────────────

  getMessageStatus = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const message = await prisma.message.findFirst({
      where: {
        id: req.params.messageId,
        conversation: { organizationId: req.auth.organizationId },
      },
      select: {
        id: true,
        whatsappMsgId: true,
        status: true,
        deliveredAt: true,
        readAt: true,
        errorCode: true,
        sentAt: true,
        direction: true,
        type: true,
      },
    });

    if (!message) {
      next(new NotFoundError('Message'));
      return;
    }

    res.json(message);
  };

  // ─── Accounts ─────────────────────────────────────────────────────────────

  listAccounts = async (
    req: Request,
    res: Response,
    _next: NextFunction,
  ): Promise<void> => {
    const accounts = await prisma.whatsAppAccount.findMany({
      where: { organizationId: req.auth.organizationId },
      select: {
        id: true,
        phoneNumberId: true,
        phoneNumber: true,
        displayName: true,
        status: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(accounts);
  };

  connectAccount = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const parsed = connectAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      next(new ValidationError('Invalid request body', parsed.error.flatten()));
      return;
    }

    const { phoneNumberId, wabaId, phoneNumber, displayName, accessToken, webhookSecret } =
      parsed.data;

    const existing = await prisma.whatsAppAccount.findUnique({ where: { phoneNumberId } });
    if (existing) {
      next(new ConflictError('This phone number is already connected to an account'));
      return;
    }

    const account = await prisma.whatsAppAccount.create({
      data: {
        organizationId: req.auth.organizationId,
        phoneNumberId,
        wabaId,
        phoneNumber,
        displayName,
        accessToken: encrypt(accessToken),
        webhookSecret: encrypt(webhookSecret),
      },
      select: {
        id: true,
        phoneNumberId: true,
        phoneNumber: true,
        displayName: true,
        status: true,
      },
    });

    res.status(201).json(account);
  };

  disconnectAccount = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const account = await prisma.whatsAppAccount.findFirst({
      where: { id: req.params.id, organizationId: req.auth.organizationId },
    });

    if (!account) {
      next(new NotFoundError('Account'));
      return;
    }

    await prisma.whatsAppAccount.delete({ where: { id: account.id } });
    res.status(204).send();
  };
}

export const whatsappController = new WhatsAppController();
