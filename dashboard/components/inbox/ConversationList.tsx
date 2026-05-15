'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { Search, RefreshCw, AlertCircle } from 'lucide-react';
import { ConversationItem } from './ConversationItem';
import { Input } from '../ui/Input';
import { cn } from '../../lib/utils';
import { useConversations } from '../../hooks/inbox/useConversations';
import { ConversationStatus, InboxFilter } from '../../types/inbox';

// ─── Loading skeleton ─────────────────────────────────────────────────────────

function ConversationSkeleton() {
  return (
    <div className="flex items-start gap-3 px-4 py-3 border-b border-gray-100 animate-pulse">
      <div className="w-10 h-10 rounded-full bg-gray-200 flex-shrink-0" />
      <div className="flex-1 space-y-2 pt-1">
        <div className="flex justify-between">
          <div className="h-3.5 bg-gray-200 rounded w-28" />
          <div className="h-3 bg-gray-200 rounded w-10" />
        </div>
        <div className="h-3 bg-gray-200 rounded w-44" />
      </div>
    </div>
  );
}

// ─── Status filter tabs ───────────────────────────────────────────────────────

const STATUS_TABS: Array<{ label: string; value?: ConversationStatus }> = [
  { label: 'All' },
  { label: 'Open',     value: 'OPEN' },
  { label: 'Pending',  value: 'PENDING' },
  { label: 'Resolved', value: 'RESOLVED' },
];

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  activeId: string | null;
  onSelect: (id: string) => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function ConversationList({ activeId, onSelect }: Props) {
  const [filter, setFilter] = useState<InboxFilter>({ search: '' });
  const bottomSentinelRef = useRef<HTMLDivElement>(null);

  const {
    data,
    isLoading,
    isError,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useConversations({ status: filter.status, search: filter.search });

  const conversations = data?.conversations ?? [];

  // Infinite scroll via IntersectionObserver
  useEffect(() => {
    const el = bottomSentinelRef.current;
    if (!el || !hasNextPage) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) fetchNextPage(); },
      { threshold: 0.1 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasNextPage, fetchNextPage]);

  const setStatus = useCallback((s?: ConversationStatus) => {
    setFilter((f) => ({ ...f, status: s }));
  }, []);

  return (
    <div className="flex flex-col h-full w-[320px] min-w-[280px] bg-white border-r border-gray-200 flex-shrink-0">
      {/* Header */}
      <div className="px-4 pt-4 pb-3 border-b border-gray-100">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-gray-900 text-[15px]">Conversations</h2>
          <button
            onClick={() => refetch()}
            className="p-1.5 rounded-md text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <Input
          placeholder="Search name or number…"
          value={filter.search}
          onChange={(e) => setFilter((f) => ({ ...f, search: e.target.value }))}
          leftIcon={<Search className="w-4 h-4" />}
        />

        {/* Status tabs */}
        <div className="flex gap-1 mt-3 overflow-x-auto scrollbar-none">
          {STATUS_TABS.map(({ label, value }) => (
            <button
              key={label}
              onClick={() => setStatus(value)}
              className={cn(
                'flex-shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-colors',
                filter.status === value
                  ? 'bg-brand-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* List body */}
      <div className="flex-1 overflow-y-auto">
        {/* Error state */}
        {isError && (
          <div className="flex flex-col items-center justify-center gap-2 py-12 px-4 text-center">
            <AlertCircle className="w-8 h-8 text-red-400" />
            <p className="text-sm text-gray-500">Failed to load conversations</p>
            <button
              onClick={() => refetch()}
              className="text-xs text-brand-600 hover:underline"
            >
              Try again
            </button>
          </div>
        )}

        {/* Loading skeleton */}
        {isLoading && !isError &&
          Array.from({ length: 8 }).map((_, i) => <ConversationSkeleton key={i} />)
        }

        {/* Empty state */}
        {!isLoading && !isError && conversations.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-1 py-16 px-4 text-center">
            <p className="text-sm font-medium text-gray-500">No conversations</p>
            {filter.search && (
              <button
                onClick={() => setFilter((f) => ({ ...f, search: '' }))}
                className="text-xs text-brand-600 hover:underline"
              >
                Clear search
              </button>
            )}
          </div>
        )}

        {/* Conversation rows */}
        {!isLoading &&
          conversations.map((c) => (
            <ConversationItem
              key={c.id}
              conversation={c}
              isActive={c.id === activeId}
              onClick={() => onSelect(c.id)}
            />
          ))}

        {/* Infinite scroll sentinel */}
        <div ref={bottomSentinelRef} className="h-4">
          {isFetchingNextPage && (
            <div className="flex justify-center py-2">
              <div className="w-5 h-5 border-2 border-gray-200 border-t-brand-500 rounded-full animate-spin" />
            </div>
          )}
        </div>
      </div>

      {/* Footer count */}
      {!isLoading && conversations.length > 0 && (
        <div className="px-4 py-2 border-t border-gray-100 text-[11px] text-gray-400 text-center">
          {conversations.length} conversations{hasNextPage ? ' (scroll for more)' : ''}
        </div>
      )}
    </div>
  );
}
