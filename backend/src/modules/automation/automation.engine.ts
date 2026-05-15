import { prisma } from '../../lib/prisma';
import { logger } from '../../lib/logger';
import { sendMessage } from '../messages/messages.service';
import { updateConversationStatus, assignConversation } from '../conversations/conversations.service';
import { syncContactToHubSpot, createHubSpotNote } from '../hubspot/hubspot.service';

type TriggerType = 'message.received' | 'conversation.opened' | 'conversation.resolved' | 'contact.created';

interface TriggerPayload {
  conversationId?: string;
  message?: { content: string; direction: string; type: string };
  contact?: { phone: string; name?: string };
}

interface Condition {
  field: string;
  operator: 'contains' | 'equals' | 'startsWith' | 'endsWith' | 'matches';
  value: string;
}

interface Action {
  type: 'send_message' | 'assign_agent' | 'update_status' | 'add_tag' | 'create_hubspot_note' | 'webhook';
  params: Record<string, unknown>;
}

export async function runAutomationRules(
  organizationId: string,
  trigger: TriggerType,
  payload: TriggerPayload,
) {
  const rules = await prisma.automationRule.findMany({
    where: { organizationId, isActive: true, trigger: { path: ['type'], equals: trigger } },
    orderBy: { priority: 'desc' },
  });

  for (const rule of rules) {
    const conditions = (rule.conditions as unknown) as Condition[];
    if (!evaluateConditions(conditions, payload)) continue;

    const actions = (rule.actions as unknown) as Action[];
    let status: 'SUCCESS' | 'FAILED' | 'SKIPPED' = 'SUCCESS';
    let errorMessage: string | undefined;
    const result: unknown[] = [];

    try {
      for (const action of actions) {
        const actionResult = await executeAction(organizationId, action, payload);
        result.push(actionResult);
      }
    } catch (err) {
      status = 'FAILED';
      errorMessage = (err as Error).message;
      logger.error('Automation rule execution failed', { ruleId: rule.id, err: errorMessage });
    }

    await prisma.$transaction([
      prisma.automationExecution.create({
        data: {
          ruleId: rule.id,
          conversationId: payload.conversationId,
          status,
          triggerPayload: payload as never,
          result: result as never,
          errorMessage,
        },
      }),
      prisma.automationRule.update({
        where: { id: rule.id },
        data: { executionCount: { increment: 1 }, lastExecutedAt: new Date() },
      }),
    ]);
  }
}

function evaluateConditions(conditions: Condition[], payload: TriggerPayload): boolean {
  if (!conditions.length) return true;

  return conditions.every((condition) => {
    const value = getFieldValue(condition.field, payload);
    if (value === undefined) return false;
    return testCondition(String(value), condition.operator, condition.value);
  });
}

function getFieldValue(field: string, payload: TriggerPayload): unknown {
  const parts = field.split('.');
  let current: unknown = payload;
  for (const part of parts) {
    if (current === null || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function testCondition(value: string, operator: Condition['operator'], expected: string): boolean {
  switch (operator) {
    case 'contains': return value.toLowerCase().includes(expected.toLowerCase());
    case 'equals': return value.toLowerCase() === expected.toLowerCase();
    case 'startsWith': return value.toLowerCase().startsWith(expected.toLowerCase());
    case 'endsWith': return value.toLowerCase().endsWith(expected.toLowerCase());
    case 'matches': return new RegExp(expected, 'i').test(value);
  }
}

async function executeAction(
  organizationId: string,
  action: Action,
  payload: TriggerPayload,
): Promise<unknown> {
  switch (action.type) {
    case 'send_message': {
      if (!payload.conversationId) break;
      const content = interpolate(action.params.content as string, payload);
      return sendMessage(payload.conversationId, organizationId, 'system', content);
    }
    case 'update_status': {
      if (!payload.conversationId) break;
      return updateConversationStatus(
        payload.conversationId,
        organizationId,
        action.params.status as never,
      );
    }
    case 'assign_agent': {
      if (!payload.conversationId) break;
      return assignConversation(
        payload.conversationId,
        organizationId,
        action.params.userId as string | null,
      );
    }
    case 'add_tag': {
      if (!payload.conversationId) break;
      return prisma.conversationTag.upsert({
        where: {
          conversationId_tagId: {
            conversationId: payload.conversationId,
            tagId: action.params.tagId as string,
          },
        },
        create: { conversationId: payload.conversationId, tagId: action.params.tagId as string },
        update: {},
      });
    }
    case 'create_hubspot_note': {
      if (!payload.contact?.phone) break;
      const content = interpolate(action.params.content as string, payload);
      return createHubSpotNote(organizationId, payload.contact.phone, content);
    }
    case 'webhook': {
      const url = action.params.url as string;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trigger: action.type, payload }),
        signal: AbortSignal.timeout(10_000),
      });
      return { status: response.status, ok: response.ok };
    }
  }
  return null;
}

function interpolate(template: string, payload: TriggerPayload): string {
  return template.replace(/\{\{(\w+(?:\.\w+)*)\}\}/g, (_, field) => {
    const value = getFieldValue(field, payload);
    return value !== undefined ? String(value) : '';
  });
}
