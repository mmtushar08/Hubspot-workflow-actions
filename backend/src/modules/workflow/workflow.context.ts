import { WorkflowContext } from './workflow.types';

// ─── Template interpolation ───────────────────────────────────────────────────
//
// Resolves {{path.to.value}} references against the execution context.
// Unresolvable refs return empty string rather than throwing.

const TEMPLATE_RE = /\{\{([^}]+)\}\}/g;

export function resolveRef(path: string, ctx: WorkflowContext): unknown {
  const parts = path.trim().split('.');
  let cur: unknown = buildLookup(ctx);
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return '';
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur ?? '';
}

export function interpolate(template: string, ctx: WorkflowContext): string {
  return template.replace(TEMPLATE_RE, (_, path: string) => {
    const val = resolveRef(path, ctx);
    return val !== null && val !== undefined ? String(val) : '';
  });
}

export function interpolateDeep<T>(obj: T, ctx: WorkflowContext): T {
  if (typeof obj === 'string') return interpolate(obj, ctx) as unknown as T;
  if (Array.isArray(obj))    return obj.map((v) => interpolateDeep(v, ctx)) as unknown as T;
  if (obj !== null && typeof obj === 'object') {
    return Object.fromEntries(
      Object.entries(obj as Record<string, unknown>).map(([k, v]) => [k, interpolateDeep(v, ctx)]),
    ) as unknown as T;
  }
  return obj;
}

// ─── Lookup table built from context ─────────────────────────────────────────

function buildLookup(ctx: WorkflowContext): Record<string, unknown> {
  const now = new Date();
  return {
    contact: {
      phone:            ctx.contact.phone,
      name:             ctx.contact.name ?? '',
      hubspotContactId: ctx.contact.hubspotContactId ?? '',
      ...(ctx.contact.properties ?? {}),
    },
    conversation: ctx.conversation
      ? {
          id:             ctx.conversation.id,
          status:         ctx.conversation.status,
          assignedUserId: ctx.conversation.assignedUserId ?? '',
        }
      : {},
    message: ctx.message
      ? {
          id:      ctx.message.id,
          content: ctx.message.content,
          type:    ctx.message.type,
        }
      : {},
    hubspot: ctx.hubspot ?? {},
    trigger: {
      type: ctx.trigger.type,
      ...ctx.trigger.payload,
    },
    time: {
      hour:    now.getHours(),
      minute:  now.getMinutes(),
      day:     now.getDay(),       // 0 = Sunday
      date:    now.getDate(),
      month:   now.getMonth() + 1,
      year:    now.getFullYear(),
      iso:     now.toISOString(),
      weekday: ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][now.getDay()],
    },
    vars: ctx.vars,
  };
}

// ─── Context serialisation for DB storage ─────────────────────────────────────

export function serializeContext(ctx: WorkflowContext): Record<string, unknown> {
  // Strip encrypted tokens before persisting
  const safeCtx = { ...ctx };
  if (safeCtx.conversation) {
    safeCtx.conversation = {
      ...safeCtx.conversation,
      whatsappAccessToken: '[redacted]',
    };
  }
  return safeCtx as unknown as Record<string, unknown>;
}
