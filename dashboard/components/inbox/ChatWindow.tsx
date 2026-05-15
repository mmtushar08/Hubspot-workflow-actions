'use client';

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  CheckCircle,
  RefreshCcw,
  MoreVertical,
  ExternalLink,
  AlertCircle,
  ChevronDown,
} from 'lucide-react';
import { format, isToday, isYesterday, isSameDay } from 'date-fns';
import { MessageBubble } from './MessageBubble';
import { MessageInput } from './MessageInput';
import { Avatar } from '../ui/Avatar';
import { cn, formatPhone } from '../../lib/utils';
import { useMessages, useMessageSocketSync } from '../../hooks/inbox/useMessages';
import { useConversation } from '../../hooks/inbox/useConversations';
import { SocketListener } from '../../hooks/inbox/useInboxSocket';
import { InboxMessage } from '../../types/inbox';

// ─── Date separator ───────────────────────────────────────────────────────────

function DateLabel({ date }: { date: Date }) {
  const label = isToday(date)
    ? 'Today'
    : isYesterday(date)
    ? 'Yesterday'
    : format(date, 'MMMM d, yyyy');

  return (
    <div className="flex items-center gap-3 py-3 px-4 select-none">
      <div className="flex-1 h-px bg-gray-200" />
      <span className="text-[11px] text-gray-400 font-medium bg-[#efeae2] px-2">{label}</span>
      <div className="flex-1 h-px bg-gray-200" />
    </div>
  );
}

// ─── Message loading skeleton ─────────────────────────────────────────────────

function MessageSkeleton() {
  return (
    <div className="px-4 py-4 space-y-4">
      {[60, 80, 45, 70, 55].map((w, i) => (
        <div key={i} className={cn('flex', i % 2 === 0 ? 'justify-start' : 'justify-end')}>
          <div
            className="h-10 rounded-2xl bg-gray-200 animate-pulse"
            style={{ width: `${w}%`, maxWidth: 280 }}
          />
        </div>
      ))}
    </div>
  );
}

// ─── Header ───────────────────────────────────────────────────────────────────

interface HeaderProps {
  conversationId: string;
}

function ChatHeader({ conversationId }: HeaderProps) {
  const { data: conv, isLoading } = useConversation(conversationId);

  if (isLoading || !conv) {
    return (
      <div className="h-16 flex items-center px-4 gap-3 border-b border-gray-200 bg-white animate-pulse">
        <div className="w-10 h-10 rounded-full bg-gray-200" />
        <div className="flex-1 space-y-1.5">
          <div className="h-3.5 bg-gray-200 rounded w-32" />
          <div className="h-3 bg-gray-200 rounded w-24" />
        </div>
      </div>
    );
  }

  const name = conv.contactName ?? conv.contactPhone;
  const isResolved = conv.status === 'RESOLVED';

  return (
    <div className="h-16 flex items-center px-4 gap-3 border-b border-gray-200 bg-white flex-shrink-0">
      <Avatar name={name} size="md" />

      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm text-gray-900 truncate">{name}</p>
        <p className="text-xs text-gray-500 truncate">{formatPhone(conv.contactPhone)}</p>
      </div>

      <div className="flex items-center gap-2">
        {conv.hubspotContactId && (
          <a
            href={`https://app.hubspot.com/contacts/0/contact/${conv.hubspotContactId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-orange-600 border border-orange-200 bg-orange-50 rounded-md px-2 py-1 hover:bg-orange-100 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            HubSpot
          </a>
        )}

        {isResolved ? (
          <button className="flex items-center gap-1.5 text-xs text-gray-600 border border-gray-300 rounded-md px-3 py-1.5 hover:bg-gray-50 transition-colors">
            <RefreshCcw className="w-3.5 h-3.5" />
            Reopen
          </button>
        ) : (
          <button className="flex items-center gap-1.5 text-xs text-white bg-brand-600 rounded-md px-3 py-1.5 hover:bg-brand-700 transition-colors">
            <CheckCircle className="w-3.5 h-3.5" />
            Resolve
          </button>
        )}

        <button className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors">
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

// ─── Message list with infinite scroll ───────────────────────────────────────

function insertDateSeparators(messages: InboxMessage[]) {
  const result: Array<{ type: 'date'; date: Date } | { type: 'message'; message: InboxMessage }> = [];
  let lastDate: Date | null = null;

  for (const msg of messages) {
    const msgDate = new Date(msg.sentAt);
    if (!lastDate || !isSameDay(lastDate, msgDate)) {
      result.push({ type: 'date', date: msgDate });
      lastDate = msgDate;
    }
    result.push({ type: 'message', message: msg });
  }

  return result;
}

interface MessageListProps {
  conversationId: string;
  on: SocketListener;
}

function MessageList({ conversationId, on }: MessageListProps) {
  const { messages, isLoading, isError, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useMessages(conversationId);

  // Sync WebSocket events into the query cache
  useMessageSocketSync(conversationId, on);

  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef(0);
  const [showScrollBtn, setShowScrollBtn] = useState(false);

  // Scroll to bottom on initial load and on new outbound messages
  useLayoutEffect(() => {
    if (messages.length && messages.length !== prevCountRef.current) {
      const lastMsg = messages[messages.length - 1];
      const isNewOutbound = lastMsg?.direction === 'OUTBOUND';
      const wasAtBottom = (() => {
        const el = containerRef.current;
        if (!el) return true;
        return el.scrollHeight - el.scrollTop - el.clientHeight < 120;
      })();

      if (isNewOutbound || wasAtBottom || prevCountRef.current === 0) {
        bottomRef.current?.scrollIntoView({ behavior: prevCountRef.current === 0 ? 'instant' : 'smooth' });
      }
      prevCountRef.current = messages.length;
    }
  }, [messages.length]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    setShowScrollBtn(el.scrollHeight - el.scrollTop - el.clientHeight > 200);
  };

  if (isLoading) return <MessageSkeleton />;

  if (isError) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-center px-4">
        <AlertCircle className="w-8 h-8 text-red-400" />
        <p className="text-sm text-gray-500">Failed to load messages</p>
        <button onClick={() => refetch()} className="text-xs text-brand-600 hover:underline">
          Retry
        </button>
      </div>
    );
  }

  const items = insertDateSeparators(messages);

  return (
    <div className="relative flex-1 min-h-0">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="h-full overflow-y-auto py-2 px-3 bg-[#efeae2]"
      >
        {/* Load older messages button */}
        {hasNextPage && (
          <div className="flex justify-center py-2 mb-2">
            <button
              onClick={() => fetchNextPage()}
              disabled={isFetchingNextPage}
              className="text-xs text-gray-500 bg-white hover:bg-gray-50 border border-gray-200 rounded-full px-4 py-1.5 shadow-sm transition-colors"
            >
              {isFetchingNextPage ? 'Loading…' : 'Load older messages'}
            </button>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full py-16 text-center gap-2">
            <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm">
              <span className="text-3xl">💬</span>
            </div>
            <p className="text-sm font-medium text-gray-500">No messages yet</p>
            <p className="text-xs text-gray-400">Send the first message below</p>
          </div>
        ) : (
          items.map((item, i) =>
            item.type === 'date' ? (
              <DateLabel key={`date-${i}`} date={item.date} />
            ) : (
              <MessageBubble key={item.message.id} message={item.message} />
            ),
          )
        )}

        <div ref={bottomRef} className="h-1" />
      </div>

      {/* Scroll-to-bottom FAB */}
      {showScrollBtn && (
        <button
          onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' })}
          className="absolute bottom-4 right-4 w-8 h-8 bg-white rounded-full shadow-md border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50 transition-colors animate-fade-in"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

// ─── ChatWindow ───────────────────────────────────────────────────────────────

interface ChatWindowProps {
  conversationId: string;
  on: SocketListener;
}

export function ChatWindow({ conversationId, on }: ChatWindowProps) {
  const { data: conv } = useConversation(conversationId);
  const isResolved = conv?.status === 'RESOLVED';

  return (
    <div className="flex flex-col flex-1 min-w-0 min-h-0 bg-white">
      <ChatHeader conversationId={conversationId} />

      <MessageList conversationId={conversationId} on={on} />

      <MessageInput
        conversationId={conversationId}
        disabled={isResolved}
        placeholder={isResolved ? 'Conversation is resolved — reopen to reply' : 'Type a message…'}
      />
    </div>
  );
}
