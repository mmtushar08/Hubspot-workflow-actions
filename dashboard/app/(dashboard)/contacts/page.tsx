'use client';

import { useState } from 'react';
import { Search, RefreshCw, ExternalLink } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Header } from '../../../components/layout/Header';
import { Input } from '../../../components/ui/Input';
import { Avatar } from '../../../components/ui/Avatar';
import { Skeleton } from '../../../components/ui/Skeleton';
import { contactsApi } from '../../../lib/api';
import { formatPhone } from '../../../lib/utils';

export default function ContactsPage() {
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['contacts', search],
    queryFn: () => contactsApi.list({ search: search || undefined }),
  });

  const contacts = (data as { contacts: Array<{ contactPhone: string; contactName: string | null; hubspotContactId: string | null; _count: { messages: number } }> })?.contacts ?? [];

  return (
    <div className="flex flex-col h-full">
      <Header title="Contacts" />

      <div className="flex-1 overflow-y-auto">
        <div className="px-6 py-4 border-b border-gray-200 bg-white">
          <Input
            placeholder="Search by name or phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
            className="max-w-sm"
          />
        </div>

        <div className="p-6">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 p-4 bg-white rounded-xl border border-gray-100">
                  <Skeleton className="w-10 h-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
              ))}
            </div>
          ) : contacts.length === 0 ? (
            <div className="text-center py-20 text-gray-400">
              <p className="font-medium">No contacts found</p>
              {search && (
                <button onClick={() => setSearch('')} className="text-sm text-brand-600 hover:underline mt-2 block mx-auto">
                  Clear search
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
              {contacts.map((contact) => {
                const displayName = contact.contactName ?? contact.contactPhone;
                return (
                  <div key={contact.contactPhone} className="flex items-center gap-4 px-4 py-3 hover:bg-gray-50 transition-colors">
                    <Avatar name={displayName} size="sm" />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-gray-900 truncate">{displayName}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{formatPhone(contact.contactPhone)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-gray-400">
                        {contact._count.messages} msg{contact._count.messages !== 1 ? 's' : ''}
                      </span>
                      {contact.hubspotContactId ? (
                        <a
                          href={`https://app.hubspot.com/contacts/0/contact/${contact.hubspotContactId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-orange-600 hover:text-orange-700 font-medium"
                        >
                          <ExternalLink className="w-3 h-3" />
                          HubSpot
                        </a>
                      ) : (
                        <span className="text-xs text-gray-300">Not synced</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
