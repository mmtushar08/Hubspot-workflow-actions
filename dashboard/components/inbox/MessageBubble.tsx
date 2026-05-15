import { memo } from 'react';
import { AlertCircle } from 'lucide-react';
import { cn, formatMessageTime } from '../../lib/utils';
import { InboxMessage } from '../../types/inbox';

// ─── Status tick indicator ────────────────────────────────────────────────────

function StatusTicks({ status }: { status: string }) {
  if (status === 'PENDING') {
    return (
      <span className="text-[10px] text-white/60 leading-none">
        <svg className="inline w-3 h-3 animate-spin" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.3" />
          <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </span>
    );
  }
  if (status === 'FAILED') {
    return <AlertCircle className="w-3 h-3 text-red-300 flex-shrink-0" />;
  }
  // Single tick = SENT, double = DELIVERED, blue double = READ
  const double = status === 'DELIVERED' || status === 'READ';
  const blue   = status === 'READ';
  return (
    <span className={cn('text-[11px] leading-none font-medium tracking-tighter', blue ? 'text-blue-300' : 'text-white/60')}>
      {double ? '✓✓' : '✓'}
    </span>
  );
}

// ─── Media renderer ───────────────────────────────────────────────────────────

function MediaContent({ message }: { message: InboxMessage }) {
  switch (message.type) {
    case 'IMAGE':
      return message.mediaUrl ? (
        <img
          src={message.mediaUrl}
          alt="image"
          className="rounded-xl max-w-[260px] max-h-[200px] object-cover"
          loading="lazy"
        />
      ) : null;

    case 'VIDEO':
      return message.mediaUrl ? (
        <video
          src={message.mediaUrl}
          controls
          className="rounded-xl max-w-[260px]"
        />
      ) : null;

    case 'AUDIO':
      return message.mediaUrl ? (
        <audio controls src={message.mediaUrl} className="w-52 h-10" />
      ) : null;

    case 'DOCUMENT':
      return (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-2xl">📎</span>
          <span className="underline underline-offset-2">
            {message.content || 'Document'}
          </span>
        </div>
      );

    case 'LOCATION':
      return (
        <div className="flex items-center gap-2 text-sm">
          <span>📍</span>
          <span>{message.content}</span>
        </div>
      );

    case 'STICKER':
      return message.mediaUrl ? (
        <img src={message.mediaUrl} alt="sticker" className="w-24 h-24" />
      ) : null;

    default:
      return <p className="text-sm whitespace-pre-wrap break-words">{message.content}</p>;
  }
}

// ─── Bubble ───────────────────────────────────────────────────────────────────

interface Props {
  message: InboxMessage;
  showSenderName?: boolean;
}

export const MessageBubble = memo(function MessageBubble({ message: m, showSenderName }: Props) {
  const isOut = m.direction === 'OUTBOUND';
  const failed = m.status === 'FAILED';

  return (
    <div className={cn('flex mb-1', isOut ? 'justify-end' : 'justify-start')}>
      <div className={cn('flex flex-col max-w-[72%]', isOut ? 'items-end' : 'items-start')}>
        {/* Sender name (inbound only, in group contexts) */}
        {!isOut && showSenderName && m.sentByUser && (
          <span className="text-[11px] text-brand-600 font-medium mb-0.5 ml-2">
            {m.sentByUser.name}
          </span>
        )}

        {/* Bubble */}
        <div
          className={cn(
            'relative px-3 py-2 rounded-2xl shadow-sm text-sm',
            isOut
              ? 'bg-whatsapp-green text-white rounded-br-sm'
              : 'bg-white text-gray-900 rounded-bl-sm border border-gray-100',
            failed && 'opacity-60 ring-1 ring-red-400',
          )}
        >
          {/* Template label */}
          {m.type === 'TEMPLATE' && (
            <p className="text-[10px] font-medium uppercase tracking-wider mb-1 opacity-70">
              Template
            </p>
          )}

          <MediaContent message={m} />
        </div>

        {/* Timestamp + status */}
        <div className={cn('flex items-center gap-1 mt-0.5 px-1', isOut ? 'flex-row-reverse' : 'flex-row')}>
          <span className="text-[10px] text-gray-400">
            {formatMessageTime(m.sentAt)}
          </span>
          {isOut && <StatusTicks status={m.status} />}
          {failed && (
            <span className="text-[10px] text-red-500">Failed to send</span>
          )}
        </div>
      </div>
    </div>
  );
});
