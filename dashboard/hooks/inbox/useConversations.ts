'use client';

import {
  useInfiniteQuery,
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { inboxApi } from '../../lib/inbox-api';
import { ConversationStatus, InboxConversation } from '../../types/inbox';

const QUERY_KEY = 'inbox:conversations';

// ─── List (cursor-paginated) ──────────────────────────────────────────────────

export function useConversations(filter: {
  status?: ConversationStatus;
  search?: string;
} = {}) {
  return useInfiniteQuery({
    queryKey: [QUERY_KEY, filter],
    queryFn: ({ pageParam }) =>
      inboxApi.conversations.list({
        status: filter.status,
        search: filter.search || undefined,
        cursor: pageParam as string | undefined,
        limit: 30,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: (data) => ({
      ...data,
      conversations: data.pages.flatMap((p) => p.conversations),
    }),
  });
}

// ─── Single conversation (for contact panel) ──────────────────────────────────

export function useConversation(id: string | null) {
  return useQuery({
    queryKey: ['inbox:conversation', id],
    queryFn: () => inboxApi.conversations.get(id!),
    enabled: !!id,
    staleTime: 30_000,
  });
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export function useOptimisticConversationUpdate() {
  const qc = useQueryClient();

  return (id: string, patch: Partial<InboxConversation>) => {
    qc.setQueriesData<ReturnType<typeof useConversations>['data']>(
      { queryKey: [QUERY_KEY], exact: false },
      (old) => {
        if (!old) return old;
        return {
          ...old,
          conversations: old.conversations.map((c) =>
            c.id === id ? { ...c, ...patch } : c,
          ),
        };
      },
    );
  };
}

export function useMarkConversationRead() {
  const patch = useOptimisticConversationUpdate();
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      patch(id, { unreadCount: 0 });
      // No dedicated endpoint; unread is managed server-side on message events.
      // Invalidate so the count stays consistent after refresh.
      await qc.invalidateQueries({ queryKey: ['inbox:conversation', id] });
    },
  });
}
