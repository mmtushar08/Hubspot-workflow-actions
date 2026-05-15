import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { rateLimit } from '../../middleware/rateLimit.middleware';
import { getMessages, sendMessage, sendTemplateMessage } from './messages.service';

export const messagesRouter = Router({ mergeParams: true });

messagesRouter.use(requireAuth);

const listQuerySchema = z.object({
  cursor: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

messagesRouter.get('/', validate(listQuerySchema, 'query'), async (req, res) => {
  const result = await getMessages(
    req.params.conversationId,
    req.auth.organizationId,
    req.query.cursor as string | undefined,
    Number(req.query.limit),
  );
  if (!result) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  res.json(result);
});

const sendTextSchema = z.object({
  content: z.string().min(1).max(4096),
});

messagesRouter.post(
  '/text',
  rateLimit(60, 60_000),
  validate(sendTextSchema),
  async (req, res) => {
    try {
      const message = await sendMessage(
        req.params.conversationId,
        req.auth.organizationId,
        req.auth.userId,
        req.body.content,
      );
      res.status(201).json(message);
    } catch (err) {
      res.status(422).json({ error: (err as Error).message });
    }
  },
);

const sendTemplateSchema = z.object({
  templateName: z.string().min(1),
  language: z.string().default('en_US'),
  components: z.array(z.unknown()).default([]),
});

messagesRouter.post(
  '/template',
  rateLimit(30, 60_000),
  validate(sendTemplateSchema),
  async (req, res) => {
    try {
      const message = await sendTemplateMessage(
        req.params.conversationId,
        req.auth.organizationId,
        req.auth.userId,
        req.body.templateName,
        req.body.language,
        req.body.components,
      );
      res.status(201).json(message);
    } catch (err) {
      res.status(422).json({ error: (err as Error).message });
    }
  },
);
