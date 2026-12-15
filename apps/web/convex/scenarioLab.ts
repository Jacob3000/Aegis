import { action, internalMutation, mutation, query } from './_generated/server';
import { paginationOptsValidator } from 'convex/server';
import type { MutationCtx } from './_generated/server';
import { api, internal } from './_generated/api';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { PREDEFINED_SCENARIOS } from '../../../packages/core/src/experiment/scenarioLibrary';
import { resolvePublishedScenario } from './scenarioAuthoring';
import { DEFAULT_SUPPORTED_ACTIONS } from '../../../packages/core/src/experiment/authoring';
import { ScenarioSession } from '../../../packages/core/src/experiment/session';
import type { HumanAction, ScenarioActionRecord } from '../../../packages/core/src/experiment/session';
import {
  ACTION_EFFECTS,
  SUPPORTED_HUMAN_ACTIONS,
} from '../../../packages/core/src/experiment/actions';
import type { Scenario } from '../../../packages/core/src/experiment/models';
import type { Id } from './_generated/dataModel';

const ENGINE_VERSION = 'aegis-simulator-v0.1';
const MODEL_VERSIONS = ['estimator-baseline-v0.1', 'predictor-baseline-v0.1'];
const RUNNER_ROLES = new Set(['admin', 'engineer', 'researcher']);
const DECISION_ROLES = new Set(['admin', 'engineer', 'researcher', 'operator', 'decision_owner']);

function requireSupportedAction(action: string): asserts action is HumanAction {
  if (!SUPPORTED_HUMAN_ACTIONS.has(action as HumanAction)) {
    throw new Error(`Scenario action "${action}" is not supported by the simulation engine yet`);
  }
}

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

function applyScenarioOverrides(source: Scenario, seed: number, durationDays: number): Scenario {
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
      scenarioId: source.scenarioId,
      simulationDuration: durationDays,
    },
  };
}

async function resolveScenarioForOrg(
  ctx: MutationCtx,
  organisationId: Id<'organisations'>,
  scenarioId: string,
  scenarioVersion: string | undefined,
  seed: number | undefined,
  durationDays: number | undefined
): Promise<Scenario> {
  const builtIn = PREDEFINED_SCENARIOS.find((scenario) => scenario.scenarioId === scenarioId);
  if (builtIn) {
    if (scenarioVersion !== undefined && scenarioVersion !== builtIn.scenarioVersion) {
      throw new Error(
        `Unknown scenario version "${scenarioVersion}" for seeded scenario ${scenarioId}`
      );
    }
    return applyScenarioOverrides(builtIn, seed ?? builtIn.seed, durationDays ?? builtIn.durationDays);
  }
  const authored = await resolvePublishedScenario(
    ctx,
    organisationId,
    scenarioId,
    scenarioVersion
  );
  if (!authored) throw new Error('Unknown Scenario Lab scenario or no published version exists');
  return applyScenarioOverrides(
    authored.scenario,
    seed ?? authored.scenario.seed,
    durationDays ?? authored.scenario.durationDays
  );
}

function authoringMetadata(source: Scenario) {
  return {
    scenarioId: source.scenarioId,
    name: source.name,
    description: source.description,
    type: source.type,
    assetId: source.assetId,
    durationDays: source.durationDays,
    seed: source.seed,
    scenarioVersion: source.scenarioVersion,
    decisionWindowDays: source.decisionWindowDays,
    supportedActions: DEFAULT_SUPPORTED_ACTIONS,
    source: 'built-in' as const,
    category: null,
    tags: [],
  };
}

export const library = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    const builtIns = PREDEFINED_SCENARIOS.map((scenario) => authoringMetadata(scenario));
    const authored = await ctx.db
      .query('scenarioDefinitions')
      .withIndex('by_org_status', (q) =>
        q.eq('organisationId', organisationId).eq('status', 'published')
      )
      .collect();
    return [
      ...builtIns,
      ...authored.map((definition) => ({
        scenarioId: definition.scenarioId,
        name: definition.name,
        description: definition.description,
        type: definition.type,
        assetId: definition.assetId,
        durationDays: definition.durationDays,
        seed: definition.seed,
        scenarioVersion: definition.scenarioVersion,
        decisionWindowDays: definition.decisionWindowDays,
        supportedActions: definition.supportedActions,
        source: 'authored' as const,
        category: definition.category ?? null,
        tags: definition.tags ?? [],
        definitionId: definition._id,
      })),
    ];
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

    const scenario = applyScenarioOverrides(source, seed, durationDays);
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

    let status: 'completed' | 'failed' = 'completed';
    let error: string | undefined;
    let summary: ReturnType<ScenarioSession['getSummary']> | undefined;
    let timeline: ReturnType<ScenarioSession['getOperatorTimeline']> = [];
    let assessment: ReturnType<ScenarioSession['assess']> | undefined;

    try {
      const session = new ScenarioSession(scenario, seed);
      session.advanceToDay(durationDays);
      summary = session.getSummary();
      timeline = session.getOperatorTimeline();
      assessment = session.assess();
    } catch (e) {
      status = 'failed';
      error = String(e);
    }
    const completedAt = Date.now();

    // Ground truth remains inside EvaluationEngine. Only operationally safe
    // estimates, predictions, provenance and the Aegis assessment leave here.
    const estimatedDegradation = summary?.finalEstimatedDegradation;
    const result = status === 'completed' && assessment ? {
      finalEstimatedCondition: summary?.finalEstimatedCondition ?? 'Unknown',
      finalEstimatedDegradation: estimatedDegradation ?? null,
      predictionCount: summary?.numberOfPredictions ?? 0,
      timeline,
      assessment,
      evidenceBoundary: 'simulated sensor evidence; no live asset data',
      evaluationStatus: summary?.evaluationStatus ?? 'Failed',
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
      status,
      result,
      error,
      startedAt,
      completedAt,
    });
  },
});

// ---------------------------------------------------------------------------
// Interactive Scenario Lab sessions (Phase 2)
//
// These functions provide a steppable, pausable execution lifecycle. A session
// stores a replayable checkpoint (scenario snapshot + action log + day count);
// each advance reconstructs the deterministic core session, steps exactly one
// day, and persists only operator-safe fields. Evaluation-only GroundTruth is
// never written to these tables.
// ---------------------------------------------------------------------------

async function nextEventSeq(
  ctx: MutationCtx,
  sessionId: Id<'scenarioSessions'>
): Promise<number> {
  const last = await ctx.db
    .query('scenarioRunEvents')
    .withIndex('by_session', (q) => q.eq('sessionId', sessionId))
    .order('desc')
    .first();
  return last ? last.seq + 1 : 0;
}

export const startSession = mutation({
  args: {
    organisationId: v.id('organisations'),
    scenarioId: v.string(),
    scenarioVersion: v.optional(v.string()),
    seed: v.optional(v.number()),
    durationDays: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<Id<'scenarioSessions'>> => {
    const { userId, role } = await requireMembership(ctx, args.organisationId);
    requireRole(role, RUNNER_ROLES, 'start scenarios');

    const scenario = await resolveScenarioForOrg(
      ctx,
      args.organisationId,
      args.scenarioId,
      args.scenarioVersion,
      args.seed,
      args.durationDays
    );
    const seed = scenario.seed;
    const durationDays = scenario.durationDays;
    if (!Number.isInteger(seed)) throw new Error('Seed must be an integer');
    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 120) {
      throw new Error('Duration must be an integer from 1 to 120 days');
    }
    const configurationSnapshot = {
      ...scenario.configuration,
      scenarioId: scenario.scenarioId,
      seed,
      simulationDuration: durationDays,
    };
    const configurationHash = stableHash({
      scenarioId: scenario.scenarioId,
      scenarioVersion: scenario.scenarioVersion,
      seed,
      durationDays,
      configurationSnapshot,
    });

    const now = Date.now();
    const sessionId = await ctx.db.insert('scenarioSessions', {
      organisationId: args.organisationId,
      scenarioId: scenario.scenarioId,
      scenarioVersion: scenario.scenarioVersion,
      scenarioName: scenario.name,
      scenarioType: scenario.type,
      seed,
      durationDays,
      configurationSnapshot,
      configurationHash,
      scenarioSnapshot: scenario,
      engineVersion: ENGINE_VERSION,
      modelVersions: MODEL_VERSIONS,
      provenance: 'simulated',
      status: 'running',
      currentDay: 0,
      predictionIntervalDays: 5,
      actions: [],
      sessionVersion: 0,
      startedAt: now,
      updatedAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('scenarioRunEvents', {
      organisationId: args.organisationId,
      sessionId,
      seq: 0,
      day: 0,
      type: 'SessionCreated',
      at: now,
    });
    await recordAudit(ctx, args.organisationId, userId, 'scenarioSession.create', sessionId);
    return sessionId;
  },
});

export const advanceSession = mutation({
  args: {
    sessionId: v.id('scenarioSessions'),
    expectedVersion: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session) throw new Error('Scenario session not found');
    const { userId, role } = await requireMembership(ctx, session.organisationId);
    requireRole(role, RUNNER_ROLES, 'advance scenarios');

    if (args.expectedVersion !== undefined && args.expectedVersion !== session.sessionVersion) {
      throw new Error('Scenario session changed since it was last read; refresh before advancing');
    }
    if (session.status !== 'running') {
      throw new Error(`Cannot advance a session in the ${session.status} state`);
    }
    if (session.currentDay >= session.durationDays) {
      throw new Error('Scenario session has already completed');
    }

    // Deterministic replay from the compact checkpoint: no GroundTruth leaves
    // this handler and the trajectory matches a continuous run exactly.
    const core = ScenarioSession.fromCheckpoint({
      formatVersion: 1,
      scenario: session.scenarioSnapshot as Scenario,
      seed: session.seed,
      processedDays: session.currentDay,
      predictionIntervalDays: session.predictionIntervalDays,
      actions: session.actions as ScenarioActionRecord[],
    });
    core.step();

    const currentDay = core.getCurrentDay();
    const completed = core.isComplete();
    const timeline = core.getOperatorTimeline();
    const latest = timeline[timeline.length - 1];
    const summary = core.getSummary();
    const assessment = core.assess();
    const result = completed
      ? {
          finalEstimatedCondition: summary.finalEstimatedCondition,
          finalEstimatedDegradation: summary.finalEstimatedDegradation,
          predictionCount: summary.numberOfPredictions,
          timeline,
          assessment,
          evidenceBoundary: 'simulated sensor evidence; no live asset data',
        }
      : undefined;

    const now = Date.now();
    const sessionVersion = session.sessionVersion + 1;
    await ctx.db.patch(session._id, {
      currentDay,
      status: completed ? 'completed' : 'running',
      sessionVersion,
      updatedAt: now,
      ...(completed ? { completedAt: now, result } : {}),
    });
    await ctx.db.insert('scenarioRunEvents', {
      organisationId: session.organisationId,
      sessionId: session._id,
      seq: await nextEventSeq(ctx, session._id),
      day: currentDay,
      type: completed ? 'SessionCompleted' : 'SessionAdvanced',
      payload: latest
        ? {
            estimatedCondition: latest.estimatedCondition,
            estimatedDegradation: latest.estimatedDegradation,
            confidence: latest.confidence,
            evidenceCount: latest.evidenceCount,
            assessmentId: assessment.assessmentId,
            actionPosture: assessment.actionPosture,
            recommendedAction: assessment.recommendation.action,
          }
        : undefined,
      at: now,
    });
    await ctx.db.insert('scenarioAssessments', {
      organisationId: session.organisationId,
      sessionId: session._id,
      assessmentId: assessment.assessmentId,
      simulationDay: currentDay,
      provenance: 'simulated',
      payload: assessment,
      createdAt: now,
    });
    await recordAudit(ctx, session.organisationId, userId, 'scenarioSession.advance', session._id);

    return {
      sessionId: session._id,
      currentDay,
      status: completed ? ('completed' as const) : ('running' as const),
      sessionVersion,
      timelinePoint: latest ?? null,
      assessment,
      result: result ?? null,
    };
  },
});

export const pauseSession = mutation({
  args: { sessionId: v.id('scenarioSessions') },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session) throw new Error('Scenario session not found');
    const { userId, role } = await requireMembership(ctx, session.organisationId);
    requireRole(role, RUNNER_ROLES, 'pause scenarios');
    if (session.status !== 'running') {
      throw new Error(`Cannot pause a session in the ${session.status} state`);
    }
    const now = Date.now();
    const sessionVersion = session.sessionVersion + 1;
    await ctx.db.patch(session._id, { status: 'paused', sessionVersion, updatedAt: now });
    await ctx.db.insert('scenarioRunEvents', {
      organisationId: session.organisationId,
      sessionId: session._id,
      seq: await nextEventSeq(ctx, session._id),
      day: session.currentDay,
      type: 'SessionPaused',
      at: now,
    });
    await recordAudit(ctx, session.organisationId, userId, 'scenarioSession.pause', session._id);
    return { status: 'paused' as const, sessionVersion };
  },
});

export const resumeSession = mutation({
  args: { sessionId: v.id('scenarioSessions') },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session) throw new Error('Scenario session not found');
    const { userId, role } = await requireMembership(ctx, session.organisationId);
    requireRole(role, RUNNER_ROLES, 'resume scenarios');
    if (session.status !== 'paused') {
      throw new Error(`Cannot resume a session in the ${session.status} state`);
    }
    const now = Date.now();
    const sessionVersion = session.sessionVersion + 1;
    await ctx.db.patch(session._id, { status: 'running', sessionVersion, updatedAt: now });
    await ctx.db.insert('scenarioRunEvents', {
      organisationId: session.organisationId,
      sessionId: session._id,
      seq: await nextEventSeq(ctx, session._id),
      day: session.currentDay,
      type: 'SessionResumed',
      at: now,
    });
    await recordAudit(ctx, session.organisationId, userId, 'scenarioSession.resume', session._id);
    return { status: 'running' as const, sessionVersion };
  },
});

export const cancelSession = mutation({
  args: { sessionId: v.id('scenarioSessions') },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session) throw new Error('Scenario session not found');
    const { userId, role } = await requireMembership(ctx, session.organisationId);
    requireRole(role, RUNNER_ROLES, 'cancel scenarios');
    if (!['running', 'paused', 'awaiting_decision', 'configured'].includes(session.status)) {
      throw new Error(`Cannot cancel a session in the ${session.status} state`);
    }
    const now = Date.now();
    const sessionVersion = session.sessionVersion + 1;
    await ctx.db.patch(session._id, {
      status: 'cancelled',
      sessionVersion,
      updatedAt: now,
      completedAt: now,
    });
    await ctx.db.insert('scenarioRunEvents', {
      organisationId: session.organisationId,
      sessionId: session._id,
      seq: await nextEventSeq(ctx, session._id),
      day: session.currentDay,
      type: 'SessionCancelled',
      at: now,
    });
    await recordAudit(ctx, session.organisationId, userId, 'scenarioSession.cancel', session._id);
    return { status: 'cancelled' as const, sessionVersion };
  },
});

export const recordSessionDecision = mutation({
  args: {
    sessionId: v.id('scenarioSessions'),
    action: v.string(),
    posture: v.optional(v.string()),
    rationale: v.string(),
    additionalObservations: v.optional(v.string()),
    decisionConfidence: v.optional(v.string()),
    constraints: v.optional(v.array(v.string())),
    aegisRecommendation: v.optional(v.any()),
    agreesWithAegis: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session) throw new Error('Scenario session not found');
    const { userId, role } = await requireMembership(ctx, session.organisationId);
    requireRole(role, DECISION_ROLES, 'record human decisions');
    if (!['running', 'paused', 'awaiting_decision'].includes(session.status)) {
      throw new Error(`Cannot record a decision for a session in the ${session.status} state`);
    }
    requireSupportedAction(args.action);
    const rationale = args.rationale.trim();
    if (rationale.length < 10 || rationale.length > 2_000) {
      throw new Error('Rationale must be between 10 and 2,000 characters');
    }

    const now = Date.now();
    const aegisRecommendation =
      session.currentDay > 0
        ? ScenarioSession.fromCheckpoint({
            formatVersion: 1,
            scenario: session.scenarioSnapshot as Scenario,
            seed: session.seed,
            processedDays: session.currentDay,
            predictionIntervalDays: session.predictionIntervalDays,
            actions: session.actions as ScenarioActionRecord[],
          }).assess()
        : args.aegisRecommendation;
    const agreesWithAegis =
      aegisRecommendation && 'recommendation' in aegisRecommendation
        ? args.action === aegisRecommendation.recommendation.action
        : args.agreesWithAegis;

    const decisionId = await ctx.db.insert('scenarioSessionDecisions', {
      organisationId: session.organisationId,
      sessionId: session._id,
      simulationDay: session.currentDay,
      action: args.action,
      posture: args.posture,
      rationale,
      additionalObservations: args.additionalObservations,
      decisionConfidence: args.decisionConfidence,
      constraints: args.constraints,
      aegisRecommendation,
      agreesWithAegis,
      createdAt: now,
      createdBy: userId,
    });

    const sessionVersion = session.sessionVersion + 1;
    await ctx.db.patch(session._id, {
      status: 'awaiting_decision',
      sessionVersion,
      updatedAt: now,
    });
    await ctx.db.insert('scenarioRunEvents', {
      organisationId: session.organisationId,
      sessionId: session._id,
      seq: await nextEventSeq(ctx, session._id),
      day: session.currentDay,
      type: 'DecisionRecorded',
      payload: { decisionId, action: args.action },
      at: now,
    });
    await recordAudit(ctx, session.organisationId, userId, 'scenarioSession.decision', decisionId);
    return { decisionId, status: 'awaiting_decision' as const, sessionVersion };
  },
});

export const applySessionAction = mutation({
  args: {
    sessionId: v.id('scenarioSessions'),
    action: v.string(),
    decisionId: v.optional(v.id('scenarioSessionDecisions')),
    rationale: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session) throw new Error('Scenario session not found');
    const { userId, role } = await requireMembership(ctx, session.organisationId);
    requireRole(role, DECISION_ROLES, 'record human decisions');
    if (!['awaiting_decision', 'paused'].includes(session.status)) {
      throw new Error(`Cannot apply an action for a session in the ${session.status} state`);
    }
    requireSupportedAction(args.action);

    const applyAtDay = session.currentDay + 1;
    if (applyAtDay > session.durationDays) {
      throw new Error('Cannot apply an action after the simulation has ended');
    }

    const record: ScenarioActionRecord = {
      actionId: `action-${session._id}-d${applyAtDay}-${session.actions.length}`,
      action: args.action,
      decisionId: args.decisionId,
      rationale: args.rationale,
      applyAtDay,
      effect: ACTION_EFFECTS[args.action],
      appliedAt: `Day ${applyAtDay}`,
    };

    const now = Date.now();
    const sessionVersion = session.sessionVersion + 1;
    await ctx.db.patch(session._id, {
      actions: [...(session.actions as ScenarioActionRecord[]), record],
      status: 'running',
      sessionVersion,
      updatedAt: now,
    });
    await ctx.db.insert('scenarioActions', {
      organisationId: session.organisationId,
      sessionId: session._id,
      simulationDay: session.currentDay,
      actionId: record.actionId,
      action: record.action,
      decisionId: args.decisionId,
      rationale: record.rationale,
      applyAtDay,
      effect: record.effect,
      appliedAt: record.appliedAt,
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('scenarioRunEvents', {
      organisationId: session.organisationId,
      sessionId: session._id,
      seq: await nextEventSeq(ctx, session._id),
      day: applyAtDay,
      type: 'ActionApplied',
      payload: { action: args.action, effect: record.effect, applyAtDay },
      at: now,
    });
    await recordAudit(ctx, session.organisationId, userId, 'scenarioSession.action', session._id);
    return { status: 'running' as const, applyAtDay, sessionVersion };
  },
});

export const sessionDetail = query({
  args: { sessionId: v.id('scenarioSessions') },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session) throw new Error('Scenario session not found');
    await requireMembership(ctx, session.organisationId);
    const [decisions, events, assessments, actions] = await Promise.all([
      ctx.db
        .query('scenarioSessionDecisions')
        .withIndex('by_session', (q) => q.eq('sessionId', session._id))
        .order('asc')
        .collect(),
      ctx.db
        .query('scenarioRunEvents')
        .withIndex('by_session', (q) => q.eq('sessionId', session._id))
        .order('asc')
        .take(200),
      ctx.db
        .query('scenarioAssessments')
        .withIndex('by_session', (q) => q.eq('sessionId', session._id))
        .order('asc')
        .collect(),
      ctx.db
        .query('scenarioActions')
        .withIndex('by_session', (q) => q.eq('sessionId', session._id))
        .order('asc')
        .collect(),
    ]);
    return {
      session,
      decisions,
      assessments,
      actions,
      latestAssessment: assessments[assessments.length - 1]?.payload ?? null,
      events,
    };
  },
});

export const evaluateSession = mutation({
  args: { sessionId: v.id('scenarioSessions') },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session) throw new Error('Scenario session not found');
    const { userId, role } = await requireMembership(ctx, session.organisationId);
    requireRole(role, RUNNER_ROLES, 'evaluate scenarios');
    if (session.currentDay < 1) {
      throw new Error('Advance the session at least one day before evaluating it');
    }

    const decisions = await ctx.db
      .query('scenarioSessionDecisions')
      .withIndex('by_session', (q) => q.eq('sessionId', session._id))
      .order('asc')
      .collect();

    // Evaluation-only replay: GroundTruth is consumed here and written only to
    // the evaluation record, never to operator-facing session fields.
    const core = ScenarioSession.fromCheckpoint({
      formatVersion: 1,
      scenario: session.scenarioSnapshot as Scenario,
      seed: session.seed,
      processedDays: session.currentDay,
      predictionIntervalDays: session.predictionIntervalDays,
      actions: session.actions as ScenarioActionRecord[],
    });

    const records = decisions.map((decision) => {
      const timestamp = new Date(decision.createdAt).toISOString();
      return core.buildDecisionRecord({
        recordId: decision._id,
        timestamp,
        simulationDay: decision.simulationDay,
        action: decision.action as HumanAction,
        rationale: decision.rationale,
        decisionMaker: decision.createdBy,
        decisionTime: timestamp,
        decisionStatus: 'Decided',
        notes: decision.additionalObservations,
      });
    });

    const evaluation = core.evaluate(records);
    const now = Date.now();
    const existing = await ctx.db
      .query('scenarioEvaluationRecords')
      .withIndex('by_session', (q) => q.eq('sessionId', session._id))
      .order('desc')
      .first();

    let evaluationRecordId;
    if (existing) {
      await ctx.db.patch(existing._id, {
        evaluationId: evaluation.evaluationId,
        evaluatorVersion: evaluation.evaluatorVersion,
        simulationStartDay: evaluation.simulationStartDay,
        simulationEndDay: evaluation.simulationEndDay,
        payload: evaluation,
        createdAt: now,
        createdBy: userId,
      });
      evaluationRecordId = existing._id;
    } else {
      evaluationRecordId = await ctx.db.insert('scenarioEvaluationRecords', {
        organisationId: session.organisationId,
        sessionId: session._id,
        evaluationId: evaluation.evaluationId,
        evaluatorVersion: evaluation.evaluatorVersion,
        simulationStartDay: evaluation.simulationStartDay,
        simulationEndDay: evaluation.simulationEndDay,
        provenance: 'simulated',
        payload: evaluation,
        createdAt: now,
        createdBy: userId,
      });
    }

    await recordAudit(
      ctx,
      session.organisationId,
      userId,
      'scenarioSession.evaluate',
      evaluationRecordId
    );
    return { evaluationRecordId, evaluation };
  },
});

export const sessionEvaluation = query({
  args: { sessionId: v.id('scenarioSessions') },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.sessionId);
    if (!session) throw new Error('Scenario session not found');
    const { role } = await requireMembership(ctx, session.organisationId);
    requireRole(role, RUNNER_ROLES, 'view scenario evaluations');
    return await ctx.db
      .query('scenarioEvaluationRecords')
      .withIndex('by_session', (q) => q.eq('sessionId', session._id))
      .order('desc')
      .first();
  },
});

const COMPARISON_FIELDS = [
  'scenarioId',
  'scenarioVersion',
  'seed',
  'durationDays',
  'configurationHash',
  'engineVersion',
] as const;

export const compareSessions = mutation({
  args: {
    organisationId: v.id('organisations'),
    sessionIds: v.array(v.id('scenarioSessions')),
  },
  handler: async (ctx, args) => {
    const { userId, role } = await requireMembership(ctx, args.organisationId);
    requireRole(role, RUNNER_ROLES, 'compare scenarios');

    const uniqueIds = [...new Set(args.sessionIds)];
    if (uniqueIds.length !== 2) {
      throw new Error('Select exactly two distinct sessions to compare');
    }
    const [first, second] = await Promise.all([
      ctx.db.get(uniqueIds[0]),
      ctx.db.get(uniqueIds[1]),
    ]);
    if (!first || !second) throw new Error('Scenario session not found');
    if (
      first.organisationId !== args.organisationId ||
      second.organisationId !== args.organisationId
    ) {
      throw new Error('Both sessions must belong to the same organisation');
    }

    const mismatches: string[] = [];
    for (const field of COMPARISON_FIELDS) {
      if (JSON.stringify(first[field]) !== JSON.stringify(second[field])) {
        mismatches.push(field);
      }
    }
    if (JSON.stringify(first.modelVersions) !== JSON.stringify(second.modelVersions)) {
      mismatches.push('modelVersions');
    }

    const [firstEvaluation, secondEvaluation] = await Promise.all([
      ctx.db
        .query('scenarioEvaluationRecords')
        .withIndex('by_session', (q) => q.eq('sessionId', first._id))
        .order('desc')
        .first(),
      ctx.db
        .query('scenarioEvaluationRecords')
        .withIndex('by_session', (q) => q.eq('sessionId', second._id))
        .order('desc')
        .first(),
    ]);

    const summarise = (
      session: NonNullable<typeof first>,
      evaluation: typeof firstEvaluation
    ) => ({
      sessionId: session._id,
      scenarioId: session.scenarioId,
      scenarioName: session.scenarioName,
      scenarioVersion: session.scenarioVersion,
      seed: session.seed,
      durationDays: session.durationDays,
      configurationHash: session.configurationHash,
      status: session.status,
      currentDay: session.currentDay,
      finalEstimatedCondition: session.result?.finalEstimatedCondition ?? null,
      finalEstimatedDegradation: session.result?.finalEstimatedDegradation ?? null,
      actionCount: session.actions.length,
      evaluationId: evaluation?.evaluationId ?? null,
      metrics: evaluation?.payload?.results?.metrics ?? null,
    });

    const comparisonStatus = mismatches.length > 0 ? 'mismatched' : 'matched';
    const comparison = {
      status: comparisonStatus,
      comparable: mismatches.length === 0,
      mismatches,
      sessions: [summarise(first, firstEvaluation), summarise(second, secondEvaluation)],
    };

    const now = Date.now();
    const comparisonId = await ctx.db.insert('scenarioComparisons', {
      organisationId: args.organisationId,
      sessionIds: uniqueIds,
      status: comparisonStatus,
      mismatches,
      provenance: 'simulated',
      payload: comparison,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(
      ctx,
      args.organisationId,
      userId,
      'scenarioSession.compare',
      comparisonId
    );
    return { comparisonId, ...comparison };
  },
});

export const listComparisons = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, args) => {
    await requireMembership(ctx, args.organisationId);
    return await ctx.db
      .query('scenarioComparisons')
      .withIndex('by_org', (q) => q.eq('organisationId', args.organisationId))
      .order('desc')
      .take(20);
  },
});

// Bounded, cursor-based history for NFR pagination. The legacy `list*` queries
// remain for dashboards that only need a recent slice.
export const listComparisonsPage = query({
  args: {
    organisationId: v.id('organisations'),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireMembership(ctx, args.organisationId);
    return await ctx.db
      .query('scenarioComparisons')
      .withIndex('by_org', (q) => q.eq('organisationId', args.organisationId))
      .order('desc')
      .paginate(args.paginationOpts);
  },
});

export const listSessions = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, args) => {
    await requireMembership(ctx, args.organisationId);
    return await ctx.db
      .query('scenarioSessions')
      .withIndex('by_org', (q) => q.eq('organisationId', args.organisationId))
      .order('desc')
      .take(20);
  },
});

const sessionStatus = v.union(
  v.literal('configured'),
  v.literal('running'),
  v.literal('paused'),
  v.literal('awaiting_decision'),
  v.literal('completed'),
  v.literal('failed'),
  v.literal('cancelled')
);

export const listSessionsPage = query({
  args: {
    organisationId: v.id('organisations'),
    status: v.optional(sessionStatus),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    await requireMembership(ctx, args.organisationId);
    if (args.status !== undefined) {
      return await ctx.db
        .query('scenarioSessions')
        .withIndex('by_org_status', (q) =>
          q.eq('organisationId', args.organisationId).eq('status', args.status!)
        )
        .order('desc')
        .paginate(args.paginationOpts);
    }
    return await ctx.db
      .query('scenarioSessions')
      .withIndex('by_org', (q) => q.eq('organisationId', args.organisationId))
      .order('desc')
      .paginate(args.paginationOpts);
  },
});
