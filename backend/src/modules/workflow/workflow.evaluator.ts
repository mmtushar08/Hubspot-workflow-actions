import { resolveRef, interpolate } from './workflow.context';
import {
  Condition,
  ConditionGroup,
  ConditionOperator,
  ConditionValue,
  WorkflowContext,
  TriggerConfig,
  TriggerFilter,
} from './workflow.types';

// ─── Main evaluator ────────────────────────────────────────────────────────────

export function evaluateGroup(group: ConditionGroup, ctx: WorkflowContext): boolean {
  const results = group.conditions.map((c) =>
    'operator' in c && ('conditions' in c)
      ? evaluateGroup(c as ConditionGroup, ctx)
      : evaluateCondition(c as Condition, ctx),
  );

  return group.operator === 'AND'
    ? results.every(Boolean)
    : results.some(Boolean);
}

export function evaluateCondition(condition: Condition, ctx: WorkflowContext): boolean {
  const raw = resolveFieldValue(condition.field, ctx);
  return applyOperator(raw, condition.operator, condition.value, ctx);
}

// ─── Trigger filter matching ───────────────────────────────────────────────────

export function matchesTrigger(triggerConfig: TriggerConfig, eventType: string, ctx: WorkflowContext): boolean {
  if (triggerConfig.type !== eventType) return false;
  if (!triggerConfig.filters?.length) return true;

  return triggerConfig.filters.every((f: TriggerFilter) =>
    applyOperator(resolveFieldValue(f.field, ctx), f.operator, f.value, ctx),
  );
}

// ─── Field resolution ─────────────────────────────────────────────────────────

function resolveFieldValue(field: string, ctx: WorkflowContext): unknown {
  // If wrapped in {{...}}, resolve as context ref
  const trimmed = field.trim();
  if (trimmed.startsWith('{{') && trimmed.endsWith('}}')) {
    return resolveRef(trimmed.slice(2, -2), ctx);
  }
  // Otherwise treat as literal (useful in trigger filters)
  return interpolate(trimmed, ctx);
}

// ─── Operator evaluation ──────────────────────────────────────────────────────

function applyOperator(
  rawValue: unknown,
  op: ConditionOperator,
  expected: ConditionValue | undefined,
  ctx: WorkflowContext,
): boolean {
  const str = rawValue !== null && rawValue !== undefined ? String(rawValue) : '';
  const num = parseFloat(str);

  const expectedStr = expected !== null && expected !== undefined ? String(expected) : '';
  const expectedNum = parseFloat(expectedStr);

  switch (op) {
    case 'EQUALS':
      return str.toLowerCase() === expectedStr.toLowerCase();

    case 'NOT_EQUALS':
      return str.toLowerCase() !== expectedStr.toLowerCase();

    case 'CONTAINS':
      return str.toLowerCase().includes(expectedStr.toLowerCase());

    case 'NOT_CONTAINS':
      return !str.toLowerCase().includes(expectedStr.toLowerCase());

    case 'STARTS_WITH':
      return str.toLowerCase().startsWith(expectedStr.toLowerCase());

    case 'ENDS_WITH':
      return str.toLowerCase().endsWith(expectedStr.toLowerCase());

    case 'MATCHES_REGEX': {
      try {
        return new RegExp(expectedStr, 'i').test(str);
      } catch {
        return false;
      }
    }

    case 'IS_EMPTY':
      return str.trim() === '';

    case 'IS_NOT_EMPTY':
      return str.trim() !== '';

    case 'GT':
      return !isNaN(num) && !isNaN(expectedNum) && num > expectedNum;

    case 'GTE':
      return !isNaN(num) && !isNaN(expectedNum) && num >= expectedNum;

    case 'LT':
      return !isNaN(num) && !isNaN(expectedNum) && num < expectedNum;

    case 'LTE':
      return !isNaN(num) && !isNaN(expectedNum) && num <= expectedNum;

    case 'BETWEEN': {
      if (!Array.isArray(expected) || expected.length !== 2) return false;
      const [lo, hi] = expected as [number, number];
      return !isNaN(num) && num >= lo && num <= hi;
    }

    case 'IN': {
      if (!Array.isArray(expected)) return false;
      return (expected as string[]).map(String).some((v) => v.toLowerCase() === str.toLowerCase());
    }

    case 'NOT_IN': {
      if (!Array.isArray(expected)) return false;
      return !(expected as string[]).map(String).some((v) => v.toLowerCase() === str.toLowerCase());
    }

    default:
      return false;
  }
}
