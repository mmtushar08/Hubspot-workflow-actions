'use client';

import { ExternalLink, RefreshCw } from 'lucide-react';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';
import { useHubSpotContact, useHubSpotDeals } from '../../hooks/useHubSpot';
import { formatPhone } from '../../lib/utils';
import { useMutation } from '@tanstack/react-query';
import { contactsApi } from '../../lib/api';

interface ContactCardProps {
  contactPhone: string;
  contactName?: string | null;
  hubspotContactId?: string | null;
}

export function ContactCard({ contactPhone, contactName, hubspotContactId }: ContactCardProps) {
  type HsContact = { properties?: Record<string, string | undefined> };
  type HsDeal = { id: string; properties: Record<string, string> };
  const { data: hsContact, isLoading: loadingContact } = useHubSpotContact(hubspotContactId) as { data: HsContact | undefined; isLoading: boolean };
  const { data: deals = [], isLoading: loadingDeals } = useHubSpotDeals(hubspotContactId) as { data: HsDeal[]; isLoading: boolean };

  const { mutate: syncContact, isPending: syncing } = useMutation({
    mutationFn: () => contactsApi.syncHubSpot(contactPhone),
  });

  const displayName = contactName ?? contactPhone;

  return (
    <div className="w-72 bg-white border-l border-gray-200 flex flex-col overflow-y-auto flex-shrink-0">
      {/* Contact header */}
      <div className="px-4 py-5 border-b border-gray-100">
        <div className="flex flex-col items-center text-center gap-2">
          <Avatar name={displayName} size="lg" />
          <div>
            <p className="font-semibold text-gray-900">{displayName}</p>
            <p className="text-sm text-gray-500">{formatPhone(contactPhone)}</p>
          </div>
          {!hubspotContactId && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => syncContact()}
              loading={syncing}
              className="gap-1.5 mt-1"
            >
              <RefreshCw className="w-3 h-3" />
              Sync to HubSpot
            </Button>
          )}
        </div>
      </div>

      {/* HubSpot contact details */}
      <div className="px-4 py-4 border-b border-gray-100">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">HubSpot Contact</p>
          {hubspotContactId && (
            <a
              href={`https://app.hubspot.com/contacts/0/contact/${hubspotContactId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-orange-600 hover:text-orange-700"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {!hubspotContactId ? (
          <p className="text-xs text-gray-400">Not synced</p>
        ) : loadingContact ? (
          <div className="space-y-2">
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        ) : hsContact ? (
          <dl className="space-y-2">
            {[
              ['Email', hsContact.properties?.email],
              ['Company', hsContact.properties?.company],
              ['Lifecycle', hsContact.properties?.lifecyclestage],
            ]
              .filter(([, v]) => v)
              .map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[10px] font-medium text-gray-400 uppercase">{label}</dt>
                  <dd className="text-xs text-gray-700 mt-0.5">{value}</dd>
                </div>
              ))}
          </dl>
        ) : (
          <p className="text-xs text-gray-400">Could not load contact</p>
        )}
      </div>

      {/* HubSpot deals */}
      {hubspotContactId && (
        <div className="px-4 py-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Deals</p>
          {loadingDeals ? (
            <div className="space-y-2">
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
          ) : deals.length === 0 ? (
            <p className="text-xs text-gray-400">No deals</p>
          ) : (
            <div className="space-y-2">
              {deals.map((deal) => (
                <div
                  key={deal.id}
                  className="p-3 bg-gray-50 rounded-lg border border-gray-100"
                >
                  <p className="text-xs font-medium text-gray-800 truncate">
                    {deal.properties?.dealname}
                  </p>
                  <div className="flex items-center justify-between mt-1">
                    <span className="text-xs text-gray-500">{deal.properties?.dealstage}</span>
                    {deal.properties?.amount && (
                      <span className="text-xs font-semibold text-green-700">
                        ${Number(deal.properties.amount).toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
