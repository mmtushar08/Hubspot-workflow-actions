import {
  Conversation,
  ConversationStatus,
  ListConversationsResponse,
  ListMessagesResponse,
  Message,
  MessageTemplate,
  AutomationRule,
  WhatsAppAccount,
  HubSpotStatus,
} from '../types';

const BASE_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string>),
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const res = await fetch(`${BASE_URL}/api${path}`, { ...init, headers });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    const err = new Error(body.error ?? `HTTP ${res.status}`);
    (err as Error & { status: number }).status = res.status;
    throw err;
  }

  if (res.status === 204) return undefined as T;
  return res.json();
}

// Conversations
export const conversationsApi = {
  list: (params: {
    status?: ConversationStatus;
    assignedUserId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]),
    ).toString();
    return request<ListConversationsResponse>(`/conversations${qs ? `?${qs}` : ''}`);
  },

  get: (id: string) => request<Conversation>(`/conversations/${id}`),

  updateStatus: (id: string, status: ConversationStatus) =>
    request(`/conversations/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  assign: (id: string, userId: string | null) =>
    request(`/conversations/${id}/assign`, { method: 'PATCH', body: JSON.stringify({ userId }) }),

  markRead: (id: string) => request(`/conversations/${id}/read`, { method: 'POST' }),

  addTag: (id: string, tagId: string) =>
    request(`/conversations/${id}/tags`, { method: 'POST', body: JSON.stringify({ tagId }) }),

  removeTag: (id: string, tagId: string) =>
    request(`/conversations/${id}/tags/${tagId}`, { method: 'DELETE' }),
};

// Messages
export const messagesApi = {
  list: (conversationId: string, params: { cursor?: string; limit?: number } = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]),
    ).toString();
    return request<ListMessagesResponse>(`/conversations/${conversationId}/messages${qs ? `?${qs}` : ''}`);
  },

  sendText: (conversationId: string, content: string) =>
    request<Message>(`/conversations/${conversationId}/messages/text`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  sendTemplate: (conversationId: string, data: { templateName: string; language: string; components: unknown[] }) =>
    request<Message>(`/conversations/${conversationId}/messages/template`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// Templates
export const templatesApi = {
  list: (status?: string) =>
    request<MessageTemplate[]>(`/templates${status ? `?status=${status}` : ''}`),

  create: (data: {
    name: string;
    language: string;
    category: string;
    components: unknown[];
    previewText?: string;
  }) => request<MessageTemplate>('/templates', { method: 'POST', body: JSON.stringify(data) }),

  update: (id: string, data: Partial<MessageTemplate>) =>
    request(`/templates/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  delete: (id: string) => request(`/templates/${id}`, { method: 'DELETE' }),
};

// Automation
export const automationApi = {
  list: () => request<AutomationRule[]>('/automation'),

  create: (data: Omit<AutomationRule, 'id' | 'executionCount' | 'lastExecutedAt' | 'createdAt'>) =>
    request<AutomationRule>('/automation', { method: 'POST', body: JSON.stringify(data) }),

  update: (id: string, data: Partial<AutomationRule>) =>
    request(`/automation/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  delete: (id: string) => request(`/automation/${id}`, { method: 'DELETE' }),

  getExecutions: (id: string) => request(`/automation/${id}/executions`),
};

// WhatsApp Accounts
export const whatsappApi = {
  listAccounts: () => request<WhatsAppAccount[]>('/whatsapp/accounts'),

  connectAccount: (data: {
    phoneNumberId: string;
    wabaId: string;
    phoneNumber: string;
    displayName: string;
    accessToken: string;
    webhookSecret: string;
  }) => request<WhatsAppAccount>('/whatsapp/accounts', { method: 'POST', body: JSON.stringify(data) }),

  deleteAccount: (id: string) => request(`/whatsapp/accounts/${id}`, { method: 'DELETE' }),
};

// HubSpot
export const hubspotApi = {
  getStatus: () => request<HubSpotStatus>('/hubspot/status'),

  disconnect: () => request('/hubspot/disconnect', { method: 'DELETE' }),

  getContact: (id: string) => request(`/hubspot/contacts/${id}`),

  getContactDeals: (id: string) => request(`/hubspot/contacts/${id}/deals`),
};

// Contacts
export const contactsApi = {
  list: (params: { search?: string; page?: number; limit?: number } = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]),
    ).toString();
    return request(`/contacts${qs ? `?${qs}` : ''}`);
  },

  syncHubSpot: (phone: string) =>
    request(`/contacts/${encodeURIComponent(phone)}/sync-hubspot`, { method: 'POST' }),
};
