'use client';

import { useState, useRef, KeyboardEvent } from 'react';
import { Send, Paperclip, Smile, FileText } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useSendMessage } from '../../hooks/useMessages';
import { useMessageDraftStore } from '../../stores/app.store';

interface MessageInputProps {
  conversationId: string;
  onOpenTemplates?: () => void;
}

export function MessageInput({ conversationId, onOpenTemplates }: MessageInputProps) {
  const { drafts, setDraft, clearDraft } = useMessageDraftStore();
  const draft = drafts[conversationId] ?? '';
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { mutate: sendMessage, isPending } = useSendMessage(conversationId);

  const handleSend = () => {
    const content = draft.trim();
    if (!content || isPending) return;

    sendMessage(content, {
      onSuccess: () => clearDraft(conversationId),
    });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDraft(conversationId, e.target.value);
    // Auto-resize
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 120) + 'px';
    }
  };

  return (
    <div className="border-t border-gray-200 bg-white px-4 py-3">
      <div className="flex items-end gap-2 bg-gray-50 border border-gray-200 rounded-2xl px-3 py-2">
        <div className="flex items-center gap-1 pb-1">
          <button
            className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-200 transition-colors"
            title="Attach file"
          >
            <Paperclip className="w-4 h-4" />
          </button>
          {onOpenTemplates && (
            <button
              onClick={onOpenTemplates}
              className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-200 transition-colors"
              title="Send template"
            >
              <FileText className="w-4 h-4" />
            </button>
          )}
        </div>

        <textarea
          ref={textareaRef}
          value={draft}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder="Type a message… (Enter to send, Shift+Enter for newline)"
          rows={1}
          className="flex-1 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 resize-none focus:outline-none py-1 max-h-30 min-h-[24px]"
          style={{ overflow: 'hidden' }}
        />

        <button
          onClick={handleSend}
          disabled={!draft.trim() || isPending}
          className={cn(
            'flex-shrink-0 p-2 rounded-full transition-colors mb-0.5',
            draft.trim()
              ? 'bg-whatsapp-green text-white hover:bg-whatsapp-teal'
              : 'text-gray-300 cursor-not-allowed',
          )}
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
      <p className="text-[10px] text-gray-400 mt-1 text-right">
        Shift+Enter for new line
      </p>
    </div>
  );
}
