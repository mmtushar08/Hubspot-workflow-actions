export interface WATextMessage {
  messaging_product: 'whatsapp';
  recipient_type: 'individual';
  to: string;
  type: 'text';
  text: { body: string; preview_url?: boolean };
}

export interface WATemplateMessage {
  messaging_product: 'whatsapp';
  recipient_type: 'individual';
  to: string;
  type: 'template';
  template: {
    name: string;
    language: { code: string };
    components?: WATemplateComponent[];
  };
}

export interface WATemplateComponent {
  type: 'header' | 'body' | 'button';
  sub_type?: 'quick_reply' | 'url';
  index?: number;
  parameters: WATemplateParameter[];
}

export interface WATemplateParameter {
  type: 'text' | 'currency' | 'date_time' | 'image' | 'document' | 'video';
  text?: string;
}

export interface WAMediaMessage {
  messaging_product: 'whatsapp';
  recipient_type: 'individual';
  to: string;
  type: 'image' | 'document' | 'audio' | 'video' | 'sticker';
  image?: { link: string; caption?: string };
  document?: { link: string; caption?: string; filename?: string };
  audio?: { link: string };
  video?: { link: string; caption?: string };
  sticker?: { link: string };
}

export type WASendMessage = WATextMessage | WATemplateMessage | WAMediaMessage;

export interface WAWebhookEntry {
  id: string;
  changes: WAWebhookChange[];
}

export interface WAWebhookChange {
  value: WAWebhookValue;
  field: string;
}

export interface WAWebhookValue {
  messaging_product: 'whatsapp';
  metadata: { display_phone_number: string; phone_number_id: string };
  contacts?: WAContact[];
  messages?: WAIncomingMessage[];
  statuses?: WAStatusUpdate[];
  errors?: WAError[];
}

export interface WAContact {
  profile: { name: string };
  wa_id: string;
}

export interface WAIncomingMessage {
  from: string;
  id: string;
  timestamp: string;
  type: string;
  text?: { body: string };
  image?: { id: string; mime_type: string; sha256: string; caption?: string };
  document?: { id: string; filename: string; mime_type: string; sha256: string };
  audio?: { id: string; mime_type: string; sha256: string; voice: boolean };
  video?: { id: string; mime_type: string; sha256: string; caption?: string };
  sticker?: { id: string; mime_type: string; animated: boolean; sha256: string };
  location?: { latitude: number; longitude: number; name?: string; address?: string };
  reaction?: { message_id: string; emoji: string };
  context?: { from: string; id: string };
}

export interface WAStatusUpdate {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: string;
  recipient_id: string;
  errors?: WAError[];
}

export interface WAError {
  code: number;
  title: string;
  message: string;
  error_data?: { details: string };
}

export interface WASendResponse {
  messaging_product: 'whatsapp';
  contacts: Array<{ input: string; wa_id: string }>;
  messages: Array<{ id: string }>;
}
