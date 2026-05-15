import { Router } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import { requireAuth, requireRole } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { rateLimit } from '../../middleware/rateLimit.middleware';
import { env } from '../../config/env';
import {
  createWorkflow,
  listWorkflows,
  getWorkflow,
  updateWorkflow,
  deleteWorkflow,
  listExecutions,
  getExecution,
  cancelExecution,
} from './workflow.service';
import { triggerBus } from './workflow.triggers';
import { WorkflowStepType } from '@prisma/client';
import { prisma } from '../../lib/prisma';

export const workflowRouter = Router();

// ─── Workflow CRUD ─────────────────────────────────────────────────────────────

workflowRouter.use(requireAuth);

const stepSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]+$/, 'step key must be lowercase with underscores'),
  type: z.nativeEnum(WorkflowStepType),
  config: z.record(z.unknown()),
  nextStepKey: z.string().optional(),
  branches: z.array(z.object({
    when: z.boolean(),
    nextStepKey: z.string(),
  })).optional(),
  position: z.number().int().optional(),
});

const triggerSchema = z.object({
  type: z.enum([
    'whatsapp.message.inbound',
    'whatsapp.message.keyword',
    'hubspot.contact.created',
    'hubspot.contact.property_updated',
    'hubspot.deal.stage_changed',
    'hubspot.deal.created',
  ]),
  filters: z.array(z.object({
    field: z.string(),
    operator: z.string(),
    value: z.union([z.string(), z.number(), z.boolean(), z.array(z.unknown())]).optional(),
  })).optional(),
});

const createWorkflowSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  trigger: triggerSchema,
  steps: z.array(stepSchema).min(1),
});

// GET /workflows
workflowRouter.get('/', async (req, res) => {
  const workflows = await listWorkflows(req.auth.organizationId);
  res.json(workflows);
});

// GET /workflows/:id
workflowRouter.get('/:id', async (req, res) => {
  const workflow = await getWorkflow(req.params.id, req.auth.organizationId);
  if (!workflow) { res.status(404).json({ error: 'Workflow not found' }); return; }
  res.json(workflow);
});

// POST /workflows
workflowRouter.post(
  '/',
  requireRole('OWNER', 'ADMIN'),
  validate(createWorkflowSchema),
  async (req, res) => {
    try {
      const workflow = await createWorkflow(req.auth.organizationId, req.body);
      res.status(201).json(workflow);
    } catch (err) {
      const status = (err as Error & { status?: number }).status ?? 422;
      res.status(status).json({ error: (err as Error).message });
    }
  },
);

// PATCH /workflows/:id
workflowRouter.patch(
  '/:id',
  requireRole('OWNER', 'ADMIN'),
  validate(createWorkflowSchema.partial()),
  async (req, res) => {
    try {
      const workflow = await updateWorkflow(req.params.id, req.auth.organizationId, req.body);
      if (!workflow) { res.status(404).json({ error: 'Workflow not found' }); return; }
      res.json(workflow);
    } catch (err) {
      const status = (err as Error & { status?: number }).status ?? 422;
      res.status(status).json({ error: (err as Error).message });
    }
  },
);

// DELETE /workflows/:id
workflowRouter.delete('/:id', requireRole('OWNER', 'ADMIN'), async (req, res) => {
  const result = await deleteWorkflow(req.params.id, req.auth.organizationId);
  if (result.count === 0) { res.status(404).json({ error: 'Workflow not found' }); return; }
  res.status(204).send();
});

// ─── Executions ────────────────────────────────────────────────────────────────

// GET /workflows/:id/executions
workflowRouter.get('/:id/executions', async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
  const executions = await listExecutions(req.params.id, req.auth.organizationId, limit);
  res.json(executions);
});

// GET /workflows/executions/:executionId
workflowRouter.get('/executions/:executionId', async (req, res) => {
  const execution = await getExecution(req.params.executionId, req.auth.organizationId);
  if (!execution) { res.status(404).json({ error: 'Execution not found' }); return; }
  res.json(execution);
});

// POST /workflows/executions/:executionId/cancel
workflowRouter.post('/executions/:executionId/cancel', async (req, res) => {
  const result = await cancelExecution(req.params.executionId, req.auth.organizationId);
  if (result.count === 0) {
    res.status(404).json({ error: 'Execution not found or not running' });
    return;
  }
  res.json({ success: true });
});

// ─── HubSpot webhook receiver ─────────────────────────────────────────────────
//
// POST /workflows/webhooks/hubspot
// Receives HubSpot CRM webhook events and dispatches to the trigger bus.
// No auth middleware — validated by HMAC signature instead.

workflowRouter.post(
  '/webhooks/hubspot',
  rateLimit(120, 60_000),
  async (req, res) => {
    // Validate HubSpot signature
    const rawBody = (req as typeof req & { rawBody?: Buffer }).rawBody;
    const sig = req.headers['x-hubspot-signature'] as string | undefined;

    if (sig && rawBody && env.HUBSPOT_CLIENT_SECRET) {
      const expected = crypto
        .createHmac('sha256', env.HUBSPOT_CLIENT_SECRET)
        .update(rawBody)
        .digest('hex');
      if (sig !== expected) {
        res.status(401).json({ error: 'Invalid signature' });
        return;
      }
    }

    res.status(200).json({ received: true });

    // Process events asynchronously
    const events = Array.isArray(req.body) ? req.body : [req.body];

    for (const event of events) {
      const { subscriptionType, objectId, portalId, propertyName, propertyValue } = event;

      if (!subscriptionType || !objectId) continue;

      // Map HubSpot subscriptionType → our trigger type
      const triggerMap: Record<string, string> = {
        'contact.creation':             'hubspot.contact.created',
        'contact.propertyChange':       'hubspot.contact.property_updated',
        'deal.creation':                'hubspot.deal.created',
        'deal.propertyChange':          'hubspot.deal.stage_changed',
      };

      const triggerType = triggerMap[subscriptionType];
      if (!triggerType) continue;

      // Find the org that owns this portal
      const conn = await prisma.hubSpotConnection.findFirst({
        where: { portalId: String(portalId) },
        select: { organizationId: true },
      });
      if (!conn) continue;

      // Look up contact phone if available
      let contactPhone: string | undefined;
      if (propertyName === 'phone' && propertyValue) {
        contactPhone = propertyValue;
      }

      triggerBus.dispatch(triggerType as never, {
        organizationId: conn.organizationId,
        eventType: triggerType,
        objectId: String(objectId),
        portalId: String(portalId),
        properties: propertyName ? { [propertyName]: propertyValue } : undefined,
        contactPhone,
      });
    }
  },
);

// ─── Test trigger (development only) ─────────────────────────────────────────

if (process.env.NODE_ENV !== 'production') {
  const testTriggerSchema = z.object({
    triggerType: z.string(),
    payload: z.record(z.unknown()),
  });

  workflowRouter.post(
    '/test-trigger',
    requireRole('OWNER', 'ADMIN'),
    validate(testTriggerSchema),
    (req, res) => {
      triggerBus.dispatch(req.body.triggerType as never, {
        organizationId: req.auth.organizationId,
        ...req.body.payload,
      });
      res.json({ dispatched: true, triggerType: req.body.triggerType });
    },
  );
}
