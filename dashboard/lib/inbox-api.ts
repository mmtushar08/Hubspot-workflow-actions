import {
  ConversationDetail,
  ConversationStatus,
  ListConversationsResponse,
  ListMessagesResponse,
  InboxMessage,
  ContactMapping,
} from '../types/inbox';

const BASE = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';

let _token: string | null = null;
export const setInboxToken = (t: string | null) => { _token = t; };

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string>),
  };
  if (_token) headers['Authorization'] = `Bearer ${_token}`;

  const res = await fetch(`${BASE}/api/inbox${path}`, { ...init, headers });

  if (!res.ok) {
    const body: { error?: string } = await res.json().catch(() => ({}));
    const err = Object.assign(new Error(body.error ?? `HTTP ${res.status}`), {
      status: res.status,
    });
    throw err;
  }

  if (res.status === 204) return undefined as T;
  return res.json() as T;
}

// ─── Conversations ────────────────────────────────────────────────────────────

export const inboxApi = {
  conversations: {
    list: (params: {
      status?: ConversationStatus;
      search?: string;
      cursor?: string;
      limit?: number;
    } = {}) => {
      const qs = new URLSearchParams(
        Object.entries(params)
          .filter(([, v]) => v !== undefined && v !== '')
          .map(([k, v]) => [k, String(v)]),
      ).toString();
      return req<ListConversationsResponse>(`/conversations${qs ? `?${qs}` : ''}`);
    },

    get: (id: string) => req<ConversationDetail>(`/conversations/${id}`),
  },

  // ─── Messages ──────────────────────────────────────────────────────────────

  messages: {
    list: (conversationId: string, params: { cursor?: string; limit?: number } = {}) => {
      const qs = new URLSearchParams(
        Object.entries(params)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => [k, String(v)]),
      ).toString();
      return req<ListMessagesResponse>(`/messages/${conversationId}${qs ? `?${qs}` : ''}`);
    },

    send: (conversationId: string, content: string) =>
      req<InboxMessage>('/messages/send', {
        method: 'POST',
        body: JSON.stringify({ conversationId, content }),
      }),
  },

  // ─── Contact mappings ──────────────────────────────────────────────────────

  contactMappings: {
    upsert: (data: {
      whatsappPhone: string;
      hubspotContactId: string;
      hubspotPortalId: string;
      displayName?: string;
      email?: string;
      company?: string;
      lifecycleStage?: string;
    }) =>
      req<ContactMapping>('/contact-mappings', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },
};
