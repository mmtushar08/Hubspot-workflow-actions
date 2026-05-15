'use client';

import { ExternalLink, RefreshCw, Phone, Mail, Building2, Tag } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';
import { cn, formatPhone, formatRelativeTime } from '../../lib/utils';
import { useConversation } from '../../hooks/inbox/useConversations';
import { useHubSpotContact, useHubSpotDeals } from '../../hooks/useHubSpot';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { inboxApi } from '../../lib/inbox-api';
import { ConversationDetail } from '../../types/inbox';

// ─── Prop types ───────────────────────────────────────────────────────────────

interface Props {
  conversationId: string;
}

// ─── Section wrapper ──────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-4 py-4 border-b border-gray-100">
      <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider mb-3">{title}</p>
      {children}
    </div>
  );
}

// ─── Contact identity header ──────────────────────────────────────────────────

function ContactHeader({ conv }: { conv: ConversationDetail }) {
  const name = conv.contactName ?? conv.contactPhone;
  return (
    <div className="px-4 py-5 border-b border-gray-100 flex flex-col items-center text-center gap-2">
      <Avatar name={name} size="lg" />
      <div>
        <p className="font-semibold text-gray-900 text-sm">{name}</p>
        <p className="text-xs text-gray-500 mt-0.5">{formatPhone(conv.contactPhone)}</p>
      </div>
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            'text-[10px] font-semibold px-2 py-0.5 rounded-full',
            conv.status === 'OPEN'     && 'bg-green-100 text-green-700',
            conv.status === 'PENDING'  && 'bg-yellow-100 text-yellow-700',
            conv.status === 'RESOLVED' && 'bg-gray-100 text-gray-600',
            conv.status === 'SPAM'     && 'bg-red-100 text-red-600',
          )}
        >
          {conv.status.toLowerCase()}
        </span>
        {conv.assignedUser && (
          <span className="text-[10px] text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
            {conv.assignedUser.name}
          </span>
        )}
      </div>
    </div>
  );
}

// ─── HubSpot section ─────────────────────────────────────────────────────────

type HsContact = { id: string; properties?: Record<string, string | undefined> };
type HsDeal    = { id: string; properties: Record<string, string> };

function HubSpotSection({ conv }: { conv: ConversationDetail }) {
  const qc = useQueryClient();
  const { data: hsContact, isLoading: loadingContact } = useHubSpotContact(conv.hubspotContactId) as {
    data: HsContact | undefined;
    isLoading: boolean;
  };
  const { data: deals = [], isLoading: loadingDeals } = useHubSpotDeals(conv.hubspotContactId) as {
    data: HsDeal[];
    isLoading: boolean;
  };

  const { mutate: syncContact, isPending: syncing } = useMutation({
    mutationFn: () =>
      inboxApi.contactMappings.upsert({
        whatsappPhone: conv.contactPhone,
        hubspotContactId: conv.hubspotContactId ?? '',
        hubspotPortalId: '0',
        displayName: conv.contactName ?? undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['inbox:conversation', conv.id] });
    },
  });

  if (!conv.hubspotContactId) {
    return (
      <Section title="HubSpot">
        <p className="text-xs text-gray-400 mb-3">Not linked to a HubSpot contact.</p>
        <Button variant="outline" size="sm" className="w-full gap-1.5">
          <ExternalLink className="w-3.5 h-3.5" />
          Find in HubSpot
        </Button>
      </Section>
    );
  }

  const props = hsContact?.properties;

  return (
    <>
      <Section title="HubSpot Contact">
        <div className="flex items-center justify-between mb-3">
          <a
            href={`https://app.hubspot.com/contacts/0/contact/${conv.hubspotContactId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-orange-600 hover:text-orange-700 font-medium"
          >
            Open in HubSpot
            <ExternalLink className="w-3 h-3 ml-0.5" />
          </a>
          <button
            onClick={() => syncContact()}
            disabled={syncing}
            className="p-1 text-gray-400 hover:text-gray-600 transition-colors"
            title="Sync contact data"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', syncing && 'animate-spin')} />
          </button>
        </div>

        {loadingContact ? (
          <div className="space-y-2">
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ) : props ? (
          <dl className="space-y-2.5">
            {props.email && (
              <div className="flex items-start gap-2">
                <Mail className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                <span className="text-xs text-gray-700 break-all">{props.email}</span>
              </div>
            )}
            {props.phone && (
              <div className="flex items-start gap-2">
                <Phone className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                <span className="text-xs text-gray-700">{props.phone}</span>
              </div>
            )}
            {props.company && (
              <div className="flex items-start gap-2">
                <Building2 className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                <span className="text-xs text-gray-700">{props.company}</span>
              </div>
            )}
            {props.lifecyclestage && (
              <div className="flex items-start gap-2">
                <Tag className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                <span className="text-xs text-gray-700 capitalize">{props.lifecyclestage}</span>
              </div>
            )}
          </dl>
        ) : (
          <p className="text-xs text-gray-400">Could not load contact</p>
        )}
      </Section>

      {/* Deals */}
      <Section title="Deals">
        {loadingDeals ? (
          <div className="space-y-2">
            <Skeleton className="h-14 rounded-lg" />
            <Skeleton className="h-14 rounded-lg" />
          </div>
        ) : deals.length === 0 ? (
          <p className="text-xs text-gray-400">No deals associated</p>
        ) : (
          <div className="space-y-2">
            {deals.map((deal) => (
              <div key={deal.id} className="p-2.5 bg-gray-50 rounded-lg border border-gray-100">
                <p className="text-xs font-medium text-gray-800 truncate">
                  {deal.properties?.dealname ?? 'Untitled deal'}
                </p>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-[10px] text-gray-500 capitalize">
                    {deal.properties?.dealstage?.replace(/_/g, ' ')}
                  </span>
                  {deal.properties?.amount && (
                    <span className="text-[10px] font-semibold text-green-700">
                      ${Number(deal.properties.amount).toLocaleString()}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}

// ─── Conversation metadata ────────────────────────────────────────────────────

function ConversationMeta({ conv }: { conv: ConversationDetail }) {
  return (
    <Section title="Conversation">
      <dl className="space-y-2">
        <div className="flex justify-between items-start">
          <dt className="text-[10px] text-gray-400 uppercase">Channel</dt>
          <dd className="text-xs text-gray-700 text-right">{conv.whatsappAccount?.displayName}</dd>
        </div>
        <div className="flex justify-between items-start">
          <dt className="text-[10px] text-gray-400 uppercase">Opened</dt>
          <dd className="text-xs text-gray-700 text-right">{formatRelativeTime(conv.createdAt)}</dd>
        </div>
        {conv.assignedUser && (
          <div className="flex justify-between items-start">
            <dt className="text-[10px] text-gray-400 uppercase">Assigned</dt>
            <dd className="text-xs text-gray-700 text-right">{conv.assignedUser.name}</dd>
          </div>
        )}
        {conv.tags.length > 0 && (
          <div>
            <dt className="text-[10px] text-gray-400 uppercase mb-1.5">Tags</dt>
            <dd className="flex flex-wrap gap-1">
              {conv.tags.map(({ tag }) => (
                <span
                  key={tag.id}
                  className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                  style={{ backgroundColor: tag.color + '22', color: tag.color }}
                >
                  {tag.name}
                </span>
              ))}
            </dd>
          </div>
        )}
      </dl>
    </Section>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function ContactSidebar({ conversationId }: Props) {
  const { data: conv, isLoading } = useConversation(conversationId);

  return (
    <div className="w-72 min-w-[260px] flex-shrink-0 bg-white border-l border-gray-200 overflow-y-auto">
      {isLoading || !conv ? (
        <div className="px-4 py-5 flex flex-col items-center gap-3">
          <Skeleton className="w-12 h-12 rounded-full" />
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-20" />
          <div className="w-full space-y-2 mt-4">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ) : (
        <>
          <ContactHeader conv={conv} />
          <HubSpotSection conv={conv} />
          <ConversationMeta conv={conv} />
        </>
      )}
    </div>
  );
}
