import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import { rateLimit } from '../../middleware/rateLimit.middleware';
import { whatsappController as ctrl } from './whatsapp.controller';

export const whatsappRouter = Router();

// ─── Webhook (no auth — validated by HMAC signature) ─────────────────────────

whatsappRouter.get('/webhook', ctrl.verifyWebhook);
whatsappRouter.post('/webhook', rateLimit(300, 60_000), ctrl.handleWebhookEvent);

// ─── Account management ───────────────────────────────────────────────────────

whatsappRouter.get('/accounts', requireAuth, ctrl.listAccounts);
whatsappRouter.post('/accounts', requireAuth, rateLimit(5, 60_000), ctrl.connectAccount);
whatsappRouter.delete('/accounts/:id', requireAuth, ctrl.disconnectAccount);
