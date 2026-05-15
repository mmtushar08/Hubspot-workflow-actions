'use client';

import { cn, formatMessageTime, truncate } from '../../lib/utils';
import { Avatar } from '../ui/Avatar';
import { StatusBadge } from '../ui/Badge';
import { Conversation } from '../../types';

interface ConversationItemProps {
  conversation: Conversation;
  active?: boolean;
  onClick: () => void;
}

export function ConversationItem({ conversation: c, active, onClick }: ConversationItemProps) {
  const displayName = c.contactName ?? c.contactPhone;
  const lastContent = c.lastMessage?.content ?? 'No messages yet';
  const isInbound = c.lastMessage?.direction === 'INBOUND';

  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full flex items-start gap-3 px-4 py-3.5 text-left border-b border-gray-100 transition-colors hover:bg-gray-50',
        active && 'bg-brand-50 border-brand-100 hover:bg-brand-50',
      )}
    >
      <Avatar name={displayName} size="md" />

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className={cn('text-sm font-medium truncate', active ? 'text-brand-900' : 'text-gray-900')}>
              {displayName}
            </p>
            <p className="text-xs text-gray-500 truncate mt-0.5">
              {c.contactPhone}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 flex-shrink-0">
            {c.lastMessage && (
              <span className="text-xs text-gray-400">
                {formatMessageTime(c.lastMessage.sentAt)}
              </span>
            )}
            <StatusBadge status={c.status} />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 mt-1.5">
          <p className={cn('text-xs truncate flex-1', c.unreadCount > 0 ? 'text-gray-700 font-medium' : 'text-gray-500')}>
            {!isInbound && <span className="text-gray-400 mr-0.5">You: </span>}
            {truncate(lastContent, 55)}
          </p>
          {c.unreadCount > 0 && (
            <span className="flex-shrink-0 min-w-[20px] h-5 px-1.5 rounded-full bg-brand-600 text-white text-xs font-bold flex items-center justify-center">
              {c.unreadCount > 99 ? '99+' : c.unreadCount}
            </span>
          )}
        </div>

        {c.tags.length > 0 && (
          <div className="flex items-center gap-1 mt-1.5 flex-wrap">
            {c.tags.slice(0, 3).map(({ tag }) => (
              <span
                key={tag.id}
                className="text-xs px-1.5 py-0.5 rounded-full font-medium"
                style={{ backgroundColor: tag.color + '20', color: tag.color }}
              >
                {tag.name}
              </span>
            ))}
          </div>
        )}
      </div>
    </button>
  );
}
