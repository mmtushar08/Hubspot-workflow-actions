'use client';

import { useEffect, useRef } from 'react';
import { MessageBubble } from './MessageBubble';
import { MessageSkeleton } from '../ui/Skeleton';
import { useMessages } from '../../hooks/useMessages';
import { format } from 'date-fns';

interface MessageThreadProps {
  conversationId: string;
}

function DateDivider({ date }: { date: string }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <div className="flex-1 h-px bg-gray-200" />
      <span className="text-xs text-gray-400 font-medium px-2">
        {format(new Date(date), 'MMM d, yyyy')}
      </span>
      <div className="flex-1 h-px bg-gray-200" />
    </div>
  );
}

export function MessageThread({ conversationId }: MessageThreadProps) {
  const { messages, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useMessages(conversationId);
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const prevLengthRef = useRef(0);

  useEffect(() => {
    if (messages.length > prevLengthRef.current) {
      const last = messages[messages.length - 1];
      if (last?.direction === 'INBOUND' || messages.length - prevLengthRef.current > 1) {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
      prevLengthRef.current = messages.length;
    }
  }, [messages.length]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'instant' });
  }, [conversationId]);

  if (isLoading) {
    return (
      <div className="flex-1 overflow-y-auto">
        <MessageSkeleton />
      </div>
    );
  }

  let lastDate = '';

  return (
    <div ref={containerRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-2 bg-[#efeae2]">
      {hasNextPage && (
        <div className="flex justify-center">
          <button
            onClick={() => fetchNextPage()}
            disabled={isFetchingNextPage}
            className="text-xs text-gray-500 hover:text-gray-700 px-3 py-1 rounded-full bg-white shadow-sm"
          >
            {isFetchingNextPage ? 'Loading…' : 'Load older messages'}
          </button>
        </div>
      )}

      {messages.map((msg) => {
        const msgDate = format(new Date(msg.sentAt), 'yyyy-MM-dd');
        const showDivider = msgDate !== lastDate;
        lastDate = msgDate;

        return (
          <div key={msg.id}>
            {showDivider && <DateDivider date={msg.sentAt} />}
            <MessageBubble message={msg} />
          </div>
        );
      })}

      {messages.length === 0 && (
        <div className="flex flex-col items-center justify-center h-full text-center">
          <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
            <span className="text-3xl">💬</span>
          </div>
          <p className="text-sm text-gray-500">No messages yet</p>
          <p className="text-xs text-gray-400 mt-1">Send the first message below</p>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
