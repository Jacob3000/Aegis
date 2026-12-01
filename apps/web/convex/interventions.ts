import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireDecisionAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonNegative, requirePositiveTimestamp } from './validation';

export const create = mutation({
  args: {
    assetId: v.id('assets'),
    decisionId: v.id('decisions'),
    type: v.union(v.literal('Monitor'), v.literal('Inspect'), v.literal('InformationGathering'), v.literal('Maintenance')),
    status: v.union(
      v.literal('requested'),
      v.literal('scheduled'),
      v.literal('in_progress'),
      v.literal('completed'),
      v.literal('cancelled')
    ),
    scheduledAt: v.optional(v.number()),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    physicalEffects: v.optional(v.string()),
    informationEffects: v.optional(v.string()),
    cost: v.optional(v.number()),
    downtimeDays: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    const { decision } = await requireDecisionAccess(ctx, args.decisionId);
    if (decision.assetId !== args.assetId) {
      throw new Error('Decision belongs to a different asset');
    }
    if (args.scheduledAt !== undefined) requirePositiveTimestamp(args.scheduledAt, 'scheduledAt');
    if (args.startedAt !== undefined) requirePositiveTimestamp(args.startedAt, 'startedAt');
    if (args.completedAt !== undefined) requirePositiveTimestamp(args.completedAt, 'completedAt');
    if (args.scheduledAt !== undefined && args.startedAt !== undefined && args.startedAt < args.scheduledAt) {
      throw new Error('startedAt must not be earlier than scheduledAt');
    }
    if (args.startedAt !== undefined && args.completedAt !== undefined && args.completedAt < args.startedAt) {
      throw new Error('completedAt must not be earlier than startedAt');
    }
    if (args.cost !== undefined) requireNonNegative(args.cost, 'cost');
    if (args.downtimeDays !== undefined) requireNonNegative(args.downtimeDays, 'downtimeDays');
    const now = Date.now();
    const interventionId = await ctx.db.insert('interventions', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      decisionId: args.decisionId,
      type: args.type,
      status: args.status,
      scheduledAt: args.scheduledAt,
      startedAt: args.startedAt,
      completedAt: args.completedAt,
      physicalEffects: args.physicalEffects,
      informationEffects: args.informationEffects,
      cost: args.cost,
      downtimeDays: args.downtimeDays,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'intervention.create', interventionId);
    return interventionId;
  },
});

export const listByAsset = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    return await ctx.db
      .query('interventions')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .collect();
  },
});

export const listByDecision = query({
  args: { decisionId: v.id('decisions') },
  handler: async (ctx, { decisionId }) => {
    await requireDecisionAccess(ctx, decisionId);
    return await ctx.db
      .query('interventions')
      .withIndex('by_decision', (q) => q.eq('decisionId', decisionId))
      .order('asc')
      .collect();
  },
});

export const get = query({
  args: { interventionId: v.id('interventions') },
  handler: async (ctx, { interventionId }) => {
    const intervention = await ctx.db.get(interventionId);
    if (!intervention) return null;
    await requireMembership(ctx, intervention.organisationId);
    return intervention;
  },
});
