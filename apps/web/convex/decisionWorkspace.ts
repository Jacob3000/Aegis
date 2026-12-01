import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { Id, Doc } from './_generated/dataModel';
import { QueryCtx, MutationCtx } from './_generated/server';
import { requireAssetAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString, requirePositiveTimestamp, requireFiniteNumber, requireNonNegative } from './validation';
import { loadDecisionInputs, DecisionInputs } from './reasoningInputs';

// Decision engine — single source of truth for alternative evaluation
// (Stage 3 extraction). Hard constraints gate feasibility before any soft
// score is considered (AEG-REQ-036 / AEG-ACC-022).
import { DecisionEngine } from '../../../packages/core/src/decision/engine';
import type {
  Constraint,
  DecisionAlternative,
  MissionModel,
  DecisionSituation,
} from '../../../packages/core/src/domain/decision';

const DEFAULT_CONSTRAINTS: Constraint[] = [
  {
    name: 'Maximum downtime',
    value: 24,
    unit: 'hours',
    severity: 'Hard operational limit',
    hardOrSoft: 'Hard',
    source: 'default-policy',
  },
  {
    name: 'Prefer low downtime',
    value: 8,
    unit: 'hours',
    severity: 'Soft preference',
    hardOrSoft: 'Soft',
    source: 'default-policy',
  },
];

const MISSION_PRIORITY: Record<string, 1 | 2 | 3 | 4 | 5> = {
  low: 2,
  medium: 3,
  high: 4,
  critical: 5,
};

function missionModelOf(mission: Doc<'missions'> | null): MissionModel {
  const priority = mission ? MISSION_PRIORITY[mission.priority] ?? 3 : 3;
  return {
    name: mission?.name ?? 'Unassigned',
    description: mission?.objective ?? '',
    objectives: {
      safety: { name: 'Safety', description: 'Mission safety objective', priority },
      continuity: { name: 'Continuity', description: 'Operational continuity objective', priority },
      cost: { name: 'Cost', description: 'Lifecycle cost objective', priority },
    },
  };
}

function toAlternative(doc: Doc<'decisionAlternatives'>): DecisionAlternative {
  return {
    id: doc._id,
    name: doc.name,
    description: doc.description ?? '',
    actionType: doc.actionType,
    estimatedCost: doc.estimatedCost,
    estimatedDowntime: doc.estimatedDowntime,
    safetyImpact: doc.safetyImpact,
    continuityImpact: doc.continuityImpact,
    lifecycleImpact: doc.lifecycleImpact ?? 'Unknown',
    informationImpact: doc.informationImpact,
    reversibility: doc.reversibility,
    timeRequirementDays: doc.timeRequirementDays,
    prerequisites: doc.prerequisites ?? [],
    predictedOutcomes: doc.predictedOutcomes ?? [],
    uncertainties: doc.uncertainties ?? [],
    assumptions: doc.assumptions ?? [],
  };
}

interface BuiltSituation {
  inputs: DecisionInputs;
  situation: DecisionSituation;
}

async function buildSituation(
  ctx: QueryCtx,
  assetId: Id<'assets'>,
  decisionId: string
): Promise<BuiltSituation> {
  const inputs = await loadDecisionInputs(ctx, assetId);
  const alternativeDocs = await ctx.db
    .query('decisionAlternatives')
    .withIndex('by_asset', (q) => q.eq('assetId', assetId))
    .collect();
  const engine = new DecisionEngine();
  const situation = engine.analyzeSituation(
    decisionId,
    assetId,
    0,
    inputs.currentEstimatedState,
    inputs.currentPrediction,
    missionModelOf(inputs.mission),
    DEFAULT_CONSTRAINTS,
    inputs.timeAvailableDays,
    alternativeDocs.map(toAlternative)
  );
  return { inputs, situation };
}

const alternativeArgs = {
  name: v.string(),
  description: v.optional(v.string()),
  actionType: v.union(
    v.literal('Physical Intervention'),
    v.literal('Information Gathering'),
    v.literal('Monitor')
  ),
  estimatedCost: v.union(
    v.literal('Low'),
    v.literal('Moderate'),
    v.literal('High'),
    v.literal('Very High'),
    v.literal('Unknown')
  ),
  estimatedDowntime: v.number(),
  safetyImpact: v.union(v.literal('High'), v.literal('Moderate'), v.literal('Low')),
  continuityImpact: v.union(
    v.literal('Positive'),
    v.literal('Minimal Disruption'),
    v.literal('Moderate Disruption'),
    v.literal('High Disruption')
  ),
  lifecycleImpact: v.optional(v.string()),
  informationImpact: v.union(v.literal('High'), v.literal('Moderate'), v.literal('Low')),
  reversibility: v.union(
    v.literal('High'),
    v.literal('Moderate'),
    v.literal('Low'),
    v.literal('Unknown')
  ),
  timeRequirementDays: v.number(),
  prerequisites: v.optional(v.array(v.string())),
  predictedOutcomes: v.optional(v.array(v.string())),
  uncertainties: v.optional(v.array(v.string())),
  assumptions: v.optional(v.array(v.string())),
};

function validateAlternativeNumbers(args: {
  estimatedDowntime: number;
  timeRequirementDays: number;
}): void {
  requireFiniteNumber(args.estimatedDowntime, 'estimatedDowntime');
  requireNonNegative(args.estimatedDowntime, 'estimatedDowntime');
  requireFiniteNumber(args.timeRequirementDays, 'timeRequirementDays');
  requireNonNegative(args.timeRequirementDays, 'timeRequirementDays');
}

/**
 * Decision Workspace: the Understand → Explore → Compare → Decide → Record
 * flow (USER_JOURNEYS_AND_FLOWS §6). The analysis query is read-only; the
 * record mutation freezes context and alternatives into the write-once
 * decision snapshot (AEG-REQ-039) at decision time.
 */
export const analyze = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    const { asset } = await requireAssetAccess(ctx, assetId);
    const { inputs, situation } = await buildSituation(ctx, assetId, `workspace-${assetId}`);
    const recentDecisions = await ctx.db
      .query('decisions')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .take(5);

    return {
      asset: {
        _id: asset._id,
        name: asset.name,
        assetType: asset.assetType,
        criticality: asset.criticality,
        lifecycleStatus: asset.lifecycleStatus,
        missionId: asset.missionId ?? null,
      },
      mission: inputs.mission
        ? {
            _id: inputs.mission._id,
            name: inputs.mission.name,
            objective: inputs.mission.objective,
            priority: inputs.mission.priority,
            constraints: inputs.mission.constraints ?? [],
            riskAppetite: inputs.mission.riskAppetite ?? null,
            decisionWindowDays: inputs.mission.decisionWindowDays ?? null,
          }
        : null,
      timeWindow: { days: situation.timeAvailableDays, configured: inputs.windowConfigured },
      urgency: situation.urgency,
      informationGaps: situation.informationGaps,
      uncertaintyLevel: situation.uncertaintyLevel,
      constraints: situation.constraints,
      weights: situation.decisionQualityConfiguration,
      alternatives: situation.availableAlternatives,
      analysis: situation.analysisResults,
      leadingAlternativeId: situation.leadingAlternativeId ?? null,
      decisionEngineVersion: situation.decisionEngineVersion,
      state: {
        condition: inputs.currentEstimatedState.condition,
        confidenceLevel: inputs.currentEstimatedState.confidenceLevel,
        evidenceAgreement: inputs.currentEstimatedState.evidenceAgreement,
        estimatedDegradation: inputs.currentEstimatedState.estimatedDegradation,
        range: inputs.currentEstimatedState.range,
        timestamp: inputs.currentEstimatedState.timestamp,
        estimatorVersion: inputs.currentEstimatedState.estimatorVersion,
      },
      prediction: {
        predictionVersion: inputs.currentPrediction.predictionVersion,
        timestamp: inputs.currentPrediction.timestamp,
        horizons: inputs.currentPrediction.horizons.map((h) => ({
          horizonDays: h.horizonDays,
          centralEstimate: h.centralEstimate,
          range: h.range,
          predictedCondition: h.predictedCondition,
          trajectory: h.trajectory,
          confidence: h.confidence,
          uncertaintyDrivers: h.uncertaintyDrivers,
        })),
      },
      evidence: {
        conflictChannels: inputs.conflictChannels,
        freshChannels: inputs.freshChannels,
        missingChannels: inputs.missingChannels,
        observationCountInWindow: inputs.observationCountInWindow,
        latestObservationAt: inputs.latestObservationAt,
      },
      recentDecisions: recentDecisions.map((d) => ({
        _id: d._id,
        disposition: d.disposition,
        selectedAlternativeId: d.selectedAlternativeId ?? null,
        decidedAt: d.decidedAt,
        rationale: d.rationale,
      })),
    };
  },
});

export const listAlternatives = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    return await ctx.db
      .query('decisionAlternatives')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('asc')
      .collect();
  },
});

export const addAlternative = mutation({
  args: { assetId: v.id('assets'), ...alternativeArgs },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    requireNonEmptyString(args.name, 'name', 200);
    validateAlternativeNumbers(args);
    const now = Date.now();
    const alternativeId = await ctx.db.insert('decisionAlternatives', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      name: args.name,
      description: args.description,
      actionType: args.actionType,
      estimatedCost: args.estimatedCost,
      estimatedDowntime: args.estimatedDowntime,
      safetyImpact: args.safetyImpact,
      continuityImpact: args.continuityImpact,
      lifecycleImpact: args.lifecycleImpact,
      informationImpact: args.informationImpact,
      reversibility: args.reversibility,
      timeRequirementDays: args.timeRequirementDays,
      prerequisites: args.prerequisites,
      predictedOutcomes: args.predictedOutcomes,
      uncertainties: args.uncertainties,
      assumptions: args.assumptions,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'decisionAlternative.create', alternativeId);
    return alternativeId;
  },
});

export const updateAlternative = mutation({
  args: { alternativeId: v.id('decisionAlternatives'), ...alternativeArgs },
  handler: async (ctx, args) => {
    const alternative = await ctx.db.get(args.alternativeId);
    if (!alternative) throw new Error('Alternative not found');
    const { userId } = await requireMembership(ctx, alternative.organisationId);
    requireNonEmptyString(args.name, 'name', 200);
    validateAlternativeNumbers(args);
    await ctx.db.patch(args.alternativeId, {
      name: args.name,
      description: args.description,
      actionType: args.actionType,
      estimatedCost: args.estimatedCost,
      estimatedDowntime: args.estimatedDowntime,
      safetyImpact: args.safetyImpact,
      continuityImpact: args.continuityImpact,
      lifecycleImpact: args.lifecycleImpact,
      informationImpact: args.informationImpact,
      reversibility: args.reversibility,
      timeRequirementDays: args.timeRequirementDays,
      prerequisites: args.prerequisites,
      predictedOutcomes: args.predictedOutcomes,
      uncertainties: args.uncertainties,
      assumptions: args.assumptions,
    });
    await recordAudit(
      ctx,
      alternative.organisationId,
      userId,
      'decisionAlternative.update',
      args.alternativeId
    );
    return args.alternativeId;
  },
});

export const removeAlternative = mutation({
  args: { alternativeId: v.id('decisionAlternatives') },
  handler: async (ctx, { alternativeId }) => {
    const alternative = await ctx.db.get(alternativeId);
    if (!alternative) throw new Error('Alternative not found');
    const { userId } = await requireMembership(ctx, alternative.organisationId);
    await ctx.db.delete(alternativeId);
    await recordAudit(ctx, alternative.organisationId, userId, 'decisionAlternative.delete', alternativeId);
    return alternativeId;
  },
});

/**
 * Records the human decision. The context snapshot is rebuilt from current
 * operational records at this moment and frozen with the decision — later
 * evidence or alternative edits never rewrite it (AEG-ACC-023).
 */
export const record = mutation({
  args: {
    assetId: v.id('assets'),
    missionId: v.optional(v.id('missions')),
    disposition: v.union(
      v.literal('Select'),
      v.literal('Defer'),
      v.literal('RequestInformation'),
      v.literal('Escalate')
    ),
    selectedAlternativeId: v.optional(v.string()),
    rationale: v.string(),
    decidedAt: v.number(),
  },
  handler: async (ctx: MutationCtx, args) => {
    const asset = await ctx.db.get(args.assetId);
    if (!asset) throw new Error('Asset not found');
    const { userId, role } = await requireMembership(ctx, asset.organisationId);
    if (role === 'viewer') {
      throw new Error('Viewers cannot record decisions — human accountability requires an acting decision owner');
    }
    requireNonEmptyString(args.rationale, 'rationale', 5000);
    requirePositiveTimestamp(args.decidedAt, 'decidedAt');
    if (args.missionId) {
      const mission = await ctx.db.get(args.missionId);
      if (!mission) throw new Error('Mission not found');
      if (mission.organisationId !== asset.organisationId) {
        throw new Error('Mission belongs to a different organisation');
      }
    }

    const { inputs, situation } = await buildSituation(
      ctx,
      args.assetId,
      `pre-${args.assetId}-${args.decidedAt}`
    );

    if (args.disposition === 'Select') {
      if (!args.selectedAlternativeId) {
        throw new Error('Select disposition requires a selected alternative');
      }
      const analysis = situation.analysisResults.find(
        (a) => a.alternativeId === args.selectedAlternativeId
      );
      if (!analysis) {
        throw new Error('Selected alternative does not exist for this asset');
      }
      if (!analysis.isFeasible) {
        // AEG-ACC-022: a hard constraint violation is not overridable by a
        // soft score or by the human selection.
        throw new Error(
          `Selected alternative violates a hard constraint: ${analysis.infeasibilityReason || 'infeasible'}`
        );
      }
    } else if (args.selectedAlternativeId) {
      throw new Error('selectedAlternativeId is only valid for the Select disposition');
    }

    const differedFromAegis =
      args.disposition === 'Select' &&
      situation.leadingAlternativeId !== undefined &&
      situation.leadingAlternativeId !== null &&
      situation.leadingAlternativeId !== args.selectedAlternativeId;

    situation.humanDecision = {
      selectedAlternativeId: args.selectedAlternativeId ?? '',
      decisionMaker: userId,
      decisionTime: new Date(args.decidedAt).toISOString(),
      reason: args.rationale,
      differedFromAegis,
    };

    const now = Date.now();
    const contextSnapshot = {
      kind: 'decisionContext' as const,
      capturedAt: now,
      capturedBy: 'aegis-decision-workspace',
      situation,
      asset: {
        id: asset._id,
        name: asset.name,
        assetType: asset.assetType,
        criticality: asset.criticality,
      },
      missionContext: inputs.mission
        ? {
            id: inputs.mission._id,
            name: inputs.mission.name,
            objective: inputs.mission.objective,
            priority: inputs.mission.priority,
            constraints: inputs.mission.constraints ?? [],
            riskAppetite: inputs.mission.riskAppetite ?? null,
            decisionWindowDays: inputs.mission.decisionWindowDays ?? null,
          }
        : null,
      evidenceContext: {
        informationGaps: inputs.informationGaps,
        conflictChannels: inputs.conflictChannels,
        freshChannels: inputs.freshChannels,
        missingChannels: inputs.missingChannels,
        observationCountInWindow: inputs.observationCountInWindow,
        latestObservationAt: inputs.latestObservationAt,
      },
      stateContext: {
        condition: inputs.currentEstimatedState.condition,
        confidenceLevel: inputs.currentEstimatedState.confidenceLevel,
        evidenceAgreement: inputs.currentEstimatedState.evidenceAgreement,
        estimatedDegradation: inputs.currentEstimatedState.estimatedDegradation,
        range: inputs.currentEstimatedState.range,
        timestamp: inputs.currentEstimatedState.timestamp,
        estimatorVersion: inputs.currentEstimatedState.estimatorVersion,
      },
      predictionContext: {
        predictionVersion: inputs.currentPrediction.predictionVersion,
        timestamp: inputs.currentPrediction.timestamp,
        horizons: inputs.currentPrediction.horizons.map((h) => ({
          horizonDays: h.horizonDays,
          centralEstimate: h.centralEstimate,
          range: h.range,
          predictedCondition: h.predictedCondition,
          trajectory: h.trajectory,
          confidence: h.confidence,
          uncertaintyDrivers: h.uncertaintyDrivers,
        })),
      },
      humanDecision: {
        decisionMaker: userId,
        role,
        decidedAt: args.decidedAt,
        rationale: args.rationale,
        differedFromAegis,
      },
    };

    const decisionId = await ctx.db.insert('decisions', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      missionId: args.missionId,
      disposition: args.disposition,
      selectedAlternativeId: args.selectedAlternativeId,
      rationale: args.rationale,
      contextSnapshot,
      actorId: userId,
      decidedAt: args.decidedAt,
      decisionEngineVersion: situation.decisionEngineVersion,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'decision.create', decisionId);
    return decisionId;
  },
});

/**
 * Decision Centre: organisation-wide decision history with counts
 * (IA: Decision Centre → Decision History).
 */
export const centre = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    const { role } = await requireMembership(ctx, organisationId);
    const decisions = await ctx.db
      .query('decisions')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .take(50);

    const rows = await Promise.all(
      decisions.map(async (d) => {
        const asset = await ctx.db.get(d.assetId);
        const mission = d.missionId ? await ctx.db.get(d.missionId) : null;
        const snapshot = d.contextSnapshot as
          | { situation?: { availableAlternatives?: DecisionAlternative[] } }
          | null;
        const selectedAlternative =
          d.selectedAlternativeId && snapshot?.situation?.availableAlternatives
            ? snapshot.situation.availableAlternatives.find((a) => a.id === d.selectedAlternativeId) ??
              null
            : null;
        return {
          _id: d._id,
          assetId: d.assetId,
          assetName: asset?.name ?? 'Unknown asset',
          missionName: mission?.name ?? null,
          disposition: d.disposition,
          selectedAlternativeName: selectedAlternative?.name ?? d.selectedAlternativeId ?? null,
          rationale: d.rationale,
          actorId: d.actorId,
          decidedAt: d.decidedAt,
        };
      })
    );

    const counts = {
      Select: rows.filter((r) => r.disposition === 'Select').length,
      Defer: rows.filter((r) => r.disposition === 'Defer').length,
      RequestInformation: rows.filter((r) => r.disposition === 'RequestInformation').length,
      Escalate: rows.filter((r) => r.disposition === 'Escalate').length,
    };

    return { role, decisions: rows, counts, total: rows.length };
  },
});
