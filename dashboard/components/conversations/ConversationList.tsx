'use client';

import { Search, Filter } from 'lucide-react';
import { ConversationItem } from './ConversationItem';
import { ConversationSkeleton } from '../ui/Skeleton';
import { Input } from '../ui/Input';
import { useConversations } from '../../hooks/useConversations';
import { useConversationStore, useAppStore } from '../../stores/app.store';
import { ConversationStatus } from '../../types';

const STATUS_FILTERS: Array<{ label: string; value?: ConversationStatus }> = [
  { label: 'All' },
  { label: 'Open',     value: 'OPEN' },
  { label: 'Pending',  value: 'PENDING' },
  { label: 'Resolved', value: 'RESOLVED' },
];

export function ConversationList() {
  const { filter, setFilter } = useConversationStore();
  const { activeConversationId, setActiveConversation } = useAppStore();
  const { data, isLoading } = useConversations();

  return (
    <div className="flex flex-col h-full w-80 bg-white border-r border-gray-200 flex-shrink-0">
      {/* Search */}
      <div className="px-4 py-3 border-b border-gray-100">
        <Input
          placeholder="Search conversations…"
          value={filter.search}
          onChange={(e) => setFilter({ search: e.target.value })}
          leftIcon={<Search className="w-4 h-4" />}
        />
      </div>

      {/* Status filter */}
      <div className="flex items-center gap-1 px-4 py-2 border-b border-gray-100 overflow-x-auto scrollbar-none">
        {STATUS_FILTERS.map(({ label, value }) => (
          <button
            key={label}
            onClick={() => setFilter({ status: value })}
            className={`flex-shrink-0 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
              filter.status === value
                ? 'bg-brand-600 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          Array.from({ length: 6 }).map((_, i) => <ConversationSkeleton key={i} />)
        ) : data?.conversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-center px-4">
            <p className="text-sm text-gray-500">No conversations found</p>
            {filter.search && (
              <button
                onClick={() => setFilter({ search: '' })}
                className="mt-2 text-xs text-brand-600 hover:underline"
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          data?.conversations.map((c) => (
            <ConversationItem
              key={c.id}
              conversation={c}
              active={c.id === activeConversationId}
              onClick={() => setActiveConversation(c.id)}
            />
          ))
        )}
      </div>

      {/* Pagination summary */}
      {data && data.total > 0 && (
        <div className="px-4 py-2 border-t border-gray-100 text-xs text-gray-400 text-center">
          {data.conversations.length} of {data.total} conversations
        </div>
      )}
    </div>
  );
}
