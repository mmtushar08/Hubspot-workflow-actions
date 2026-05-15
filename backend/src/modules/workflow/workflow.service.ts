import { prisma } from '../../lib/prisma';
import { WorkflowStepType } from '@prisma/client';
import { TriggerConfig } from './workflow.types';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CreateWorkflowInput {
  name: string;
  description?: string;
  trigger: TriggerConfig;
  steps: CreateStepInput[];
}

export interface CreateStepInput {
  key: string;
  type: WorkflowStepType;
  config: object;
  nextStepKey?: string;
  branches?: object[];
  position?: number;
}

export interface UpdateWorkflowInput {
  name?: string;
  description?: string;
  isActive?: boolean;
  trigger?: TriggerConfig;
  steps?: CreateStepInput[];
}

// ─── CRUD ─────────────────────────────────────────────────────────────────────

export async function createWorkflow(organizationId: string, input: CreateWorkflowInput) {
  validateSteps(input.steps);

  return prisma.workflow.create({
    data: {
      organizationId,
      name: input.name,
      description: input.description,
      trigger: input.trigger as object,
      steps: {
        create: input.steps.map((s, i) => ({
          key: s.key,
          type: s.type,
          config: s.config,
          nextStepKey: s.nextStepKey,
          branches: s.branches as object | undefined,
          position: s.position ?? i,
        })),
      },
    },
    include: { steps: { orderBy: { position: 'asc' } } },
  });
}

export async function listWorkflows(organizationId: string) {
  return prisma.workflow.findMany({
    where: { organizationId },
    include: {
      steps: { orderBy: { position: 'asc' } },
      _count: { select: { executions: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function getWorkflow(id: string, organizationId: string) {
  return prisma.workflow.findFirst({
    where: { id, organizationId },
    include: { steps: { orderBy: { position: 'asc' } } },
  });
}

export async function updateWorkflow(id: string, organizationId: string, input: UpdateWorkflowInput) {
  const workflow = await prisma.workflow.findFirst({ where: { id, organizationId } });
  if (!workflow) return null;

  // If steps are being replaced, delete existing and recreate
  if (input.steps) {
    validateSteps(input.steps);
    await prisma.workflowStep.deleteMany({ where: { workflowId: id } });
  }

  return prisma.workflow.update({
    where: { id },
    data: {
      name: input.name,
      description: input.description,
      isActive: input.isActive,
      trigger: input.trigger as object | undefined,
      version: { increment: 1 },
      ...(input.steps && {
        steps: {
          create: input.steps.map((s, i) => ({
            key: s.key,
            type: s.type,
            config: s.config,
            nextStepKey: s.nextStepKey,
            branches: s.branches as object | undefined,
            position: s.position ?? i,
          })),
        },
      }),
    },
    include: { steps: { orderBy: { position: 'asc' } } },
  });
}

export async function deleteWorkflow(id: string, organizationId: string) {
  return prisma.workflow.deleteMany({ where: { id, organizationId } });
}

// ─── Execution history ────────────────────────────────────────────────────────

export async function listExecutions(
  workflowId: string,
  organizationId: string,
  limit = 50,
) {
  return prisma.workflowExecution.findMany({
    where: { workflowId, organizationId },
    include: {
      stepLogs: { orderBy: { startedAt: 'asc' } },
    },
    orderBy: { startedAt: 'desc' },
    take: limit,
  });
}

export async function getExecution(id: string, organizationId: string) {
  return prisma.workflowExecution.findFirst({
    where: { id, organizationId },
    include: {
      workflow: { select: { id: true, name: true } },
      stepLogs: { orderBy: { startedAt: 'asc' } },
    },
  });
}

export async function cancelExecution(id: string, organizationId: string) {
  return prisma.workflowExecution.updateMany({
    where: { id, organizationId, status: 'RUNNING' },
    data: { status: 'CANCELLED', completedAt: new Date() },
  });
}

// ─── Validation ───────────────────────────────────────────────────────────────

function validateSteps(steps: CreateStepInput[]): void {
  const keys = new Set<string>();

  for (const step of steps) {
    if (keys.has(step.key)) {
      throw Object.assign(new Error(`Duplicate step key: "${step.key}"`), { status: 422 });
    }
    keys.add(step.key);
  }

  // Verify all nextStepKey and branch references point to a valid key
  for (const step of steps) {
    if (step.nextStepKey && !keys.has(step.nextStepKey)) {
      throw Object.assign(
        new Error(`Step "${step.key}" references unknown nextStepKey: "${step.nextStepKey}"`),
        { status: 422 },
      );
    }
    if (step.branches) {
      for (const branch of step.branches as Array<{ nextStepKey: string }>) {
        if (!keys.has(branch.nextStepKey)) {
          throw Object.assign(
            new Error(`Step "${step.key}" branch references unknown key: "${branch.nextStepKey}"`),
            { status: 422 },
          );
        }
      }
    }
  }

  // Must have an END step
  const hasEnd = steps.some((s) => s.type === WorkflowStepType.END);
  if (!hasEnd) {
    throw Object.assign(new Error('Workflow must include at least one END step'), { status: 422 });
  }
}
