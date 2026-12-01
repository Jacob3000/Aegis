import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString, requireFiniteNumber } from './validation';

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
