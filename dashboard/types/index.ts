export type ConversationStatus = 'OPEN' | 'RESOLVED' | 'PENDING' | 'SPAM';
export type MessageDirection = 'INBOUND' | 'OUTBOUND';
export type MessageStatus = 'PENDING' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
export type MessageType = 'TEXT' | 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT' | 'TEMPLATE' | 'INTERACTIVE' | 'LOCATION' | 'STICKER' | 'REACTION';
export type UserRole = 'OWNER' | 'ADMIN' | 'AGENT';
export type TemplateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
export type TemplateStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl: string | null;
}

export interface Tag {
  id: string;
  name: string;
  color: string;
}

export interface ConversationTag {
  tag: Tag;
}

export interface ConversationAssignee {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface LastMessage {
  content: string;
  direction: MessageDirection;
  sentAt: string;
  type: MessageType;
}

export interface Conversation {
  id: string;
  contactPhone: string;
  contactName: string | null;
  hubspotContactId: string | null;
  hubspotDealId: string | null;
  status: ConversationStatus;
  unreadCount: number;
  lastMessageAt: string | null;
  assignedUser: ConversationAssignee | null;
  tags: ConversationTag[];
  lastMessage: LastMessage | null;
  createdAt: string;
  updatedAt: string;
  whatsappAccount?: {
    id: string;
    phoneNumber: string;
    displayName: string;
  };
}

export interface Message {
  id: string;
  conversationId: string;
  whatsappMsgId: string | null;
  direction: MessageDirection;
  type: MessageType;
  content: string;
  mediaUrl: string | null;
  mediaType: string | null;
  status: MessageStatus;
  sentByUser: { id: string; name: string; avatarUrl: string | null } | null;
  errorCode: string | null;
  sentAt: string;
  deliveredAt: string | null;
  readAt: string | null;
}

export interface MessageTemplate {
  id: string;
  name: string;
  language: string;
  category: TemplateCategory;
  status: TemplateStatus;
  components: unknown[];
  waTemplateId: string | null;
  previewText: string | null;
  createdAt: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  description: string | null;
  trigger: { type: string };
  conditions: Array<{ field: string; operator: string; value: string }>;
  actions: Array<{ type: string; params: Record<string, unknown> }>;
  isActive: boolean;
  priority: number;
  executionCount: number;
  lastExecutedAt: string | null;
  createdAt: string;
}

export interface WhatsAppAccount {
  id: string;
  phoneNumberId: string;
  phoneNumber: string;
  displayName: string;
  status: 'ACTIVE' | 'INACTIVE' | 'DISCONNECTED';
  createdAt: string;
}

export interface HubSpotStatus {
  connected: boolean;
  connection: { portalId: string; scopes: string[]; createdAt: string } | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface ListConversationsResponse {
  conversations: Conversation[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface ListMessagesResponse {
  messages: Message[];
  hasMore: boolean;
  nextCursor: string | null;
}
