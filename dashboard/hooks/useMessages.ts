'use client';

import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { messagesApi } from '../lib/api';
import { Message } from '../types';
import { useWebSocket } from './useWebSocket';
import { useAppStore } from '../stores/app.store';

export function useMessages(conversationId: string) {
  const { on, subscribeConversation } = useWebSocket(
    useAppStore((s) => s.currentUser?.id ?? ''),
  );
  const qc = useQueryClient();

  const query = useInfiniteQuery({
    queryKey: ['messages', conversationId],
    queryFn: ({ pageParam }) =>
      messagesApi.list(conversationId, { cursor: pageParam as string | undefined }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: !!conversationId,
  });

  useEffect(() => {
    if (!conversationId) return;

    const unsub = subscribeConversation(conversationId);

    const offNew = on<{ conversationId: string; message: Message }>('message:new', (data) => {
      if (data.conversationId !== conversationId) return;
      qc.setQueryData(['messages', conversationId], (old: unknown) => {
        if (!old) return old;
        const prev = old as { pages: Array<{ messages: Message[] }>; pageParams: unknown[] };
        const lastPage = prev.pages[prev.pages.length - 1];
        return {
          ...prev,
          pages: [
            ...prev.pages.slice(0, -1),
            { ...lastPage, messages: [...lastPage.messages, data.message] },
          ],
        };
      });
    });

    const offStatus = on<{ messageId: string; status: string }>('message:status', (data) => {
      qc.setQueryData(['messages', conversationId], (old: unknown) => {
        if (!old) return old;
        const prev = old as { pages: Array<{ messages: Message[] }>; pageParams: unknown[] };
        return {
          ...prev,
          pages: prev.pages.map((page) => ({
            ...page,
            messages: page.messages.map((m) =>
              m.id === data.messageId ? { ...m, status: data.status } : m,
            ),
          })),
        };
      });
    });

    return () => {
      unsub();
      offNew();
      offStatus();
    };
  }, [conversationId, on, subscribeConversation, qc]);

  const allMessages = query.data?.pages.flatMap((p) => p.messages) ?? [];

  return { ...query, messages: allMessages };
}

export function useSendMessage(conversationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (content: string) => messagesApi.sendText(conversationId, content),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
}

export function useSendTemplate(conversationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { templateName: string; language: string; components: unknown[] }) =>
      messagesApi.sendTemplate(conversationId, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
}
