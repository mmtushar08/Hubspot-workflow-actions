import { prisma } from '../../lib/prisma';
import { sendWhatsAppMessage } from '../whatsapp/whatsapp.service';
import { emitToConversation } from '../../lib/websocket';
import { logger } from '../../lib/logger';

export async function getMessages(
  conversationId: string,
  organizationId: string,
  cursor?: string,
  limit = 50,
) {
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
    include: {
      sentByUser: { select: { id: true, name: true, avatarUrl: true } },
    },
    orderBy: { sentAt: 'desc' },
    take: limit + 1,
  });

  const hasMore = messages.length > limit;
  const items = hasMore ? messages.slice(0, limit) : messages;

  return {
    messages: items.reverse(),
    hasMore,
    nextCursor: hasMore ? items[0].sentAt.toISOString() : null,
  };
}

export async function sendMessage(
  conversationId: string,
  organizationId: string,
  userId: string,
  content: string,
) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, organizationId },
    include: {
      whatsappAccount: true,
    },
  });

  if (!conversation) throw new Error('Conversation not found');

  const pending = await prisma.message.create({
    data: {
      conversationId,
      direction: 'OUTBOUND',
      type: 'TEXT',
      content,
      status: 'PENDING',
      sentByUserId: userId,
    },
  });

  emitToConversation(conversationId, 'message:new', { conversationId, message: pending });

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

    const waMessageId = result.messages[0]?.id;
    const updated = await prisma.message.update({
      where: { id: pending.id },
      data: { status: 'SENT', whatsappMsgId: waMessageId ?? null },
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

    return updated;
  } catch (err) {
    await prisma.message.update({
      where: { id: pending.id },
      data: { status: 'FAILED', errorCode: 'SEND_FAILED' },
    });
    logger.error('Failed to send message', { err: String(err), conversationId });
    throw err;
  }
}

export async function sendTemplateMessage(
  conversationId: string,
  organizationId: string,
  userId: string,
  templateName: string,
  language: string,
  components: unknown[],
) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, organizationId },
    include: { whatsappAccount: true },
  });
  if (!conversation) throw new Error('Conversation not found');

  const pending = await prisma.message.create({
    data: {
      conversationId,
      direction: 'OUTBOUND',
      type: 'TEMPLATE',
      content: `[Template: ${templateName}]`,
      status: 'PENDING',
      sentByUserId: userId,
      metadata: { templateName, language, components } as object,
    },
  });

  emitToConversation(conversationId, 'message:new', { conversationId, message: pending });

  const result = await sendWhatsAppMessage(
    conversation.whatsappAccount.phoneNumberId,
    conversation.whatsappAccount.accessToken,
    {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: conversation.contactPhone,
      type: 'template',
      template: {
        name: templateName,
        language: { code: language },
        components: components as never,
      },
    },
  );

  const waMessageId = result.messages[0]?.id;
  const updated = await prisma.message.update({
    where: { id: pending.id },
    data: { status: 'SENT', whatsappMsgId: waMessageId ?? null },
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: { lastMessageAt: new Date() },
  });

  return updated;
}
