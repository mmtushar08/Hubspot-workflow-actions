import { z } from 'zod';

export const connectAccountSchema = z.object({
  phoneNumberId: z.string().min(1),
  wabaId: z.string().min(1),
  phoneNumber: z.string().regex(/^\+\d{7,15}$/, 'Must be E.164 format, e.g. +14155552671'),
  displayName: z.string().min(1).max(255),
  accessToken: z.string().min(1),
  webhookSecret: z.string().min(8, 'Webhook secret must be at least 8 characters'),
});

export type ConnectAccountInput = z.infer<typeof connectAccountSchema>;

export interface AccountDTO {
  id: string;
  phoneNumberId: string;
  phoneNumber: string;
  displayName: string;
  status: string;
  createdAt: Date;
}
