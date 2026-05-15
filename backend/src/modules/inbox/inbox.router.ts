import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { rateLimit } from '../../middleware/rateLimit.middleware';
import {
  listConversations,
  getMessages,
  sendMessage,
  getConversationWithContact,
  upsertContactMapping,
} from './inbox.service';
import { ConversationStatus } from '@prisma/client';

export const inboxRouter = Router();

inboxRouter.use(requireAuth);

// ─── GET /conversations ───────────────────────────────────────────────────────

const listConvsQuery = z.object({
  status: z.nativeEnum(ConversationStatus).optional(),
  search: z.string().max(100).optional(),
  cursor: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

inboxRouter.get('/conversations', validate(listConvsQuery, 'query'), async (req, res) => {
  try {
    const result = await listConversations({
      organizationId: req.auth.organizationId,
      status: req.query.status as ConversationStatus | undefined,
      search: req.query.search as string | undefined,
      cursor: req.query.cursor as string | undefined,
      limit: Number(req.query.limit),
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch conversations' });
  }
});

// ─── GET /conversations/:id ───────────────────────────────────────────────────

inboxRouter.get('/conversations/:id', async (req, res) => {
  try {
    const conversation = await getConversationWithContact(
      req.params.id,
      req.auth.organizationId,
    );
    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    res.json(conversation);
  } catch {
    res.status(500).json({ error: 'Failed to fetch conversation' });
  }
});

// ─── GET /messages/:conversationId ───────────────────────────────────────────

const listMsgsQuery = z.object({
  cursor: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

inboxRouter.get('/messages/:conversationId', validate(listMsgsQuery, 'query'), async (req, res) => {
  try {
    const result = await getMessages({
      conversationId: req.params.conversationId,
      organizationId: req.auth.organizationId,
      cursor: req.query.cursor as string | undefined,
      limit: Number(req.query.limit),
    });
    if (!result) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    res.json(result);
  } catch {
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

// ─── POST /messages/send ──────────────────────────────────────────────────────

const sendMsgBody = z.object({
  conversationId: z.string().min(1),
  content: z.string().min(1).max(4096),
});

inboxRouter.post(
  '/messages/send',
  rateLimit(60, 60_000),
  validate(sendMsgBody),
  async (req, res) => {
    try {
      const message = await sendMessage({
        conversationId: req.body.conversationId,
        organizationId: req.auth.organizationId,
        userId: req.auth.userId,
        content: req.body.content,
      });
      res.status(201).json(message);
    } catch (err) {
      const status = (err as Error & { status?: number }).status ?? 422;
      res.status(status).json({ error: (err as Error).message });
    }
  },
);

// ─── POST /contact-mappings ───────────────────────────────────────────────────

const mappingBody = z.object({
  whatsappPhone: z.string().min(1),
  hubspotContactId: z.string().min(1),
  hubspotPortalId: z.string().min(1),
  displayName: z.string().optional(),
  email: z.string().email().optional(),
  company: z.string().optional(),
  lifecycleStage: z.string().optional(),
});

inboxRouter.post('/contact-mappings', validate(mappingBody), async (req, res) => {
  try {
    const mapping = await upsertContactMapping(
      req.auth.organizationId,
      req.body.whatsappPhone,
      req.body,
    );
    res.status(201).json(mapping);
  } catch {
    res.status(500).json({ error: 'Failed to upsert contact mapping' });
  }
});
