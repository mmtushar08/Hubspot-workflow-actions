import 'dotenv/config';
import { createServer } from 'http';
import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { logger } from './lib/logger';
import { initWebSocket } from './lib/websocket';
import { isAppError, ValidationError } from './lib/errors';
import { whatsappRouter } from './modules/whatsapp/whatsapp.router';
import { whatsappController as waCtrl } from './modules/whatsapp/whatsapp.controller';
import { conversationsRouter } from './modules/conversations/conversations.router';
import { messagesRouter } from './modules/messages/messages.router';
import { templatesRouter } from './modules/templates/templates.router';
import { automationRouter } from './modules/automation/automation.router';
import { hubspotRouter } from './modules/hubspot/hubspot.router';
import { contactsRouter } from './modules/contacts/contacts.router';
import { inboxRouter } from './modules/inbox/inbox.router';
import { workflowRouter } from './modules/workflow/workflow.router';
import { bootstrapWorkflowTriggers } from './modules/workflow/workflow.triggers';
import { requireAuth } from './middleware/auth.middleware';
import { rateLimit } from './middleware/rateLimit.middleware';

const app = express();
const httpServer = createServer(app);

initWebSocket(httpServer);
bootstrapWorkflowTriggers();

app.use(
  cors({
    origin: env.DASHBOARD_URL,
    credentials: true,
  }),
);

// Capture raw body for webhook signature validation before json parsing
app.use((req, _res, next) => {
  let data = Buffer.alloc(0);
  req.on('data', (chunk: Buffer) => { data = Buffer.concat([data, chunk]); });
  req.on('end', () => {
    (req as express.Request & { rawBody: Buffer }).rawBody = data;
    next();
  });
});

app.use(express.json());

// ─── Health ───────────────────────────────────────────────────────────────────

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', ts: new Date().toISOString() });
});

// ─── WhatsApp Cloud API clean endpoints ───────────────────────────────────────
//
// POST /api/webhook/whatsapp — incoming messages + status updates (HMAC verified)
// GET  /api/webhook/whatsapp — Meta subscription challenge
// POST /api/messages/send    — send text or template message (JWT auth)
// GET  /api/messages/:messageId/status — poll message delivery status (JWT auth)

app.get('/api/webhook/whatsapp', waCtrl.verifyWebhook);
app.post('/api/webhook/whatsapp', rateLimit(300, 60_000), waCtrl.handleWebhookEvent);

app.post('/api/messages/send', requireAuth, rateLimit(60, 60_000), waCtrl.sendMessage);
app.get('/api/messages/:messageId/status', requireAuth, waCtrl.getMessageStatus);

// ─── Module routers ───────────────────────────────────────────────────────────

app.use('/api/whatsapp', whatsappRouter);
app.use('/api/conversations', conversationsRouter);
app.use('/api/conversations/:conversationId/messages', messagesRouter);
app.use('/api/templates', templatesRouter);
app.use('/api/automation', automationRouter);
app.use('/api/hubspot', hubspotRouter);
app.use('/api/contacts', contactsRouter);
app.use('/api/inbox', inboxRouter);
app.use('/api/workflows', workflowRouter);

// Legacy routes (kept for backwards compat)
export { oauthRouter } from './routes/oauth';
export { actionsRouter } from './routes/actions';

// ─── 404 ──────────────────────────────────────────────────────────────────────

app.use((_req, res) => res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' }));

// ─── Global error handler ─────────────────────────────────────────────────────
//
// Handles AppError subclasses (ValidationError, NotFoundError, etc.) with typed
// JSON responses. Unknown errors are logged and returned as 500.

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (isAppError(err)) {
    const body: Record<string, unknown> = { error: err.message, code: err.code };
    if (err instanceof ValidationError && err.details) {
      body.details = err.details;
    }
    res.status(err.statusCode).json(body);
    return;
  }

  logger.error('Unhandled error', { message: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' });
});

// ─── Start ────────────────────────────────────────────────────────────────────

httpServer.listen(env.PORT, () => {
  logger.info(`Server listening on port ${env.PORT}`, { env: env.NODE_ENV });
});

process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  httpServer.close(() => process.exit(0));
});
