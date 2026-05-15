import { z } from 'zod';

// ─── Verification (GET) ───────────────────────────────────────────────────────

export const webhookVerifyQuerySchema = z.object({
  'hub.mode': z.string(),
  'hub.verify_token': z.string().min(1),
  'hub.challenge': z.string().min(1),
});

export type WebhookVerifyQuery = z.infer<typeof webhookVerifyQuerySchema>;

// ─── Incoming event (POST) ────────────────────────────────────────────────────

export const webhookEventBodySchema = z.object({
  object: z.string(),
  entry: z.array(z.unknown()),
});

export type WebhookEventBody = z.infer<typeof webhookEventBodySchema>;

// ─── Status update shape (inside webhook payload) ─────────────────────────────

export interface MessageStatusDTO {
  id: string;
  whatsappMsgId: string | null;
  status: string;
  deliveredAt: Date | null;
  readAt: Date | null;
  errorCode: string | null;
  sentAt: Date;
}
