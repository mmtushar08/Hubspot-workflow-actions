// ─── Trigger definitions ──────────────────────────────────────────────────────

export type TriggerType =
  | 'whatsapp.message.inbound'
  | 'whatsapp.message.keyword'
  | 'hubspot.contact.created'
  | 'hubspot.contact.property_updated'
  | 'hubspot.deal.stage_changed'
  | 'hubspot.deal.created';

export interface TriggerFilter {
  field: string;
  operator: ConditionOperator;
  value: ConditionValue;
}

export interface TriggerConfig {
  type: TriggerType;
  filters?: TriggerFilter[]; // all must match (implicit AND)
}

// ─── Condition evaluation ─────────────────────────────────────────────────────

export type ConditionOperator =
  | 'EQUALS'
  | 'NOT_EQUALS'
  | 'CONTAINS'
  | 'NOT_CONTAINS'
  | 'STARTS_WITH'
  | 'ENDS_WITH'
  | 'MATCHES_REGEX'
  | 'IS_EMPTY'
  | 'IS_NOT_EMPTY'
  | 'GT'
  | 'GTE'
  | 'LT'
  | 'LTE'
  | 'BETWEEN'
  | 'IN'
  | 'NOT_IN';

export type ConditionValue = string | number | boolean | string[] | number[] | [number, number];

export interface Condition {
  field: string;             // supports {{path}} template refs
  operator: ConditionOperator;
  value?: ConditionValue;
}

export interface ConditionGroup {
  operator: 'AND' | 'OR';
  conditions: Array<Condition | ConditionGroup>;
}

export interface ConditionBranch {
  // true = if branch result is truthy, false = else / fallthrough
  when: boolean;
  nextStepKey: string;
}

// ─── Step configs (discriminated by WorkflowStepType) ────────────────────────

export interface SendMessageConfig {
  messageType: 'text' | 'template';
  // For text
  content?: string;
  // For template
  templateName?: string;
  language?: string;
  templateComponents?: unknown[];
}

export interface UpdateContactConfig {
  // HubSpot property key → value (supports {{template}} refs)
  properties: Record<string, string>;
}

export interface AssignConversationConfig {
  assignmentType: 'specific' | 'round_robin' | 'least_busy' | 'unassign';
  userId?: string;   // for 'specific'
  userIds?: string[]; // for 'round_robin' / 'least_busy'
}

export interface AddTagConfig {
  tagName: string;
}

export interface WebhookConfig {
  url: string;
  method?: 'POST' | 'GET' | 'PUT' | 'PATCH';
  headers?: Record<string, string>;
  // Body template — supports {{template}} refs
  bodyTemplate?: Record<string, unknown>;
  // Store response into context variable
  saveResponseAs?: string;
}

export interface WaitConfig {
  durationSeconds: number;
}

export interface ConditionStepConfig {
  group: ConditionGroup;
}

// Union config type (typed by step type at runtime)
export type StepConfig =
  | SendMessageConfig
  | UpdateContactConfig
  | AssignConversationConfig
  | AddTagConfig
  | WebhookConfig
  | WaitConfig
  | ConditionStepConfig
  | Record<string, never>;

// ─── Execution context ────────────────────────────────────────────────────────

export interface WorkflowContext {
  organizationId: string;

  trigger: {
    type: TriggerType;
    payload: Record<string, unknown>;
  };

  contact: {
    phone: string;
    name?: string;
    hubspotContactId?: string;
    hubspotPortalId?: string;
    // Additional HubSpot properties
    properties?: Record<string, string>;
  };

  conversation: {
    id: string;
    status: string;
    assignedUserId: string | null;
    whatsappAccountId: string;
    whatsappPhoneNumberId: string;
    whatsappAccessToken: string; // encrypted — decrypted before use
  } | null;

  message?: {
    id: string;
    whatsappMsgId: string | null;
    content: string;
    type: string;
    direction: string;
  };

  hubspot?: {
    event: string;
    objectId: string;
    properties?: Record<string, string>;
  };

  // Runtime variables set by steps (e.g. from webhook response)
  vars: Record<string, unknown>;

  // Metadata for the engine
  _executionId: string;
  _maxSteps: number;
  _stepCount: number;
}

// ─── Step execution result ────────────────────────────────────────────────────

export interface StepResult {
  success: boolean;
  nextStepKey?: string | null; // null means END
  output?: Record<string, unknown>;
  error?: string;
}

// ─── Sample workflow document ─────────────────────────────────────────────────

/**
 * Sample: auto-reply workflow on first inbound message
 *
 * {
 *   "name": "First Message Welcome",
 *   "trigger": {
 *     "type": "whatsapp.message.inbound",
 *     "filters": [
 *       { "field": "{{message.direction}}", "operator": "EQUALS", "value": "INBOUND" }
 *     ]
 *   },
 *   "steps": [
 *     {
 *       "key": "check_business_hours",
 *       "type": "CONDITION",
 *       "config": {
 *         "group": {
 *           "operator": "AND",
 *           "conditions": [
 *             { "field": "{{time.hour}}", "operator": "GTE", "value": 9 },
 *             { "field": "{{time.hour}}", "operator": "LT",  "value": 18 }
 *           ]
 *         }
 *       },
 *       "branches": [
 *         { "when": true,  "nextStepKey": "send_welcome"   },
 *         { "when": false, "nextStepKey": "send_out_of_hours" }
 *       ]
 *     },
 *     {
 *       "key": "send_welcome",
 *       "type": "ACTION_SEND_MESSAGE",
 *       "config": {
 *         "messageType": "text",
 *         "content": "Hi {{contact.name}}, thanks for reaching out! We'll be with you shortly."
 *       },
 *       "nextStepKey": "assign_agent"
 *     },
 *     {
 *       "key": "send_out_of_hours",
 *       "type": "ACTION_SEND_MESSAGE",
 *       "config": {
 *         "messageType": "template",
 *         "templateName": "out_of_hours_reply",
 *         "language": "en_US"
 *       },
 *       "nextStepKey": "end"
 *     },
 *     {
 *       "key": "assign_agent",
 *       "type": "ACTION_ASSIGN_CONVERSATION",
 *       "config": {
 *         "assignmentType": "round_robin",
 *         "userIds": ["user_abc", "user_def"]
 *       },
 *       "nextStepKey": "update_hs"
 *     },
 *     {
 *       "key": "update_hs",
 *       "type": "ACTION_UPDATE_CONTACT",
 *       "config": {
 *         "properties": {
 *           "hs_whatsapp_opted_in": "true",
 *           "first_contact_channel": "whatsapp"
 *         }
 *       },
 *       "nextStepKey": "end"
 *     },
 *     { "key": "end", "type": "END", "config": {} }
 *   ]
 * }
 */
export const _SAMPLE_WORKFLOW_PLACEHOLDER = null;
