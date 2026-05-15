// ─── Enums ───────────────────────────────────────────────────────────────────

export type ConversationStatus = 'OPEN' | 'RESOLVED' | 'PENDING' | 'SPAM';
export type MessageDirection = 'INBOUND' | 'OUTBOUND';
export type MessageStatus = 'PENDING' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
export type MessageType =
  | 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT'
  | 'TEMPLATE' | 'INTERACTIVE' | 'LOCATION' | 'STICKER' | 'REACTION';

// ─── Core entities ────────────────────────────────────────────────────────────

export interface InboxUser {
  id: string;
  name: string;
  avatarUrl: string | null;
  email?: string;
}

export interface InboxTag {
  id: string;
  name: string;
  color: string;
}

export interface WhatsAppAccountRef {
  id: string;
  phoneNumber: string;
  displayName: string;
}

export interface LastMessage {
  id: string;
  content: string;
  direction: MessageDirection;
  type: MessageType;
  status: MessageStatus;
  sentAt: string;
}

export interface InboxConversation {
  id: string;
  contactPhone: string;
  contactName: string | null;
  hubspotContactId: string | null;
  hubspotDealId: string | null;
  status: ConversationStatus;
  unreadCount: number;
  lastMessageAt: string | null;
  createdAt: string;
  assignedUser: InboxUser | null;
  whatsappAccount: WhatsAppAccountRef;
  tags: Array<{ tag: InboxTag }>;
  lastMessage: LastMessage | null;
}

export interface InboxMessage {
  id: string;
  conversationId: string;
  whatsappMsgId: string | null;
  direction: MessageDirection;
  type: MessageType;
  content: string;
  mediaUrl: string | null;
  mediaType: string | null;
  status: MessageStatus;
  errorCode: string | null;
  sentAt: string;
  deliveredAt: string | null;
  readAt: string | null;
  sentByUser: InboxUser | null;
}

export interface ContactMapping {
  id: string;
  organizationId: string;
  whatsappPhone: string;
  hubspotContactId: string;
  hubspotPortalId: string;
  displayName: string | null;
  email: string | null;
  company: string | null;
  lifecycleStage: string | null;
  syncedAt: string;
}

export interface ConversationDetail extends InboxConversation {
  contactMapping: ContactMapping | null;
  updatedAt: string;
}

// ─── API response shapes ──────────────────────────────────────────────────────

export interface ListConversationsResponse {
  conversations: InboxConversation[];
  nextCursor: string | null;
  hasNextPage: boolean;
}

export interface ListMessagesResponse {
  messages: InboxMessage[];
  nextCursor: string | null;
  hasNextPage: boolean;
}

// ─── WebSocket events ─────────────────────────────────────────────────────────

export interface WsMessageNew {
  message: InboxMessage;
}

export interface WsMessageStatus {
  messageId: string;
  status: MessageStatus;
  whatsappMsgId?: string;
  errorCode?: string;
}

export interface WsConversationUpdated {
  conversationId: string;
}

// ─── Filter state ─────────────────────────────────────────────────────────────

export interface InboxFilter {
  status?: ConversationStatus;
  search: string;
}
