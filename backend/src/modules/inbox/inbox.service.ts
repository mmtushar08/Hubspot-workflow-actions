import { prisma } from '../../lib/prisma';
import { sendWhatsAppMessage } from '../whatsapp/whatsapp.service';
import { emitToConversation, emitToOrg } from '../../lib/websocket';
import { logger } from '../../lib/logger';
import { ConversationStatus } from '@prisma/client';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ListConversationsParams {
  organizationId: string;
  status?: ConversationStatus;
  search?: string;
  cursor?: string;
  limit?: number;
}

export interface GetMessagesParams {
  conversationId: string;
  organizationId: string;
  cursor?: string;
  limit?: number;
}

export interface SendMessageParams {
  conversationId: string;
  organizationId: string;
  userId: string;
  content: string;
}

// ─── Service functions ────────────────────────────────────────────────────────

export async function listConversations(params: ListConversationsParams) {
  const { organizationId, status, search, cursor, limit = 30 } = params;

  const where = {
    organizationId,
    ...(status && { status }),
    ...(search && {
      OR: [
        { contactPhone: { contains: search } },
        { contactName: { contains: search, mode: 'insensitive' as const } },
      ],
    }),
    ...(cursor && { lastMessageAt: { lt: new Date(cursor) } }),
  };

  const rows = await prisma.conversation.findMany({
    where,
    select: {
      id: true,
      contactPhone: true,
      contactName: true,
      hubspotContactId: true,
      status: true,
      unreadCount: true,
      lastMessageAt: true,
      createdAt: true,
      assignedUser: {
        select: { id: true, name: true, avatarUrl: true },
      },
      tags: {
        select: { tag: { select: { id: true, name: true, color: true } } },
      },
      whatsappAccount: {
        select: { id: true, phoneNumber: true, displayName: true },
      },
      messages: {
        orderBy: { sentAt: 'desc' },
        take: 1,
        select: {
          id: true,
          content: true,
          direction: true,
          type: true,
          status: true,
          sentAt: true,
        },
      },
    },
    orderBy: { lastMessageAt: 'desc' },
    take: limit + 1,
  });

  const hasNextPage = rows.length > limit;
  const items = hasNextPage ? rows.slice(0, limit) : rows;

  return {
    conversations: items.map((c) => ({
      ...c,
      lastMessage: c.messages[0] ?? null,
      messages: undefined,
    })),
    nextCursor: hasNextPage
      ? items[items.length - 1].lastMessageAt?.toISOString() ?? null
      : null,
    hasNextPage,
  };
}

export async function getConversationWithContact(id: string, organizationId: string) {
  const [conversation, contactMapping] = await Promise.all([
    prisma.conversation.findFirst({
      where: { id, organizationId },
      select: {
        id: true,
        contactPhone: true,
        contactName: true,
        hubspotContactId: true,
        hubspotDealId: true,
        status: true,
        unreadCount: true,
        lastMessageAt: true,
        createdAt: true,
        updatedAt: true,
        assignedUser: { select: { id: true, name: true, avatarUrl: true, email: true } },
        whatsappAccount: { select: { id: true, phoneNumber: true, displayName: true } },
        tags: { select: { tag: { select: { id: true, name: true, color: true } } } },
      },
    }),
    prisma.contactMapping.findFirst({
      where: { organizationId, whatsappPhone: { not: undefined } },
    }),
  ]);

  if (!conversation) return null;

  const mapping = conversation.contactPhone
    ? await prisma.contactMapping.findUnique({
        where: {
          organizationId_whatsappPhone: {
            organizationId,
            whatsappPhone: conversation.contactPhone,
          },
        },
      })
    : null;

  return { ...conversation, contactMapping: mapping };
}

export async function getMessages(params: GetMessagesParams) {
  const { conversationId, organizationId, cursor, limit = 50 } = params;

  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, organizationId },
    select: { id: true },
  });
  if (!conversation) return null;

  const messages = await prisma.message.findMany({
    where: {
      conversationId,
      ...(cursor && { sentAt: { lt: new Date(cursor) } }),
    },
    select: {
      id: true,
      conversationId: true,
      whatsappMsgId: true,
      direction: true,
      type: true,
      content: true,
      mediaUrl: true,
      mediaType: true,
      status: true,
      errorCode: true,
      sentAt: true,
      deliveredAt: true,
      readAt: true,
      sentByUser: { select: { id: true, name: true, avatarUrl: true } },
    },
    orderBy: { sentAt: 'desc' },
    take: limit + 1,
  });

  const hasNextPage = messages.length > limit;
  const items = hasNextPage ? messages.slice(0, limit) : messages;

  // Reverse so oldest is first for display
  return {
    messages: items.reverse(),
    nextCursor: hasNextPage ? items[0].sentAt.toISOString() : null,
    hasNextPage,
  };
}

export async function sendMessage(params: SendMessageParams) {
  const { conversationId, organizationId, userId, content } = params;

  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, organizationId },
    include: { whatsappAccount: true },
  });
  if (!conversation) throw Object.assign(new Error('Conversation not found'), { status: 404 });
  if (conversation.status === 'RESOLVED') {
    throw Object.assign(new Error('Conversation is resolved'), { status: 422 });
  }

  // Create optimistic message record
  const pending = await prisma.message.create({
    data: {
      conversationId,
      direction: 'OUTBOUND',
      type: 'TEXT',
      content,
      status: 'PENDING',
      sentByUserId: userId === 'system' ? null : userId,
    },
    select: {
      id: true,
      conversationId: true,
      whatsappMsgId: true,
      direction: true,
      type: true,
      content: true,
      mediaUrl: true,
      mediaType: true,
      status: true,
      errorCode: true,
      sentAt: true,
      deliveredAt: true,
      readAt: true,
      sentByUser: { select: { id: true, name: true, avatarUrl: true } },
    },
  });

  emitToConversation(conversationId, 'message:new', { message: pending });

  // Dispatch to WhatsApp API (non-blocking for response, but we await result)
  try {
    const result = await sendWhatsAppMessage(
      conversation.whatsappAccount.phoneNumberId,
      conversation.whatsappAccount.accessToken,
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: conversation.contactPhone,
        type: 'text',
        text: { body: content },
      },
    );

    const waMessageId = result.messages[0]?.id ?? null;
    const confirmed = await prisma.message.update({
      where: { id: pending.id },
      data: { status: 'SENT', whatsappMsgId: waMessageId },
      select: {
        id: true,
        conversationId: true,
        whatsappMsgId: true,
        direction: true,
        type: true,
        content: true,
        mediaUrl: true,
        mediaType: true,
        status: true,
        errorCode: true,
        sentAt: true,
        deliveredAt: true,
        readAt: true,
        sentByUser: { select: { id: true, name: true, avatarUrl: true } },
      },
    });

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: new Date() },
    });

    emitToConversation(conversationId, 'message:status', {
      messageId: pending.id,
      status: 'SENT',
      whatsappMsgId: waMessageId,
    });
    emitToOrg(organizationId, 'conversation:updated', { conversationId });

    return confirmed;
  } catch (err) {
    const errorCode = (err as Error & { code?: string }).code ?? 'SEND_FAILED';
    await prisma.message.update({
      where: { id: pending.id },
      data: { status: 'FAILED', errorCode },
    });
    emitToConversation(conversationId, 'message:status', {
      messageId: pending.id,
      status: 'FAILED',
      errorCode,
    });
    logger.error('Message send failed', { conversationId, err: String(err) });
    throw err;
  }
}

export async function upsertContactMapping(
  organizationId: string,
  whatsappPhone: string,
  data: {
    hubspotContactId: string;
    hubspotPortalId: string;
    displayName?: string;
    email?: string;
    company?: string;
    lifecycleStage?: string;
  },
) {
  return prisma.contactMapping.upsert({
    where: { organizationId_whatsappPhone: { organizationId, whatsappPhone } },
    create: { organizationId, whatsappPhone, ...data, syncedAt: new Date() },
    update: { ...data, syncedAt: new Date() },
  });
}
