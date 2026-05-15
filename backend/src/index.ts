import 'dotenv/config';
import { createServer } from 'http';
import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { logger } from './lib/logger';
import { initWebSocket } from './lib/websocket';
import { whatsappRouter } from './modules/whatsapp/whatsapp.router';
import { conversationsRouter } from './modules/conversations/conversations.router';
import { messagesRouter } from './modules/messages/messages.router';
import { templatesRouter } from './modules/templates/templates.router';
import { automationRouter } from './modules/automation/automation.router';
import { hubspotRouter } from './modules/hubspot/hubspot.router';
import { contactsRouter } from './modules/contacts/contacts.router';
import { inboxRouter } from './modules/inbox/inbox.router';
import { workflowRouter } from './modules/workflow/workflow.router';
import { bootstrapWorkflowTriggers } from './modules/workflow/workflow.triggers';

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

// Capture raw body for webhook signature validation
app.use((req, _res, next) => {
  let data = Buffer.alloc(0);
  req.on('data', (chunk: Buffer) => { data = Buffer.concat([data, chunk]); });
  req.on('end', () => {
    (req as express.Request & { rawBody: Buffer }).rawBody = data;
    next();
  });
});

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', ts: new Date().toISOString() });
});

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

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { message: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal server error' });
});

httpServer.listen(env.PORT, () => {
  logger.info(`Server listening on port ${env.PORT}`, { env: env.NODE_ENV });
});

process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  httpServer.close(() => process.exit(0));
});
