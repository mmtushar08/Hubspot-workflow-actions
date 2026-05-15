import { memo } from 'react';
import { cn } from '../../lib/utils';
import { Avatar } from '../ui/Avatar';
import { InboxConversation } from '../../types/inbox';
import { formatMessageTime, truncate } from '../../lib/utils';

interface Props {
  conversation: InboxConversation;
  isActive: boolean;
  onClick: () => void;
}

function StatusDot({ status }: { status: string }) {
  const colors: Record<string, string> = {
    OPEN:     'bg-green-400',
    PENDING:  'bg-yellow-400',
    RESOLVED: 'bg-gray-300',
    SPAM:     'bg-red-400',
  };
  return <span className={cn('w-2 h-2 rounded-full flex-shrink-0', colors[status] ?? 'bg-gray-300')} />;
}

export const ConversationItem = memo(function ConversationItem({
  conversation: c,
  isActive,
  onClick,
}: Props) {
  const name = c.contactName ?? c.contactPhone;
  const hasUnread = c.unreadCount > 0;

  return (
    <button
      onClick={onClick}
      className={cn(
        'w-full flex items-start gap-3 px-4 py-3 text-left transition-colors border-b border-gray-100/80',
        isActive
          ? 'bg-brand-50 border-l-2 border-l-brand-500'
          : 'hover:bg-gray-50 border-l-2 border-l-transparent',
      )}
    >
      {/* Avatar */}
      <div className="relative flex-shrink-0 mt-0.5">
        <Avatar name={name} size="md" />
        <span className="absolute -bottom-0.5 -right-0.5">
          <StatusDot status={c.status} />
        </span>
      </div>

      {/* Body */}
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-2 mb-0.5">
          <p className={cn('text-sm truncate', hasUnread ? 'font-semibold text-gray-900' : 'font-medium text-gray-800')}>
            {name}
          </p>
          {c.lastMessage && (
            <span className={cn('text-[11px] flex-shrink-0', hasUnread ? 'text-brand-600 font-medium' : 'text-gray-400')}>
              {formatMessageTime(c.lastMessage.sentAt)}
            </span>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className={cn('text-xs truncate', hasUnread ? 'text-gray-700 font-medium' : 'text-gray-500')}>
            {c.lastMessage ? (
              <>
                {c.lastMessage.direction === 'OUTBOUND' && (
                  <span className="text-gray-400 mr-0.5">You: </span>
                )}
                {truncate(c.lastMessage.content, 50)}
              </>
            ) : (
              <span className="italic text-gray-400">No messages yet</span>
            )}
          </p>

          {hasUnread && (
            <span className="flex-shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-brand-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
              {c.unreadCount > 99 ? '99+' : c.unreadCount}
            </span>
          )}
        </div>

        {/* Tags */}
        {c.tags.length > 0 && (
          <div className="flex gap-1 mt-1.5 flex-wrap">
            {c.tags.slice(0, 3).map(({ tag }) => (
              <span
                key={tag.id}
                className="text-[10px] px-1.5 py-0.5 rounded-full font-medium leading-none"
                style={{ backgroundColor: tag.color + '22', color: tag.color }}
              >
                {tag.name}
              </span>
            ))}
          </div>
        )}
      </div>
    </button>
  );
});
