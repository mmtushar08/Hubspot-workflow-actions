'use client';

import { useQuery, useMutation, useQueryClient, useInfiniteQuery } from '@tanstack/react-query';
import { conversationsApi } from '../lib/api';
import { ConversationStatus } from '../types';
import { useConversationStore } from '../stores/app.store';

export function useConversations(page = 1) {
  const filter = useConversationStore((s) => s.filter);
  return useQuery({
    queryKey: ['conversations', filter, page],
    queryFn: () =>
      conversationsApi.list({
        status: filter.status as ConversationStatus | undefined,
        assignedUserId: filter.assignedUserId,
        search: filter.search || undefined,
        page,
        limit: 25,
      }),
    placeholderData: (prev) => prev,
  });
}

export function useConversation(id: string) {
  return useQuery({
    queryKey: ['conversation', id],
    queryFn: () => conversationsApi.get(id),
    enabled: !!id,
  });
}

export function useUpdateConversationStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: ConversationStatus }) =>
      conversationsApi.updateStatus(id, status),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ['conversations'] });
      qc.invalidateQueries({ queryKey: ['conversation', id] });
    },
  });
}

export function useAssignConversation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, userId }: { id: string; userId: string | null }) =>
      conversationsApi.assign(id, userId),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ['conversations'] });
      qc.invalidateQueries({ queryKey: ['conversation', id] });
    },
  });
}

export function useMarkConversationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => conversationsApi.markRead(id),
    onSuccess: (_data, id) => {
      qc.setQueryData(['conversations'], (old: unknown) => {
        if (!old || typeof old !== 'object') return old;
        const data = old as { conversations: Array<{ id: string; unreadCount: number }> };
        return {
          ...data,
          conversations: data.conversations.map((c) =>
            c.id === id ? { ...c, unreadCount: 0 } : c,
          ),
        };
      });
    },
  });
}
