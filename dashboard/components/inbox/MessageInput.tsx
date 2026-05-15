'use client';

import {
  useRef,
  useState,
  useCallback,
  KeyboardEvent,
  ChangeEvent,
  FormEvent,
} from 'react';
import { Send, Paperclip, Smile } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useSendMessage } from '../../hooks/inbox/useMessages';

interface Props {
  conversationId: string;
  disabled?: boolean;
  placeholder?: string;
}

const MAX_ROWS = 5;
const LINE_HEIGHT = 20; // px, matches textarea line-height

export function MessageInput({
  conversationId,
  disabled = false,
  placeholder = 'Type a message…',
}: Props) {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { mutate: send, isPending } = useSendMessage(conversationId);

  const autoResize = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, LINE_HEIGHT * MAX_ROWS + 16) + 'px';
  }, []);

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value);
    autoResize();
  };

  const handleSend = useCallback(() => {
    const content = text.trim();
    if (!content || isPending || disabled) return;
    send(content, {
      onSuccess: () => {
        setText('');
        const el = textareaRef.current;
        if (el) el.style.height = 'auto';
      },
    });
  }, [text, isPending, disabled, send]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const canSend = text.trim().length > 0 && !isPending && !disabled;

  return (
    <div className="flex-shrink-0 bg-white border-t border-gray-200 px-4 py-3">
      <div
        className={cn(
          'flex items-end gap-2 bg-gray-50 border rounded-2xl px-3 py-2 transition-colors',
          disabled ? 'border-gray-200 opacity-60' : 'border-gray-300 focus-within:border-brand-400 focus-within:bg-white',
        )}
      >
        {/* Left actions */}
        <div className="flex items-center gap-1 pb-0.5 flex-shrink-0">
          <button
            type="button"
            disabled={disabled}
            className="p-1.5 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-200 transition-colors disabled:pointer-events-none"
            title="Attach (coming soon)"
          >
            <Paperclip className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={disabled}
            className="p-1.5 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-200 transition-colors disabled:pointer-events-none"
            title="Emoji (coming soon)"
          >
            <Smile className="w-4 h-4" />
          </button>
        </div>

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={text}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          disabled={disabled || isPending}
          placeholder={placeholder}
          rows={1}
          className="flex-1 bg-transparent resize-none text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none py-1 leading-5 max-h-[100px]"
          style={{ overflow: 'hidden' }}
          aria-label="Message"
        />

        {/* Send button */}
        <button
          type="button"
          onClick={handleSend}
          disabled={!canSend}
          className={cn(
            'flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-colors mb-0.5',
            canSend
              ? 'bg-whatsapp-green text-white hover:bg-whatsapp-teal active:scale-95'
              : 'bg-gray-200 text-gray-400 cursor-not-allowed',
          )}
          aria-label="Send message"
        >
          {isPending ? (
            <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
          ) : (
            <Send className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      <p className="text-[10px] text-gray-400 mt-1.5 text-right select-none">
        Enter to send · Shift+Enter for new line
      </p>
    </div>
  );
}
