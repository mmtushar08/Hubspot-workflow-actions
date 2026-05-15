import { Check, CheckCheck, AlertCircle } from 'lucide-react';
import { cn, formatMessageTime } from '../../lib/utils';
import { Message } from '../../types';

interface MessageBubbleProps {
  message: Message;
}

function StatusIcon({ status }: { status: string }) {
  if (status === 'FAILED') return <AlertCircle className="w-3 h-3 text-red-400" />;
  if (status === 'READ') return <CheckCheck className="w-3 h-3 text-blue-400" />;
  if (status === 'DELIVERED') return <CheckCheck className="w-3 h-3 text-gray-400" />;
  if (status === 'SENT') return <Check className="w-3 h-3 text-gray-400" />;
  return <span className="w-3 h-3 block rounded-full border border-gray-300" />;
}

export function MessageBubble({ message: m }: MessageBubbleProps) {
  const isOutbound = m.direction === 'OUTBOUND';

  return (
    <div className={cn('flex', isOutbound ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[75%] group',
          isOutbound ? 'items-end' : 'items-start',
        )}
      >
        {m.sentByUser && isOutbound && (
          <p className="text-[10px] text-gray-400 mb-0.5 text-right">{m.sentByUser.name}</p>
        )}

        <div
          className={cn(
            'px-3.5 py-2 rounded-2xl text-sm leading-relaxed shadow-sm',
            isOutbound
              ? 'bg-whatsapp-green text-white rounded-br-sm'
              : 'bg-white text-gray-900 rounded-bl-sm border border-gray-100',
            m.status === 'FAILED' && 'opacity-70',
          )}
        >
          {m.type === 'TEXT' && <p className="whitespace-pre-wrap break-words">{m.content}</p>}
          {m.type === 'TEMPLATE' && (
            <p className="italic text-sm">{m.content}</p>
          )}
          {(m.type === 'IMAGE' || m.type === 'VIDEO') && m.mediaUrl && (
            <div>
              {m.type === 'IMAGE' ? (
                <img src={m.mediaUrl} alt="media" className="rounded-lg max-w-full" />
              ) : (
                <video src={m.mediaUrl} controls className="rounded-lg max-w-full" />
              )}
              {m.content && m.content !== '[image]' && m.content !== '[video]' && (
                <p className="mt-1 text-sm">{m.content}</p>
              )}
            </div>
          )}
          {m.type === 'DOCUMENT' && (
            <div className="flex items-center gap-2">
              <span className="text-lg">📎</span>
              <span>{m.content}</span>
            </div>
          )}
          {m.type === 'AUDIO' && m.mediaUrl && (
            <audio controls src={m.mediaUrl} className="w-48" />
          )}
          {m.type === 'LOCATION' && (
            <p className="text-sm">📍 {m.content}</p>
          )}
        </div>

        <div
          className={cn(
            'flex items-center gap-1 mt-0.5 px-1',
            isOutbound ? 'justify-end' : 'justify-start',
          )}
        >
          <span className="text-[10px] text-gray-400">
            {formatMessageTime(m.sentAt)}
          </span>
          {isOutbound && <StatusIcon status={m.status} />}
        </div>
      </div>
    </div>
  );
}
