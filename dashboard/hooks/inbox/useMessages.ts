'use client';

import { useInfiniteQuery, useMutation, useQueryClient, InfiniteData } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { inboxApi } from '../../lib/inbox-api';
import {
  InboxMessage,
  ListMessagesResponse,
  MessageStatus,
  WsMessageNew,
  WsMessageStatus,
} from '../../types/inbox';

type MessagesInfinite = InfiniteData<ListMessagesResponse>;

const qKey = (id: string) => ['inbox:messages', id];

// ─── Read messages (infinite scroll upward) ───────────────────────────────────

export function useMessages(conversationId: string | null) {
  const query = useInfiniteQuery({
    queryKey: qKey(conversationId ?? ''),
    queryFn: ({ pageParam }) =>
      inboxApi.messages.list(conversationId!, {
        cursor: pageParam as string | undefined,
        limit: 50,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: !!conversationId,
  });

  const messages: InboxMessage[] = query.data?.pages.flatMap((p) => p.messages) ?? [];

  return { ...query, messages };
}

// ─── WebSocket message appending ──────────────────────────────────────────────

export function useMessageSocketSync(
  conversationId: string | null,
  on: <T>(event: string, handler: (data: T) => void) => () => void,
) {
  const qc = useQueryClient();
  const convId = conversationId;

  useEffect(() => {
    if (!convId) return;

    const offNew = on<WsMessageNew>('message:new', ({ message }) => {
      qc.setQueryData<MessagesInfinite>(qKey(convId), (old) => {
        if (!old) return old;
        const lastPage = old.pages[old.pages.length - 1];
        // Deduplicate
        if (lastPage.messages.some((m) => m.id === message.id)) return old;
        return {
          ...old,
          pages: [
            ...old.pages.slice(0, -1),
            {
              ...lastPage,
              messages: [...lastPage.messages, message],
            },
          ],
        };
      });
    });

    const offStatus = on<WsMessageStatus>('message:status', ({ messageId, status, whatsappMsgId, errorCode }) => {
      qc.setQueryData<MessagesInfinite>(qKey(convId), (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            messages: page.messages.map((m) =>
              m.id === messageId
                ? {
                    ...m,
                    status: status as MessageStatus,
                    ...(whatsappMsgId && { whatsappMsgId }),
                    ...(errorCode && { errorCode }),
                  }
                : m,
            ),
          })),
        };
      });
    });

    return () => {
      offNew();
      offStatus();
    };
  }, [convId, on, qc]);
}

// ─── Send message ─────────────────────────────────────────────────────────────

export function useSendMessage(conversationId: string) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (content: string) =>
      inboxApi.messages.send(conversationId, content),
    onSuccess: (msg) => {
      // Confirmed message from server replaces the optimistic one
      qc.setQueryData<MessagesInfinite>(qKey(conversationId), (old) => {
        if (!old) return old;
        const lastPage = old.pages[old.pages.length - 1];
        const exists = lastPage.messages.some((m) => m.id === msg.id);
        if (exists) return old;
        return {
          ...old,
          pages: [
            ...old.pages.slice(0, -1),
            { ...lastPage, messages: [...lastPage.messages, msg] },
          ],
        };
      });
      // Refresh conversation list to update lastMessage
      qc.invalidateQueries({ queryKey: ['inbox:conversations'], exact: false });
    },
  });
}
