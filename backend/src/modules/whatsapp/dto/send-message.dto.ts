import { z } from 'zod';

// ─── Sub-schemas ──────────────────────────────────────────────────────────────

// Phone number without leading +, 7–15 digits (WhatsApp API format)
const phoneSchema = z
  .string()
  .regex(/^\d{7,15}$/, 'Phone number must be digits only without a leading +');

const templateParameterSchema = z.union([
  z.object({ type: z.literal('text'), text: z.string() }),
  z.object({ type: z.literal('image'), image: z.object({ link: z.string().url() }) }),
  z.object({ type: z.literal('payload'), payload: z.string() }),
  z.object({
    type: z.literal('currency'),
    currency: z.object({
      fallback_value: z.string(),
      code: z.string().length(3),
      amount_1000: z.number().int(),
    }),
  }),
  z.object({
    type: z.literal('date_time'),
    date_time: z.object({ fallback_value: z.string() }),
  }),
]);

const templateComponentSchema = z.object({
  type: z.enum(['header', 'body', 'button']),
  sub_type: z.string().optional(),
  index: z.number().int().min(0).optional(),
  parameters: z.array(templateParameterSchema).default([]),
});

// ─── Send schemas ─────────────────────────────────────────────────────────────

export const sendTextSchema = z.object({
  type: z.literal('text'),
  /** E.164 phone number without the leading + */
  to: phoneSchema,
  content: z.string().min(1).max(4096),
  previewUrl: z.boolean().default(false),
  /** Provide either conversationId or to — conversationId takes precedence */
  conversationId: z.string().optional(),
});

export const sendTemplateSchema = z.object({
  type: z.literal('template'),
  to: phoneSchema,
  templateName: z.string().min(1).max(512),
  language: z.string().default('en_US'),
  components: z.array(templateComponentSchema).default([]),
  conversationId: z.string().optional(),
});

export const sendMessageSchema = z.discriminatedUnion('type', [
  sendTextSchema,
  sendTemplateSchema,
]);

export type SendMessageInput = z.infer<typeof sendMessageSchema>;

// ─── Response DTO ─────────────────────────────────────────────────────────────

export interface SendMessageResponse {
  messageId: string;
  waMessageId: string | null;
  conversationId: string;
  status: string;
}
