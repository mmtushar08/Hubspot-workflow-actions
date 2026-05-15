'use client';

import { useQuery } from '@tanstack/react-query';
import { hubspotApi } from '../lib/api';

export function useHubSpotStatus() {
  return useQuery({
    queryKey: ['hubspot', 'status'],
    queryFn: hubspotApi.getStatus,
    staleTime: 60_000,
  });
}

export function useHubSpotContact(contactId: string | null | undefined) {
  return useQuery({
    queryKey: ['hubspot', 'contact', contactId],
    queryFn: () => hubspotApi.getContact(contactId!),
    enabled: !!contactId,
    staleTime: 120_000,
  });
}

export function useHubSpotDeals(contactId: string | null | undefined) {
  return useQuery({
    queryKey: ['hubspot', 'deals', contactId],
    queryFn: () => hubspotApi.getContactDeals(contactId!),
    enabled: !!contactId,
    staleTime: 120_000,
  });
}
