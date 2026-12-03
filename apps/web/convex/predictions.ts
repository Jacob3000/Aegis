import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString, requireFiniteNumber } from './validation';
import { validateModelPrediction } from '../../../packages/core/src/learning/modelAdapter';

const predictedValidator = v.union(
  v.object({ kind: v.literal('point'), value: v.number() }),
  v.object({ kind: v.literal('distribution'), mean: v.number(), stdDev: v.number() })
);

const intervalValidator = v.object({
  lower: v.number(),
  upper: v.number(),
  level: v.number(),
});

export const create = mutation({
  args: {
    assetId: v.id('assets'),
    inputStateId: v.optional(v.id('estimatedStates')),
    modelVersion: v.string(),
    horizons: v.array(
      v.object({
        horizonDays: v.number(),
        centralEstimate: v.union(v.number(), v.literal('Unknown')),
        lowerBound: v.optional(v.number()),
        upperBound: v.optional(v.number()),
        predictedCondition: v.string(),
      })
    ),
    uncertaintyDrivers: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    requireNonEmptyString(args.modelVersion, 'modelVersion', 100);
    if (args.horizons.length === 0) {
      throw new Error('horizons must not be empty (invariant §3.5: predictions identify horizon)');
    }
    for (const h of args.horizons) {
      requireFiniteNumber(h.horizonDays, 'horizonDays');
      if (!Number.isInteger(h.horizonDays) || h.horizonDays <= 0) {
        throw new Error('horizonDays must be a positive integer');
      }
      if (typeof h.centralEstimate === 'number') {
        requireFiniteNumber(h.centralEstimate, 'centralEstimate');
      }
      requireNonEmptyString(h.predictedCondition, 'predictedCondition', 100);
      if (h.lowerBound !== undefined && h.upperBound !== undefined && h.lowerBound > h.upperBound) {
        throw new Error('lowerBound must not exceed upperBound');
      }
    }
    if (args.inputStateId) {
      const inputState = await ctx.db.get(args.inputStateId);
      if (!inputState) throw new Error('Input state not found');
      if (inputState.assetId !== args.assetId) throw new Error('Input state belongs to a different asset');
      if (inputState.organisationId !== asset.organisationId) {
        throw new Error('Input state belongs to a different organisation');
      }
    }
    const now = Date.now();
    const predictionId = await ctx.db.insert('predictions', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      createdAt: now,
      inputStateId: args.inputStateId,
      modelVersion: args.modelVersion,
      horizons: args.horizons,
      uncertaintyDrivers: args.uncertaintyDrivers,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'prediction.create', predictionId);
    return predictionId;
  },
});

/**
 * AEG-REQ-062 / AI_ML_LEARNING_SPEC §6: governed inference. Only an approved,
 * evaluated, deployed model can produce an operational prediction; the record
 * carries model version, provenance and uncertainty. This does not promote or
 * retrain anything, and shadow evaluations remain a separate table.
 */
export const recordInference = mutation({
  args: {
    assetId: v.id('assets'),
    modelVersionId: v.id('modelVersions'),
    horizonDays: v.number(),
    predicted: predictedValidator,
    interval: v.optional(intervalValidator),
    inputStateId: v.optional(v.id('estimatedStates')),
    predictedCondition: v.optional(v.string()),
    uncertaintyDrivers: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    const model = await ctx.db.get(args.modelVersionId);
    if (!model) throw new Error('Model version not found');
    if (model.organisationId !== asset.organisationId) {
      throw new Error('Model version belongs to a different organisation');
    }
    if (model.deploymentStatus !== 'deployed') {
      throw new Error(
        `Cannot run inference: model is "${model.deploymentStatus}" — only a deployed model produces governed predictions (AEG-REQ-062)`
      );
    }
    if (model.approvalStatus !== 'approved' || model.evaluationStatus !== 'passed') {
      throw new Error(
        'Cannot run inference: model must be evaluated, passed and explicitly approved (AEG-ACC-036/039)'
      );
    }
    if (!Number.isInteger(args.horizonDays) || args.horizonDays <= 0) {
      throw new Error('horizonDays must be a positive integer');
    }
    if (args.inputStateId) {
      const inputState = await ctx.db.get(args.inputStateId);
      if (!inputState) throw new Error('Input state not found');
      if (inputState.assetId !== args.assetId) {
        throw new Error('Input state belongs to a different asset');
      }
      if (inputState.organisationId !== asset.organisationId) {
        throw new Error('Input state belongs to a different organisation');
      }
    }

    const dataset = await ctx.db.get(model.trainingDatasetVersionId);
    const now = Date.now();
    const prediction = validateModelPrediction({
      assetId: String(args.assetId),
      target: model.target,
      horizon: { value: args.horizonDays, unit: 'days' },
      predicted: args.predicted,
      ...(args.interval ? { interval: args.interval } : {}),
      provenance: {
        modelId: String(model._id),
        modelVersion: String(model._id),
        modelType: model.modelType,
        target: model.target,
        featureSchemaVersion: model.featureSchemaVersion,
        source: 'registry',
        ...(dataset?.manifest?.checksum
          ? { trainingDatasetChecksum: dataset.manifest.checksum }
          : {}),
      },
      limitations: [],
      inferredAt: now,
    });
    const central =
      prediction.predicted.kind === 'point'
        ? prediction.predicted.value
        : prediction.predicted.mean;
    const predictedCondition = args.predictedCondition?.trim() || model.target;
    requireNonEmptyString(predictedCondition, 'predictedCondition', 100);

    const predictionId = await ctx.db.insert('predictions', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      createdAt: now,
      inputStateId: args.inputStateId,
      modelVersion: prediction.provenance.modelVersion,
      horizons: [
        {
          horizonDays: args.horizonDays,
          centralEstimate: central,
          ...(prediction.interval
            ? { lowerBound: prediction.interval.lower, upperBound: prediction.interval.upper }
            : {}),
          predictedCondition,
        },
      ],
      uncertaintyDrivers: args.uncertaintyDrivers,
      modelVersionId: args.modelVersionId,
      target: prediction.target,
      provenance: prediction.provenance,
      uncertainty: {
        kind: prediction.predicted.kind,
        ...(prediction.predicted.kind === 'distribution'
          ? { stdDev: prediction.predicted.stdDev }
          : {}),
        ...(prediction.interval ? { interval: prediction.interval } : {}),
      },
      createdBy: userId,
    });
    await recordAudit(
      ctx,
      asset.organisationId,
      userId,
      'prediction.recordInference',
      predictionId
    );
    return predictionId;
  },
});

export const listByAsset = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    return await ctx.db
      .query('predictions')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .collect();
  },
});

export const get = query({
  args: { predictionId: v.id('predictions') },
  handler: async (ctx, { predictionId }) => {
    const prediction = await ctx.db.get(predictionId);
    if (!prediction) return null;
    await requireMembership(ctx, prediction.organisationId);
    return prediction;
  },
});
