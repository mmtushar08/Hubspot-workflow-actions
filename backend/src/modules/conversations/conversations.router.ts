import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  listConversations,
  getConversation,
  updateConversationStatus,
  assignConversation,
  markConversationRead,
  addTagToConversation,
  removeTagFromConversation,
} from './conversations.service';
import { ConversationStatus } from '@prisma/client';

export const conversationsRouter = Router();

conversationsRouter.use(requireAuth);

const listQuerySchema = z.object({
  status: z.nativeEnum(ConversationStatus).optional(),
  assignedUserId: z.string().optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

conversationsRouter.get('/', validate(listQuerySchema, 'query'), async (req, res) => {
  const result = await listConversations({
    organizationId: req.auth.organizationId,
    ...req.query,
  } as Parameters<typeof listConversations>[0]);
  res.json(result);
});

conversationsRouter.get('/:id', async (req, res) => {
  const conversation = await getConversation(req.params.id, req.auth.organizationId);
  if (!conversation) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  res.json(conversation);
});

const statusSchema = z.object({ status: z.nativeEnum(ConversationStatus) });

conversationsRouter.patch('/:id/status', validate(statusSchema), async (req, res) => {
  const result = await updateConversationStatus(req.params.id, req.auth.organizationId, req.body.status);
  if (result.count === 0) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  res.json({ success: true });
});

const assignSchema = z.object({ userId: z.string().nullable() });

conversationsRouter.patch('/:id/assign', validate(assignSchema), async (req, res) => {
  const result = await assignConversation(req.params.id, req.auth.organizationId, req.body.userId);
  if (result.count === 0) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  res.json({ success: true });
});

conversationsRouter.post('/:id/read', async (req, res) => {
  await markConversationRead(req.params.id, req.auth.organizationId);
  res.json({ success: true });
});

const tagSchema = z.object({ tagId: z.string() });

conversationsRouter.post('/:id/tags', validate(tagSchema), async (req, res) => {
  await addTagToConversation(req.params.id, req.body.tagId);
  res.status(201).json({ success: true });
});

conversationsRouter.delete('/:id/tags/:tagId', async (req, res) => {
  await removeTagFromConversation(req.params.id, req.params.tagId);
  res.json({ success: true });
});
