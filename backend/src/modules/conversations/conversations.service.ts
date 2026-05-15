import { prisma } from '../../lib/prisma';
import { ConversationStatus } from '@prisma/client';

export interface ConversationFilters {
  organizationId: string;
  status?: ConversationStatus;
  assignedUserId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export async function listConversations(filters: ConversationFilters) {
  const { organizationId, status, assignedUserId, search, page = 1, limit = 25 } = filters;
  const skip = (page - 1) * limit;

  const where = {
    organizationId,
    ...(status && { status }),
    ...(assignedUserId && { assignedUserId }),
    ...(search && {
      OR: [
        { contactPhone: { contains: search } },
        { contactName: { contains: search, mode: 'insensitive' as const } },
      ],
    }),
  };

  const [conversations, total] = await Promise.all([
    prisma.conversation.findMany({
      where,
      include: {
        assignedUser: { select: { id: true, name: true, avatarUrl: true } },
        tags: { include: { tag: true } },
        messages: {
          orderBy: { sentAt: 'desc' },
          take: 1,
          select: { content: true, direction: true, sentAt: true, type: true },
        },
      },
      orderBy: { lastMessageAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.conversation.count({ where }),
  ]);

  return {
    conversations: conversations.map((c) => ({
      ...c,
      lastMessage: c.messages[0] ?? null,
      messages: undefined,
    })),
    total,
    page,
    limit,
    pages: Math.ceil(total / limit),
  };
}

export async function getConversation(id: string, organizationId: string) {
  return prisma.conversation.findFirst({
    where: { id, organizationId },
    include: {
      whatsappAccount: { select: { id: true, phoneNumber: true, displayName: true } },
      assignedUser: { select: { id: true, name: true, avatarUrl: true } },
      tags: { include: { tag: true } },
    },
  });
}

export async function updateConversationStatus(
  id: string,
  organizationId: string,
  status: ConversationStatus,
) {
  return prisma.conversation.updateMany({
    where: { id, organizationId },
    data: { status },
  });
}

export async function assignConversation(
  id: string,
  organizationId: string,
  userId: string | null,
) {
  return prisma.conversation.updateMany({
    where: { id, organizationId },
    data: { assignedUserId: userId },
  });
}

export async function markConversationRead(id: string, organizationId: string) {
  return prisma.conversation.updateMany({
    where: { id, organizationId },
    data: { unreadCount: 0 },
  });
}

export async function addTagToConversation(conversationId: string, tagId: string) {
  return prisma.conversationTag.upsert({
    where: { conversationId_tagId: { conversationId, tagId } },
    create: { conversationId, tagId },
    update: {},
  });
}

export async function removeTagFromConversation(conversationId: string, tagId: string) {
  return prisma.conversationTag.deleteMany({ where: { conversationId, tagId } });
}
