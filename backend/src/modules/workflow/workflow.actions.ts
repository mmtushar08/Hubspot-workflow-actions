import { prisma } from '../../lib/prisma';
import { logger } from '../../lib/logger';
import { interpolate, interpolateDeep } from './workflow.context';
import { decrypt } from '../../lib/encryption';
import { sendWhatsAppMessage } from '../whatsapp/whatsapp.service';
import { syncContactToHubSpot } from '../hubspot/hubspot.service';
import {
  WorkflowContext,
  StepResult,
  SendMessageConfig,
  UpdateContactConfig,
  AssignConversationConfig,
  AddTagConfig,
  WebhookConfig,
  WaitConfig,
} from './workflow.types';

// ─── Action handler map ───────────────────────────────────────────────────────

type ActionHandler = (config: unknown, ctx: WorkflowContext) => Promise<StepResult>;

export const ACTION_HANDLERS: Record<string, ActionHandler> = {
  ACTION_SEND_MESSAGE:        handleSendMessage,
  ACTION_UPDATE_CONTACT:      handleUpdateContact,
  ACTION_ASSIGN_CONVERSATION: handleAssignConversation,
  ACTION_ADD_TAG:             handleAddTag,
  ACTION_WEBHOOK:             handleWebhook,
  ACTION_WAIT:                handleWait,
};

// ─── Send WhatsApp message ────────────────────────────────────────────────────

async function handleSendMessage(rawConfig: unknown, ctx: WorkflowContext): Promise<StepResult> {
  const config = rawConfig as SendMessageConfig;

  if (!ctx.conversation) {
    return { success: false, error: 'No active conversation in context' };
  }

  const { whatsappPhoneNumberId, whatsappAccessToken } = ctx.conversation;

  try {
    if (config.messageType === 'text') {
      const content = interpolate(config.content ?? '', ctx);
      if (!content.trim()) return { success: false, error: 'Empty message content after interpolation' };

      const result = await sendWhatsAppMessage(
        whatsappPhoneNumberId,
        whatsappAccessToken,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: ctx.contact.phone,
          type: 'text',
          text: { body: content },
        },
      );

      const waMessageId = result.messages[0]?.id ?? null;

      // Record the sent message in the DB
      await prisma.message.create({
        data: {
          conversationId: ctx.conversation.id,
          direction: 'OUTBOUND',
          type: 'TEXT',
          content,
          status: 'SENT',
          whatsappMsgId: waMessageId,
          metadata: { source: 'workflow', executionId: ctx._executionId } as object,
        },
      });

      await prisma.conversation.update({
        where: { id: ctx.conversation.id },
        data: { lastMessageAt: new Date() },
      });

      return { success: true, output: { waMessageId } };
    }

    if (config.messageType === 'template') {
      const result = await sendWhatsAppMessage(
        whatsappPhoneNumberId,
        whatsappAccessToken,
        {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: ctx.contact.phone,
          type: 'template',
          template: {
            name: config.templateName!,
            language: { code: config.language ?? 'en_US' },
            components: (config.templateComponents ?? []) as never,
          },
        },
      );

      const waMessageId = result.messages[0]?.id ?? null;

      await prisma.message.create({
        data: {
          conversationId: ctx.conversation.id,
          direction: 'OUTBOUND',
          type: 'TEMPLATE',
          content: `[Template: ${config.templateName}]`,
          status: 'SENT',
          whatsappMsgId: waMessageId,
          metadata: { source: 'workflow', executionId: ctx._executionId } as object,
        },
      });

      return { success: true, output: { waMessageId, templateName: config.templateName } };
    }

    return { success: false, error: `Unknown messageType: ${config.messageType}` };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

// ─── Update HubSpot contact property ─────────────────────────────────────────

async function handleUpdateContact(rawConfig: unknown, ctx: WorkflowContext): Promise<StepResult> {
  const config = rawConfig as UpdateContactConfig;

  // Resolve template refs in all property values
  const resolved = interpolateDeep(config.properties, ctx);

  try {
    // Ensure contact is synced to HubSpot first
    const hubspotContactId =
      ctx.contact.hubspotContactId ??
      (await syncContactToHubSpot(ctx.organizationId, ctx.contact.phone, ctx.contact.name));

    if (!hubspotContactId) {
      return { success: false, error: 'Could not resolve HubSpot contact ID' };
    }

    const conn = await prisma.hubSpotConnection.findUnique({
      where: { organizationId: ctx.organizationId },
    });
    if (!conn) return { success: false, error: 'HubSpot not connected' };

    const accessToken = decrypt(conn.accessToken);
    const res = await fetch(
      `https://api.hubapi.com/crm/v3/objects/contacts/${hubspotContactId}`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ properties: resolved }),
      },
    );

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return { success: false, error: `HubSpot API error: ${JSON.stringify(body)}` };
    }

    return { success: true, output: { updatedProperties: Object.keys(resolved) } };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

// ─── Assign conversation ──────────────────────────────────────────────────────

async function handleAssignConversation(rawConfig: unknown, ctx: WorkflowContext): Promise<StepResult> {
  const config = rawConfig as AssignConversationConfig;

  if (!ctx.conversation) {
    return { success: false, error: 'No active conversation in context' };
  }

  let userId: string | null = null;

  switch (config.assignmentType) {
    case 'specific': {
      userId = config.userId ?? null;
      break;
    }

    case 'unassign': {
      userId = null;
      break;
    }

    case 'round_robin': {
      const userIds = config.userIds ?? [];
      if (!userIds.length) return { success: false, error: 'round_robin requires userIds' };
      // Simple modulo-based selection using execution count as offset
      const offset = await prisma.workflowExecution.count({
        where: { workflowId: ctx._executionId, status: 'COMPLETED' },
      });
      userId = userIds[offset % userIds.length];
      break;
    }

    case 'least_busy': {
      const userIds = config.userIds ?? [];
      if (!userIds.length) return { success: false, error: 'least_busy requires userIds' };
      // Find the agent with fewest open conversations in this org
      const counts = await prisma.conversation.groupBy({
        by: ['assignedUserId'],
        where: {
          organizationId: ctx.organizationId,
          status: 'OPEN',
          assignedUserId: { in: userIds },
        },
        _count: { id: true },
      });
      const countMap = Object.fromEntries(counts.map((c) => [c.assignedUserId!, c._count.id]));
      userId = userIds.reduce((best, id) =>
        (countMap[id] ?? 0) < (countMap[best] ?? 0) ? id : best,
      );
      break;
    }

    default:
      return { success: false, error: `Unknown assignmentType: ${config.assignmentType}` };
  }

  await prisma.conversation.update({
    where: { id: ctx.conversation.id },
    data: { assignedUserId: userId },
  });

  return { success: true, output: { assignedUserId: userId } };
}

// ─── Add tag ──────────────────────────────────────────────────────────────────

async function handleAddTag(rawConfig: unknown, ctx: WorkflowContext): Promise<StepResult> {
  const config = rawConfig as AddTagConfig;

  if (!ctx.conversation) {
    return { success: false, error: 'No active conversation in context' };
  }

  const tagName = interpolate(config.tagName, ctx);

  const tag = await prisma.tag.upsert({
    where: { organizationId_name: { organizationId: ctx.organizationId, name: tagName } },
    create: { organizationId: ctx.organizationId, name: tagName },
    update: {},
  });

  await prisma.conversationTag.upsert({
    where: {
      conversationId_tagId: { conversationId: ctx.conversation.id, tagId: tag.id },
    },
    create: { conversationId: ctx.conversation.id, tagId: tag.id },
    update: {},
  });

  return { success: true, output: { tagId: tag.id, tagName } };
}

// ─── Outbound webhook ─────────────────────────────────────────────────────────

async function handleWebhook(rawConfig: unknown, ctx: WorkflowContext): Promise<StepResult> {
  const config = rawConfig as WebhookConfig;
  const url = interpolate(config.url, ctx);
  const method = config.method ?? 'POST';

  const body = config.bodyTemplate
    ? interpolateDeep(config.bodyTemplate, ctx)
    : {
        executionId: ctx._executionId,
        organizationId: ctx.organizationId,
        trigger: ctx.trigger.type,
        contact: { phone: ctx.contact.phone, name: ctx.contact.name },
        conversationId: ctx.conversation?.id,
      };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(config.headers ? interpolateDeep(config.headers, ctx) : {}),
  };

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: method !== 'GET' ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });

    const responseBody = await res.json().catch(() => null);

    // Optionally store webhook response into context vars
    if (config.saveResponseAs && responseBody) {
      ctx.vars[config.saveResponseAs] = responseBody;
    }

    if (!res.ok) {
      logger.warn('Workflow webhook returned non-2xx', { url, status: res.status });
    }

    return {
      success: res.ok,
      output: { statusCode: res.status, response: responseBody },
      error: res.ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

// ─── Wait (placeholder — requires a job queue in production) ─────────────────

async function handleWait(rawConfig: unknown, _ctx: WorkflowContext): Promise<StepResult> {
  const config = rawConfig as WaitConfig;
  // In production this would enqueue a delayed job (e.g. BullMQ).
  // For now, enforce a max of 5s to avoid blocking the process.
  const delay = Math.min(config.durationSeconds * 1000, 5_000);
  await new Promise((r) => setTimeout(r, delay));
  return { success: true, output: { waited: config.durationSeconds } };
}
