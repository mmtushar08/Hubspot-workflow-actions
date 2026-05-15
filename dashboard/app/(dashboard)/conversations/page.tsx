'use client';

import { ConversationList } from '../../../components/conversations/ConversationList';
import { ConversationHeader } from '../../../components/conversations/ConversationHeader';
import { MessageThread } from '../../../components/conversations/MessageThread';
import { MessageInput } from '../../../components/conversations/MessageInput';
import { ContactCard } from '../../../components/contacts/ContactCard';
import { useConversation, useMarkConversationRead } from '../../../hooks/useConversations';
import { useAppStore } from '../../../stores/app.store';
import { useEffect } from 'react';
import { MessageSquareDashed } from 'lucide-react';

function ConversationView({ id }: { id: string }) {
  const { data: conversation, isLoading } = useConversation(id);
  const { mutate: markRead } = useMarkConversationRead();

  useEffect(() => {
    if (conversation?.unreadCount && conversation.unreadCount > 0) {
      markRead(id);
    }
  }, [id, conversation?.unreadCount, markRead]);

  if (isLoading || !conversation) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-400">
        <div className="animate-spin w-6 h-6 border-2 border-gray-300 border-t-brand-600 rounded-full" />
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col flex-1 min-h-0">
        <ConversationHeader conversation={conversation} />
        <MessageThread conversationId={id} />
        <MessageInput conversationId={id} />
      </div>
      <ContactCard
        contactPhone={conversation.contactPhone}
        contactName={conversation.contactName}
        hubspotContactId={conversation.hubspotContactId}
      />
    </>
  );
}

function EmptyState() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center text-gray-400">
      <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mb-4">
        <MessageSquareDashed className="w-10 h-10 text-gray-300" />
      </div>
      <p className="font-medium text-gray-500">Select a conversation</p>
      <p className="text-sm mt-1">Choose from the list on the left</p>
    </div>
  );
}

export default function ConversationsPage() {
  const activeConversationId = useAppStore((s) => s.activeConversationId);

  return (
    <div className="flex flex-1 min-h-0">
      <ConversationList />
      <div className="flex flex-1 min-h-0">
        {activeConversationId ? (
          <ConversationView id={activeConversationId} />
        ) : (
          <EmptyState />
        )}
      </div>
    </div>
  );
}
