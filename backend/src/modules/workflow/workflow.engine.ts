import { WorkflowStep, WorkflowStepType } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { logger } from '../../lib/logger';
import { serializeContext } from './workflow.context';
import { evaluateGroup } from './workflow.evaluator';
import { ACTION_HANDLERS } from './workflow.actions';
import {
  WorkflowContext,
  StepResult,
  ConditionStepConfig,
  ConditionBranch,
} from './workflow.types';

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_STEPS_PER_EXECUTION = 50; // circuit breaker against infinite loops

// ─── Entry point ──────────────────────────────────────────────────────────────

/**
 * Execute a workflow from its first step through to END or failure.
 * Creates and updates a WorkflowExecution record throughout.
 */
export async function executeWorkflow(
  workflowId: string,
  ctx: WorkflowContext,
): Promise<void> {
  // Load workflow + steps in one query
  const workflow = await prisma.workflow.findUnique({
    where: { id: workflowId },
    include: { steps: { orderBy: { position: 'asc' } } },
  });

  if (!workflow || !workflow.isActive) {
    logger.warn('executeWorkflow: workflow not found or inactive', { workflowId });
    return;
  }

  // Build step map for O(1) lookup
  const stepMap = new Map<string, WorkflowStep>(workflow.steps.map((s) => [s.key, s]));

  // Create execution record
  const execution = await prisma.workflowExecution.create({
    data: {
      workflowId,
      organizationId: ctx.organizationId,
      status: 'RUNNING',
      triggerType: ctx.trigger.type,
      triggerPayload: ctx.trigger.payload as object,
      context: serializeContext(ctx) as object,
      contactPhone: ctx.contact.phone,
      conversationId: ctx.conversation?.id,
    },
  });

  ctx._executionId = execution.id;
  ctx._maxSteps = MAX_STEPS_PER_EXECUTION;
  ctx._stepCount = 0;

  logger.info('Workflow execution started', {
    executionId: execution.id,
    workflowId,
    trigger: ctx.trigger.type,
  });

  // Find start step — first by position, or explicitly keyed "start"
  const startStep = stepMap.get('start') ?? workflow.steps[0];
  if (!startStep) {
    await failExecution(execution.id, 'Workflow has no steps');
    return;
  }

  await runFromStep(startStep.key, stepMap, ctx, execution.id);
}

// ─── Step runner ──────────────────────────────────────────────────────────────

async function runFromStep(
  stepKey: string,
  stepMap: Map<string, WorkflowStep>,
  ctx: WorkflowContext,
  executionId: string,
): Promise<void> {
  let currentKey: string | null = stepKey;

  while (currentKey !== null) {
    if (ctx._stepCount++ >= ctx._maxSteps) {
      await failExecution(executionId, `Circuit breaker: exceeded ${ctx._maxSteps} steps`);
      return;
    }

    const step = stepMap.get(currentKey);
    if (!step) {
      await failExecution(executionId, `Step not found: "${currentKey}"`);
      return;
    }

    // Update execution pointer
    await prisma.workflowExecution.update({
      where: { id: executionId },
      data: { currentStepKey: currentKey },
    });

    const result = await executeStep(step, ctx, executionId);

    if (!result.success) {
      // Log failure but don't abort by default — step logs the error,
      // workflow continues to nextStepKey if provided
      logger.warn('Step failed', {
        executionId,
        stepKey: step.key,
        stepType: step.type,
        error: result.error,
      });
      // If no next step given, treat failure as end
      if (result.nextStepKey === undefined) {
        await failExecution(executionId, `Step "${step.key}" failed: ${result.error}`);
        return;
      }
    }

    currentKey = result.nextStepKey ?? null;
  }

  // Execution completed normally
  await prisma.workflowExecution.update({
    where: { id: executionId },
    data: {
      status: 'COMPLETED',
      completedAt: new Date(),
      context: serializeContext(ctx) as object,
    },
  });

  logger.info('Workflow execution completed', { executionId });
}

// ─── Single step execution ────────────────────────────────────────────────────

async function executeStep(
  step: WorkflowStep,
  ctx: WorkflowContext,
  executionId: string,
): Promise<StepResult> {
  // Create step log entry
  const stepLog = await prisma.workflowExecutionStep.create({
    data: {
      executionId,
      stepKey: step.key,
      stepType: step.type,
      status: 'STARTED',
      input: (step.config as object) ?? {},
    },
  });

  let result: StepResult;

  try {
    if (step.type === WorkflowStepType.END) {
      result = { success: true, nextStepKey: null };
    } else if (step.type === WorkflowStepType.CONDITION) {
      result = executeConditionStep(step, ctx);
    } else if (step.type === WorkflowStepType.ACTION_WAIT) {
      result = await ACTION_HANDLERS['ACTION_WAIT'](step.config, ctx);
      if (result.success) result.nextStepKey = step.nextStepKey ?? null;
    } else {
      const handler = ACTION_HANDLERS[step.type as string];
      if (!handler) {
        result = { success: false, error: `No handler for step type: ${step.type}` };
      } else {
        result = await handler(step.config, ctx);
        if (result.success) result.nextStepKey = step.nextStepKey ?? null;
      }
    }
  } catch (err) {
    result = { success: false, error: (err as Error).message };
  }

  // Update step log
  await prisma.workflowExecutionStep.update({
    where: { id: stepLog.id },
    data: {
      status: result.success ? 'COMPLETED' : 'FAILED',
      output: (result.output as object) ?? {},
      errorMessage: result.error,
      completedAt: new Date(),
    },
  });

  return result;
}

// ─── Condition step (sync — no I/O) ──────────────────────────────────────────

function executeConditionStep(step: WorkflowStep, ctx: WorkflowContext): StepResult {
  const config = step.config as unknown as ConditionStepConfig;
  const branches = (step.branches as unknown as ConditionBranch[] | null) ?? [];

  if (!config.group) {
    return { success: false, error: 'CONDITION step missing config.group' };
  }

  const conditionResult = evaluateGroup(config.group, ctx);

  // Find matching branch
  const branch = branches.find((b) => b.when === conditionResult);
  if (!branch) {
    // No matching branch = end gracefully
    return { success: true, nextStepKey: step.nextStepKey ?? null };
  }

  return {
    success: true,
    nextStepKey: branch.nextStepKey,
    output: { conditionResult, matchedBranch: branch.when },
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function failExecution(executionId: string, errorMessage: string): Promise<void> {
  logger.error('Workflow execution failed', { executionId, errorMessage });
  await prisma.workflowExecution.update({
    where: { id: executionId },
    data: { status: 'FAILED', completedAt: new Date(), errorMessage },
  });
}
