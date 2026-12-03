import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireFiniteNumber, requireNonEmptyString } from './validation';
import { validateModelPrediction } from '../../../packages/core/src/learning/modelAdapter';
import {
  compareShadowOutcomes,
  summariseShadowOutcomes,
} from '../../../packages/core/src/learning/shadowEvaluation';
import type { ShadowOutcome } from '../../../packages/core/src/learning/shadowEvaluation';
import type { Doc, Id } from './_generated/dataModel';

const horizonValidator = v.object({
  value: v.number(),
  unit: v.union(v.literal('hours'), v.literal('days'), v.literal('cycles')),
});

const predictedValidator = v.union(
  v.object({ kind: v.literal('point'), value: v.number() }),
  v.object({ kind: v.literal('distribution'), mean: v.number(), stdDev: v.number() })
);

const intervalValidator = v.object({
  lower: v.number(),
  upper: v.number(),
  level: v.number(),
});

const provenanceValidator = v.object({
  modelId: v.string(),
  modelVersion: v.string(),
  modelType: v.string(),
  target: v.string(),
  featureSchemaVersion: v.string(),
  source: v.union(v.literal('registry'), v.literal('local'), v.literal('simulation')),
  trainingRunId: v.optional(v.string()),
  trainingDatasetChecksum: v.optional(v.string()),
  artefactChecksum: v.optional(v.string()),
});

async function loadModel(ctx: Parameters<typeof requireMembership>[0], modelVersionId: Id<'modelVersions'>) {
  const model = await ctx.db.get(modelVersionId);
  if (!model) throw new Error('Model version not found');
  await requireMembership(ctx, model.organisationId);
  return model;
}

export const record = mutation({
  args: {
    assetId: v.id('assets'),
    candidateModelVersionId: v.id('modelVersions'),
    incumbentModelVersionId: v.optional(v.id('modelVersions')),
    target: v.string(),
    horizon: horizonValidator,
    predicted: predictedValidator,
    interval: v.optional(intervalValidator),
    provenance: provenanceValidator,
    limitations: v.array(v.string()),
    inferredAt: v.number(),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    const candidate = await loadModel(ctx, args.candidateModelVersionId);
    if (candidate.organisationId !== asset.organisationId) {
      throw new Error('Candidate model version belongs to a different organisation');
    }
    requireNonEmptyString(args.target, 'target', 200);
    if (candidate.target !== args.target) {
      throw new Error(
        `Candidate model predicts "${candidate.target}", not "${args.target}"`
      );
    }

    const prediction = validateModelPrediction({
      assetId: String(args.assetId),
      target: args.target,
      horizon: args.horizon,
      predicted: args.predicted,
      ...(args.interval ? { interval: args.interval } : {}),
      provenance: args.provenance,
      limitations: args.limitations,
      inferredAt: args.inferredAt,
    });

    let incumbentModelVersionId = args.incumbentModelVersionId;
    if (incumbentModelVersionId !== undefined) {
      const incumbent = await loadModel(ctx, incumbentModelVersionId);
      if (incumbent.organisationId !== asset.organisationId) {
        throw new Error('Incumbent model version belongs to a different organisation');
      }
      if (incumbent.modelType !== candidate.modelType || incumbent.target !== candidate.target) {
        throw new Error('Incumbent must be the same modelType and target as the candidate');
      }
    } else {
      const sameFamily = await ctx.db
        .query('modelVersions')
        .withIndex('by_org', (q) => q.eq('organisationId', asset.organisationId))
        .collect();
      incumbentModelVersionId = sameFamily.find(
        (model) =>
          model._id !== candidate._id &&
          model.deploymentStatus === 'deployed' &&
          model.modelType === candidate.modelType &&
          model.target === candidate.target
      )?._id;
    }

    const now = Date.now();
    const shadowEvaluationId = await ctx.db.insert('shadowEvaluations', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      candidateModelVersionId: args.candidateModelVersionId,
      incumbentModelVersionId,
      target: prediction.target,
      horizon: prediction.horizon,
      predicted: prediction.predicted,
      interval: prediction.interval,
      provenance: prediction.provenance,
      limitations: prediction.limitations,
      inferredAt: prediction.inferredAt,
      status: 'pending_outcome',
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(
      ctx,
      asset.organisationId,
      userId,
      'shadowEvaluation.record',
      shadowEvaluationId
    );
    return shadowEvaluationId;
  },
});

export const recordOutcome = mutation({
  args: {
    shadowEvaluationId: v.id('shadowEvaluations'),
    value: v.number(),
    observedAt: v.number(),
  },
  handler: async (ctx, args) => {
    const shadow = await ctx.db.get(args.shadowEvaluationId);
    if (!shadow) throw new Error('Shadow evaluation not found');
    const { userId } = await requireAssetAccess(ctx, shadow.assetId);
    if (shadow.status === 'observed') {
      throw new Error('Shadow outcome already recorded — outcomes are one-shot');
    }
    requireFiniteNumber(args.value, 'value');
    requireFiniteNumber(args.observedAt, 'observedAt');
    const value = args.value;
    const observedAt = args.observedAt;
    if (observedAt <= 0) throw new Error('observedAt must be a positive timestamp');
    if (observedAt < shadow.inferredAt) {
      throw new Error('observedAt cannot precede the shadow inference time');
    }
    const predictedValue =
      shadow.predicted.kind === 'point' ? shadow.predicted.value : shadow.predicted.mean;
    const error = predictedValue - value;
    const intervalCovered = shadow.interval
      ? value >= shadow.interval.lower && value <= shadow.interval.upper
      : undefined;
    const now = Date.now();
    await ctx.db.patch(args.shadowEvaluationId, {
      status: 'observed',
      observation: {
        value,
        observedAt,
        error,
        absoluteError: Math.abs(error),
        ...(intervalCovered !== undefined ? { intervalCovered } : {}),
        leadTime: observedAt - shadow.inferredAt,
        recordedAt: now,
        recordedBy: userId,
      },
    });
    await recordAudit(
      ctx,
      shadow.organisationId,
      userId,
      'shadowEvaluation.observe',
      args.shadowEvaluationId
    );
    return args.shadowEvaluationId;
  },
});

function toOutcome(doc: Doc<'shadowEvaluations'>): ShadowOutcome {
  const observation = doc.observation;
  if (!observation) throw new Error('Shadow evaluation has no outcome yet');
  return {
    modelVersionId: String(doc.candidateModelVersionId),
    assetId: String(doc.assetId),
    target: doc.target,
    horizon: doc.horizon,
    predictedValue: doc.predicted.kind === 'point' ? doc.predicted.value : doc.predicted.mean,
    observedValue: observation.value,
    error: observation.error,
    absoluteError: observation.absoluteError,
    intervalCovered: observation.intervalCovered ?? null,
    leadTime: observation.leadTime,
    inferredAt: doc.inferredAt,
    observedAt: observation.observedAt,
    provenance: doc.provenance,
    limitations: doc.limitations,
  };
}

async function loadOutcomes(
  ctx: Parameters<typeof requireMembership>[0],
  modelVersionId: Id<'modelVersions'>
): Promise<ShadowOutcome[]> {
  const docs = await ctx.db
    .query('shadowEvaluations')
    .withIndex('by_model', (q) => q.eq('candidateModelVersionId', modelVersionId))
    .collect();
  return docs.filter((doc) => doc.status === 'observed').map(toOutcome);
}

export const summary = query({
  args: {
    candidateModelVersionId: v.id('modelVersions'),
    incumbentModelVersionId: v.optional(v.id('modelVersions')),
  },
  handler: async (ctx, args) => {
    const candidate = await loadModel(ctx, args.candidateModelVersionId);
    const candidateDocs = await ctx.db
      .query('shadowEvaluations')
      .withIndex('by_model', (q) =>
        q.eq('candidateModelVersionId', args.candidateModelVersionId)
      )
      .collect();
    const candidateOutcomes = await loadOutcomes(ctx, args.candidateModelVersionId);
    const candidateSummary =
      candidateOutcomes.length > 0 ? summariseShadowOutcomes(candidateOutcomes) : null;

    let incumbentSummary = null;
    let comparison = null;
    if (args.incumbentModelVersionId !== undefined) {
      const incumbent = await loadModel(ctx, args.incumbentModelVersionId);
      if (
        incumbent.modelType !== candidate.modelType ||
        incumbent.target !== candidate.target
      ) {
        throw new Error('Incumbent must be the same modelType and target as the candidate');
      }
      const incumbentOutcomes = await loadOutcomes(ctx, args.incumbentModelVersionId);
      incumbentSummary =
        incumbentOutcomes.length > 0 ? summariseShadowOutcomes(incumbentOutcomes) : null;
      if (candidateOutcomes.length > 0 && incumbentOutcomes.length > 0) {
        comparison = compareShadowOutcomes(candidateOutcomes, incumbentOutcomes);
      }
    }

    const pendingOutcomes = candidateDocs.filter(
      (doc) => doc.status === 'pending_outcome'
    ).length;
    return {
      candidateSummary,
      incumbentSummary,
      comparison,
      pendingOutcomes,
      observedOutcomes: candidateDocs.length - pendingOutcomes,
    };
  },
});

export const listByModel = query({
  args: { candidateModelVersionId: v.id('modelVersions') },
  handler: async (ctx, { candidateModelVersionId }) => {
    await loadModel(ctx, candidateModelVersionId);
    return await ctx.db
      .query('shadowEvaluations')
      .withIndex('by_model', (q) => q.eq('candidateModelVersionId', candidateModelVersionId))
      .order('desc')
      .collect();
  },
});

export const get = query({
  args: { shadowEvaluationId: v.id('shadowEvaluations') },
  handler: async (ctx, { shadowEvaluationId }) => {
    const shadow = await ctx.db.get(shadowEvaluationId);
    if (!shadow) return null;
    await requireMembership(ctx, shadow.organisationId);
    return shadow;
  },
});
