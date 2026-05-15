'use client';

import { useState, useEffect } from 'react';
import { MessageSquareDashed } from 'lucide-react';
import { ConversationList } from './ConversationList';
import { ChatWindow } from './ChatWindow';
import { ContactSidebar } from './ContactSidebar';
import { useInboxSocket } from '../../hooks/inbox/useInboxSocket';
import { useQueryClient } from '@tanstack/react-query';
import { WsConversationUpdated } from '../../types/inbox';

// ─── Empty state (no conversation selected) ───────────────────────────────────

function EmptyState() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center bg-[#efeae2] text-center px-6 gap-4">
      <div className="w-24 h-24 bg-white rounded-full shadow-sm flex items-center justify-center">
        <MessageSquareDashed className="w-12 h-12 text-gray-300" />
      </div>
      <div>
        <p className="font-semibold text-gray-600">Select a conversation</p>
        <p className="text-sm text-gray-400 mt-1">
          Choose from the list on the left to start messaging
        </p>
      </div>
    </div>
  );
}

// ─── Main inbox layout ────────────────────────────────────────────────────────

interface Props {
  organizationId: string;
}

export function WhatsAppInbox({ organizationId }: Props) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const { on, subscribeConversation, unsubscribeConversation } = useInboxSocket(organizationId);
  const qc = useQueryClient();

  // Subscribe to active conversation's WS room
  useEffect(() => {
    if (!activeId) return;
    subscribeConversation(activeId);
    return () => unsubscribeConversation(activeId);
  }, [activeId, subscribeConversation, unsubscribeConversation]);

  // Refresh conversation list when the server emits a conversation update
  useEffect(() => {
    return on<WsConversationUpdated>('conversation:updated', () => {
      qc.invalidateQueries({ queryKey: ['inbox:conversations'], exact: false });
    });
  }, [on, qc]);

  const handleSelect = (id: string) => setActiveId(id);

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left — conversation list */}
      <ConversationList activeId={activeId} onSelect={handleSelect} />

      {/* Center — chat window */}
      {activeId ? (
        <ChatWindow conversationId={activeId} on={on} />
      ) : (
        <EmptyState />
      )}

      {/* Right — contact/HubSpot panel */}
      {activeId && <ContactSidebar conversationId={activeId} />}
    </div>
  );
}
