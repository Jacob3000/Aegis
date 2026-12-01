import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import {
  requireNonEmptyString,
  requirePositiveTimestamp,
  requireFiniteNumber,
  requireNonNegative,
} from './validation';

export const create = mutation({
  args: {
    assetId: v.id('assets'),
    asOf: v.number(),
    estimatedDegradation: v.number(),
    condition: v.string(),
    uncertaintyLower: v.optional(v.number()),
    uncertaintyUpper: v.optional(v.number()),
    confidenceLevel: v.optional(v.string()),
    evidenceAgreement: v.optional(v.string()),
    independentSourceCount: v.optional(v.number()),
    informationGaps: v.optional(v.array(v.string())),
    channelProvenance: v.optional(v.any()),
    contributingEvidenceReferences: v.array(v.string()),
    estimatorVersion: v.string(),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    requirePositiveTimestamp(args.asOf, 'asOf');
    requireFiniteNumber(args.estimatedDegradation, 'estimatedDegradation');
    requireNonNegative(args.estimatedDegradation, 'estimatedDegradation');
    requireNonEmptyString(args.condition, 'condition', 100);
    requireNonEmptyString(args.estimatorVersion, 'estimatorVersion', 100);
    if (args.contributingEvidenceReferences.length === 0) {
      throw new Error('contributingEvidenceReferences must not be empty (invariant §3.4: derived estimates identify evidence inputs)');
    }
    if (args.uncertaintyLower !== undefined) requireNonNegative(args.uncertaintyLower, 'uncertaintyLower');
    if (args.uncertaintyUpper !== undefined) requireNonNegative(args.uncertaintyUpper, 'uncertaintyUpper');
    if (
      args.uncertaintyLower !== undefined &&
      args.uncertaintyUpper !== undefined &&
      args.uncertaintyLower > args.uncertaintyUpper
    ) {
      throw new Error('uncertaintyLower must not exceed uncertaintyUpper');
    }
    if (args.independentSourceCount !== undefined) {
      requireFiniteNumber(args.independentSourceCount, 'independentSourceCount');
      if (!Number.isInteger(args.independentSourceCount) || args.independentSourceCount < 0) {
        throw new Error('independentSourceCount must be a non-negative integer');
      }
    }
    const now = Date.now();
    const stateId = await ctx.db.insert('estimatedStates', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      asOf: args.asOf,
      estimatedDegradation: args.estimatedDegradation,
      condition: args.condition,
      uncertaintyLower: args.uncertaintyLower,
      uncertaintyUpper: args.uncertaintyUpper,
      confidenceLevel: args.confidenceLevel,
      evidenceAgreement: args.evidenceAgreement,
      independentSourceCount: args.independentSourceCount,
      informationGaps: args.informationGaps,
      channelProvenance: args.channelProvenance,
      contributingEvidenceReferences: args.contributingEvidenceReferences,
      estimatorVersion: args.estimatorVersion,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'estimatedState.create', stateId);
    return stateId;
  },
});

export const listByAsset = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    return await ctx.db
      .query('estimatedStates')
      .withIndex('by_asset_asOf', (q) => q.eq('assetId', assetId))
      .order('desc')
      .collect();
  },
});

export const get = query({
  args: { stateId: v.id('estimatedStates') },
  handler: async (ctx, { stateId }) => {
    const state = await ctx.db.get(stateId);
    if (!state) return null;
    await requireMembership(ctx, state.organisationId);
    return state;
  },
});
