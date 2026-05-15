import EventEmitter from 'events';
import { prisma } from '../../lib/prisma';
import { logger } from '../../lib/logger';
import { decrypt } from '../../lib/encryption';
import { matchesTrigger } from './workflow.evaluator';
import { executeWorkflow } from './workflow.engine';
import { TriggerConfig, TriggerType, WorkflowContext } from './workflow.types';

// ─── Event bus ────────────────────────────────────────────────────────────────
//
// Thin wrapper over Node.js EventEmitter.
// In production, swap emit() for a job queue (BullMQ, SQS, etc.)
// to get durability, retries, and horizontal scaling.
//
// The interface is:
//   triggerBus.dispatch(eventType, payload)  — fire a trigger event
//   triggerBus.on(eventType, handler)        — raw event subscription

class WorkflowTriggerBus extends EventEmitter {
  dispatch(eventType: TriggerType, payload: TriggerEvent): void {
    this.emit(eventType, payload);
    // Also emit on the wildcard channel for monitoring
    this.emit('*', { eventType, payload });
  }
}

export const triggerBus = new WorkflowTriggerBus();
// Raise the default listener limit to accommodate many active workflows
triggerBus.setMaxListeners(256);

// ─── Trigger event shape ──────────────────────────────────────────────────────

export interface InboundMessageEvent {
  organizationId: string;
  conversationId: string;
  contactPhone: string;
  contactName?: string;
  hubspotContactId?: string;
  messageId: string;
  messageContent: string;
  messageType: string;
  whatsappMsgId?: string;
}

export interface HubSpotWebhookEvent {
  organizationId: string;
  eventType: string;        // e.g. 'hubspot.contact.created'
  objectId: string;
  portalId: string;
  properties?: Record<string, string>;
  contactPhone?: string;    // resolved if available
}

export type TriggerEvent = InboundMessageEvent | HubSpotWebhookEvent;

// ─── Bootstrap: attach the event → workflow router ───────────────────────────
//
// Call this once at startup. It registers a single listener per trigger type
// that queries matching workflows and fans out to executeWorkflow().

export function bootstrapWorkflowTriggers(): void {
  const TRIGGER_TYPES: TriggerType[] = [
    'whatsapp.message.inbound',
    'whatsapp.message.keyword',
    'hubspot.contact.created',
    'hubspot.contact.property_updated',
    'hubspot.deal.stage_changed',
    'hubspot.deal.created',
  ];

  for (const triggerType of TRIGGER_TYPES) {
    triggerBus.on(triggerType, async (event: TriggerEvent) => {
      await routeToWorkflows(triggerType, event).catch((err) =>
        logger.error('WorkflowTriggerBus handler error', { triggerType, err: String(err) }),
      );
    });
  }

  logger.info('Workflow trigger bus bootstrapped', { triggers: TRIGGER_TYPES.length });
}

// ─── Router: find matching workflows and execute ──────────────────────────────

async function routeToWorkflows(
  triggerType: TriggerType,
  event: TriggerEvent,
): Promise<void> {
  const { organizationId } = event;

  // Load all active workflows for this org that declare this trigger type.
  // The JSON path query avoids loading workflows with mismatched trigger types.
  const candidates = await prisma.workflow.findMany({
    where: {
      organizationId,
      isActive: true,
      trigger: { path: ['type'], equals: triggerType },
    },
    include: { steps: { orderBy: { position: 'asc' } } },
  });

  if (!candidates.length) return;

  // Build context from the event — shared across all matching workflows
  const ctx = await buildContext(triggerType, event);
  if (!ctx) {
    logger.warn('Could not build context for trigger', { triggerType, organizationId });
    return;
  }

  // Fan out: run each matching workflow (filter check happens per workflow
  // since each may have different trigger filters)
  const matched = candidates.filter((wf) =>
    matchesTrigger(wf.trigger as unknown as TriggerConfig, triggerType, ctx),
  );

  logger.info('Routing trigger to workflows', {
    triggerType,
    organizationId,
    candidates: candidates.length,
    matched: matched.length,
  });

  await Promise.allSettled(
    matched.map((wf) =>
      executeWorkflow(wf.id, { ...ctx, vars: {}, _executionId: '', _maxSteps: 50, _stepCount: 0 }),
    ),
  );
}

// ─── Context builder ──────────────────────────────────────────────────────────

async function buildContext(
  triggerType: TriggerType,
  event: TriggerEvent,
): Promise<WorkflowContext | null> {
  const { organizationId } = event;

  if (
    triggerType === 'whatsapp.message.inbound' ||
    triggerType === 'whatsapp.message.keyword'
  ) {
    const e = event as InboundMessageEvent;
    const conversation = await prisma.conversation.findFirst({
      where: { id: e.conversationId, organizationId },
      include: { whatsappAccount: true },
    });
    if (!conversation) return null;

    return {
      organizationId,
      trigger: {
        type: triggerType,
        payload: event as unknown as Record<string, unknown>,
      },
      contact: {
        phone: e.contactPhone,
        name: e.contactName,
        hubspotContactId: conversation.hubspotContactId ?? undefined,
      },
      conversation: {
        id: conversation.id,
        status: conversation.status,
        assignedUserId: conversation.assignedUserId,
        whatsappAccountId: conversation.whatsappAccount.id,
        whatsappPhoneNumberId: conversation.whatsappAccount.phoneNumberId,
        whatsappAccessToken: conversation.whatsappAccount.accessToken, // encrypted
      },
      message: {
        id: e.messageId,
        whatsappMsgId: e.whatsappMsgId ?? null,
        content: e.messageContent,
        type: e.messageType,
        direction: 'INBOUND',
      },
      vars: {},
      _executionId: '',
      _maxSteps: 50,
      _stepCount: 0,
    };
  }

  // HubSpot webhook events
  const e = event as HubSpotWebhookEvent;
  let conversation = null;

  if (e.contactPhone) {
    const conv = await prisma.conversation.findFirst({
      where: { organizationId, contactPhone: e.contactPhone },
      include: { whatsappAccount: true },
      orderBy: { lastMessageAt: 'desc' },
    });
    if (conv) {
      conversation = {
        id: conv.id,
        status: conv.status,
        assignedUserId: conv.assignedUserId,
        whatsappAccountId: conv.whatsappAccount.id,
        whatsappPhoneNumberId: conv.whatsappAccount.phoneNumberId,
        whatsappAccessToken: conv.whatsappAccount.accessToken,
      };
    }
  }

  return {
    organizationId,
    trigger: {
      type: triggerType,
      payload: event as unknown as Record<string, unknown>,
    },
    contact: {
      phone: e.contactPhone ?? '',
      hubspotContactId: e.objectId,
      properties: e.properties,
    },
    conversation,
    hubspot: {
      event: e.eventType,
      objectId: e.objectId,
      properties: e.properties,
    },
    vars: {},
    _executionId: '',
    _maxSteps: 50,
    _stepCount: 0,
  };
}
