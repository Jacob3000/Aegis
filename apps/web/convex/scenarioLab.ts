import { action, internalMutation, mutation, query } from './_generated/server';
import { api, internal } from './_generated/api';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { PREDEFINED_SCENARIOS } from '../../../packages/core/src/experiment/scenarioLibrary';
import { ExperimentRunner } from '../../../packages/core/src/experiment/runner';
import type { Scenario } from '../../../packages/core/src/experiment/models';
import type { Id } from './_generated/dataModel';

const ENGINE_VERSION = 'aegis-simulator-v0.1';
const MODEL_VERSIONS = ['estimator-baseline-v0.1', 'predictor-baseline-v0.1'];
const RUNNER_ROLES = new Set(['admin', 'engineer', 'researcher']);
const DECISION_ROLES = new Set(['admin', 'engineer', 'researcher', 'operator', 'decision_owner']);

function requireRole(role: string, allowed: Set<string>, operation: string) {
  if (!allowed.has(role)) {
    throw new Error(`Your ${role} role cannot ${operation} in Scenario Lab`);
  }
}

function stableHash(value: unknown): string {
  const input = JSON.stringify(value);
  let hash = 5381;
  for (let index = 0; index < input.length; index += 1) {
    hash = ((hash << 5) + hash + input.charCodeAt(index)) >>> 0;
  }
  return `h${hash.toString(16)}`;
}

function selectedScenario(scenarioId: string, seed: number, durationDays: number): Scenario {
  const source = PREDEFINED_SCENARIOS.find((scenario) => scenario.scenarioId === scenarioId);
  if (!source) throw new Error('Unknown Scenario Lab scenario');
  return {
    ...source,
    seed,
    durationDays,
    configuration: {
      ...source.configuration,
      noiseLevels: { ...source.configuration.noiseLevels },
      sensorAvailability: {
        ...source.configuration.sensorAvailability,
        dropoutProbability: source.configuration.sensorAvailability?.dropoutProbability ?? 0,
      },
      seed,
    },
  };
}

function assessmentFor(estimatedDegradation: number | null | undefined) {
  const value = estimatedDegradation ?? 0;
  if (value >= 0.7) {
    return { posture: 'inspect', rationale: 'Estimated degradation has crossed the high-attention threshold.' };
  }
  if (value >= 0.4) {
    return { posture: 'plan-intervention', rationale: 'Estimated degradation warrants planning before the next decision window.' };
  }
  return { posture: 'monitor', rationale: 'Estimated condition remains within the monitoring range.' };
}

export const library = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    return PREDEFINED_SCENARIOS.map((scenario) => ({
      scenarioId: scenario.scenarioId,
      name: scenario.name,
      description: scenario.description,
      type: scenario.type,
      assetId: scenario.assetId,
      durationDays: scenario.durationDays,
      seed: scenario.seed,
      scenarioVersion: scenario.scenarioVersion,
    }));
  },
});

export const access = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    const { role } = await requireMembership(ctx, organisationId);
    return {
      role,
      canRun: RUNNER_ROLES.has(role),
      canRecordDecision: DECISION_ROLES.has(role),
    };
  },
});

export const list = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    return await ctx.db
      .query('scenarioExecutions')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .take(20);
  },
});

export const decisionsForExecution = query({
  args: { executionId: v.id('scenarioExecutions') },
  handler: async (ctx, { executionId }) => {
    const execution = await ctx.db.get(executionId);
    if (!execution) throw new Error('Scenario execution not found');
    await requireMembership(ctx, execution.organisationId);
    return await ctx.db
      .query('scenarioHumanDecisions')
      .withIndex('by_execution', (q) => q.eq('executionId', executionId))
      .order('desc')
      .collect();
  },
});

export const recordDecision = mutation({
  args: {
    executionId: v.id('scenarioExecutions'),
    posture: v.union(
      v.literal('monitor'),
      v.literal('inspect'),
      v.literal('plan-intervention'),
      v.literal('defer')
    ),
    rationale: v.string(),
  },
  handler: async (ctx, args) => {
    const execution = await ctx.db.get(args.executionId);
    if (!execution) throw new Error('Scenario execution not found');
    const { userId, role } = await requireMembership(ctx, execution.organisationId);
    requireRole(role, DECISION_ROLES, 'record human decisions');
    if (execution.status !== 'completed') {
      throw new Error('Human decisions can only be recorded for completed executions');
    }
    const rationale = args.rationale.trim();
    if (rationale.length < 10 || rationale.length > 2_000) {
      throw new Error('Rationale must be between 10 and 2,000 characters');
    }
    const decisionId = await ctx.db.insert('scenarioHumanDecisions', {
      organisationId: execution.organisationId,
      executionId: execution._id,
      posture: args.posture,
      rationale,
      createdAt: Date.now(),
      createdBy: userId,
    });
    await recordAudit(ctx, execution.organisationId, userId, 'scenarioHumanDecision.create', decisionId);
    return decisionId;
  },
});

export const persist = internalMutation({
  args: {
    organisationId: v.id('organisations'),
    actorId: v.string(),
    scenarioId: v.string(),
    scenarioVersion: v.string(),
    scenarioName: v.string(),
    scenarioType: v.string(),
    seed: v.number(),
    durationDays: v.number(),
    configurationSnapshot: v.any(),
    configurationHash: v.string(),
    status: v.union(v.literal('completed'), v.literal('failed')),
    result: v.optional(v.any()),
    error: v.optional(v.string()),
    startedAt: v.number(),
    completedAt: v.number(),
  },
  handler: async (ctx, args): Promise<Id<'scenarioExecutions'>> => {
    const { actorId, ...execution } = args;
    const executionId = await ctx.db.insert('scenarioExecutions', {
      ...execution,
      engineVersion: ENGINE_VERSION,
      modelVersions: MODEL_VERSIONS,
      provenance: 'simulated',
      createdAt: args.completedAt,
      createdBy: actorId,
    });
    await recordAudit(ctx, args.organisationId, actorId, 'scenarioExecution.create', executionId);
    return executionId;
  },
});

export const run = action({
  args: {
    organisationId: v.id('organisations'),
    scenarioId: v.string(),
    seed: v.optional(v.number()),
    durationDays: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<Id<'scenarioExecutions'>> => {
    // The guarded query establishes membership and execution authority before
    // any isolated work starts.
    const access = await ctx.runQuery(api.scenarioLab.access, { organisationId: args.organisationId });
    if (!access.canRun) throw new Error(`Your ${access.role} role cannot run scenarios in Scenario Lab`);
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error('Not authenticated');
    const source = PREDEFINED_SCENARIOS.find((scenario) => scenario.scenarioId === args.scenarioId);
    if (!source) throw new Error('Unknown Scenario Lab scenario');
    const seed = args.seed ?? source.seed;
    const durationDays = args.durationDays ?? source.durationDays;
    if (!Number.isInteger(seed)) throw new Error('Seed must be an integer');
    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 120) {
      throw new Error('Duration must be an integer from 1 to 120 days');
    }

    const scenario = selectedScenario(args.scenarioId, seed, durationDays);
    const configurationSnapshot = {
      ...scenario.configuration,
      scenarioId: scenario.scenarioId,
      seed,
      simulationDuration: durationDays,
    };
    const startedAt = Date.now();
    const configurationHash = stableHash({
      scenarioId: scenario.scenarioId,
      scenarioVersion: scenario.scenarioVersion,
      seed,
      durationDays,
      configurationSnapshot,
    });
    const run = new ExperimentRunner().runExperiment(scenario, seed);
    const completedAt = Date.now();

    // Ground truth remains inside EvaluationEngine. Only operationally safe
    // estimates, prediction counts and provenance leave this action.
    const estimatedDegradation = run.summary?.finalEstimatedDegradation;
    const result = run.status === 'Completed' ? {
      finalEstimatedCondition: run.summary?.finalEstimatedCondition ?? 'Unknown',
      finalEstimatedDegradation: estimatedDegradation ?? null,
      predictionCount: run.summary?.numberOfPredictions ?? 0,
      timeline: run.operatorTimeline ?? [],
      assessment: assessmentFor(estimatedDegradation),
      evidenceBoundary: 'simulated sensor evidence; no live asset data',
      evaluationStatus: run.summary?.evaluationStatus ?? 'Failed',
    } : undefined;
    return await ctx.runMutation(internal.scenarioLab.persist, {
      organisationId: args.organisationId,
      actorId: identity.subject,
      scenarioId: scenario.scenarioId,
      scenarioVersion: scenario.scenarioVersion,
      scenarioName: scenario.name,
      scenarioType: scenario.type,
      seed,
      durationDays,
      configurationSnapshot,
      configurationHash,
      status: run.status === 'Completed' ? 'completed' : 'failed',
      result,
      error: run.status === 'Failed' ? run.error ?? 'Simulation failed' : undefined,
      startedAt,
      completedAt,
    });
  },
});
