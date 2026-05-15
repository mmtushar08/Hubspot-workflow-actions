import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { prisma } from '../../lib/prisma';

export const automationRouter = Router();

automationRouter.use(requireAuth);

const ruleSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  trigger: z.object({
    type: z.enum(['message.received', 'conversation.opened', 'conversation.resolved', 'contact.created']),
  }),
  conditions: z.array(z.object({
    field: z.string(),
    operator: z.enum(['contains', 'equals', 'startsWith', 'endsWith', 'matches']),
    value: z.string(),
  })).default([]),
  actions: z.array(z.object({
    type: z.enum(['send_message', 'assign_agent', 'update_status', 'add_tag', 'create_hubspot_note', 'webhook']),
    params: z.record(z.unknown()),
  })).min(1),
  priority: z.number().int().min(0).max(100).default(0),
  isActive: z.boolean().default(true),
});

automationRouter.get('/', async (req, res) => {
  const rules = await prisma.automationRule.findMany({
    where: { organizationId: req.auth.organizationId },
    orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
  });
  res.json(rules);
});

automationRouter.get('/:id/executions', async (req, res) => {
  const executions = await prisma.automationExecution.findMany({
    where: { ruleId: req.params.id, rule: { organizationId: req.auth.organizationId } },
    orderBy: { executedAt: 'desc' },
    take: 100,
  });
  res.json(executions);
});

automationRouter.post('/', requireRole('OWNER', 'ADMIN'), validate(ruleSchema), async (req, res) => {
  const rule = await prisma.automationRule.create({
    data: {
      organizationId: req.auth.organizationId,
      ...req.body,
    },
  });
  res.status(201).json(rule);
});

automationRouter.patch('/:id', requireRole('OWNER', 'ADMIN'), validate(ruleSchema.partial()), async (req, res) => {
  const result = await prisma.automationRule.updateMany({
    where: { id: req.params.id, organizationId: req.auth.organizationId },
    data: req.body,
  });
  if (result.count === 0) {
    res.status(404).json({ error: 'Rule not found' });
    return;
  }
  res.json({ success: true });
});

automationRouter.delete('/:id', requireRole('OWNER', 'ADMIN'), async (req, res) => {
  const result = await prisma.automationRule.deleteMany({
    where: { id: req.params.id, organizationId: req.auth.organizationId },
  });
  if (result.count === 0) {
    res.status(404).json({ error: 'Rule not found' });
    return;
  }
  res.status(204).send();
});
