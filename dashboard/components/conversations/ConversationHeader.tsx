'use client';

import { UserCheck, CheckCircle, MoreHorizontal, RefreshCcw, ExternalLink } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { StatusBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Conversation } from '../../types';
import { useUpdateConversationStatus } from '../../hooks/useConversations';
import { formatPhone } from '../../lib/utils';

interface ConversationHeaderProps {
  conversation: Conversation;
}

export function ConversationHeader({ conversation: c }: ConversationHeaderProps) {
  const { mutate: updateStatus, isPending } = useUpdateConversationStatus();
  const displayName = c.contactName ?? c.contactPhone;

  const resolve = () => updateStatus({ id: c.id, status: 'RESOLVED' });
  const reopen  = () => updateStatus({ id: c.id, status: 'OPEN' });

  return (
    <div className="h-16 px-4 flex items-center gap-3 border-b border-gray-200 bg-white flex-shrink-0">
      <Avatar name={displayName} size="md" />

      <div className="flex-1 min-w-0">
        <p className="font-semibold text-gray-900 truncate text-sm">{displayName}</p>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-xs text-gray-500">{formatPhone(c.contactPhone)}</span>
          <StatusBadge status={c.status} />
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {c.hubspotContactId && (
          <a
            href={`https://app.hubspot.com/contacts/0/contact/${c.hubspotContactId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-orange-700 bg-orange-50 border border-orange-200 rounded-md hover:bg-orange-100 transition-colors"
          >
            <ExternalLink className="w-3 h-3" />
            HubSpot
          </a>
        )}

        {c.status === 'OPEN' || c.status === 'PENDING' ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={resolve}
            loading={isPending}
            className="gap-1.5"
          >
            <CheckCircle className="w-4 h-4 text-green-600" />
            Resolve
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={reopen}
            loading={isPending}
            className="gap-1.5"
          >
            <RefreshCcw className="w-4 h-4" />
            Reopen
          </Button>
        )}

        <button className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors">
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
