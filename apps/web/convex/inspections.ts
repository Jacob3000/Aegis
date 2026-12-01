import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import {
  requireNonEmptyString,
  requirePositiveTimestamp,
  requireConfidence01,
  requireNonNegative,
} from './validation';

export const create = mutation({
  args: {
    assetId: v.id('assets'),
    decisionId: v.optional(v.string()),
    interventionId: v.optional(v.string()),
    requestedAt: v.number(),
    completedAt: v.optional(v.number()),
    method: v.string(),
    inspector: v.optional(v.string()),
    qualityMode: v.optional(v.string()),
    confidence: v.optional(v.number()),
    uncertainty: v.optional(v.number()),
    validityWindowDays: v.optional(v.number()),
    status: v.union(
      v.literal('requested'),
      v.literal('in_progress'),
      v.literal('completed'),
      v.literal('cancelled')
    ),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    requireNonEmptyString(args.method, 'method', 200);
    requirePositiveTimestamp(args.requestedAt, 'requestedAt');
    if (args.completedAt !== undefined) {
      requirePositiveTimestamp(args.completedAt, 'completedAt');
      if (args.completedAt < args.requestedAt) {
        throw new Error('completedAt must not be earlier than requestedAt');
      }
    }
    if (args.decisionId !== undefined) requireNonEmptyString(args.decisionId, 'decisionId', 100);
    if (args.interventionId !== undefined) {
      requireNonEmptyString(args.interventionId, 'interventionId', 100);
    }
    if (args.confidence !== undefined) requireConfidence01(args.confidence);
    if (args.uncertainty !== undefined) requireNonNegative(args.uncertainty, 'uncertainty');
    if (args.validityWindowDays !== undefined) {
      requireNonNegative(args.validityWindowDays, 'validityWindowDays');
      if (args.validityWindowDays <= 0) {
        throw new Error('validityWindowDays must be greater than 0');
      }
    }
    const now = Date.now();
    const inspectionId = await ctx.db.insert('inspections', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      decisionId: args.decisionId,
      interventionId: args.interventionId,
      requestedAt: args.requestedAt,
      completedAt: args.completedAt,
      method: args.method.trim(),
      inspector: args.inspector,
      qualityMode: args.qualityMode,
      confidence: args.confidence,
      uncertainty: args.uncertainty,
      validityWindowDays: args.validityWindowDays,
      status: args.status,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'inspection.create', inspectionId);
    return inspectionId;
  },
});

export const listByAsset = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    return await ctx.db
      .query('inspections')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .collect();
  },
});

export const get = query({
  args: { inspectionId: v.id('inspections') },
  handler: async (ctx, { inspectionId }) => {
    const inspection = await ctx.db.get(inspectionId);
    if (!inspection) return null;
    await requireMembership(ctx, inspection.organisationId);
    return inspection;
  },
});
