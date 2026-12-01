import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireDecisionAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import {
  requireNonEmptyString,
  requirePositiveTimestamp,
  requireNonNegative,
} from './validation';

export const create = mutation({
  args: {
    assetId: v.id('assets'),
    decisionId: v.id('decisions'),
    interventionId: v.optional(v.id('interventions')),
    observationWindowStart: v.number(),
    observationWindowEnd: v.number(),
    observedCondition: v.string(),
    failureEvents: v.optional(v.array(v.string())),
    maintenanceEvents: v.optional(v.array(v.string())),
    cost: v.optional(v.number()),
    downtimeDays: v.optional(v.number()),
    evaluationMethod: v.string(),
    outcomeQuality: v.union(v.literal('high'), v.literal('medium'), v.literal('low')),
    consequenceMode: v.optional(v.union(v.literal('simulated'), v.literal('actual'))),
    recordedAt: v.number(),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    const { decision } = await requireDecisionAccess(ctx, args.decisionId);
    if (decision.assetId !== args.assetId) {
      throw new Error('Decision belongs to a different asset');
    }
    requireNonEmptyString(args.observedCondition, 'observedCondition', 200);
    requireNonEmptyString(args.evaluationMethod, 'evaluationMethod', 200);
    requirePositiveTimestamp(args.observationWindowStart, 'observationWindowStart');
    requirePositiveTimestamp(args.observationWindowEnd, 'observationWindowEnd');
    if (args.observationWindowEnd < args.observationWindowStart) {
      throw new Error('observationWindowEnd must not be earlier than observationWindowStart');
    }
    requirePositiveTimestamp(args.recordedAt, 'recordedAt');
    if (args.cost !== undefined) requireNonNegative(args.cost, 'cost');
    if (args.downtimeDays !== undefined) requireNonNegative(args.downtimeDays, 'downtimeDays');
    if (args.interventionId) {
      const intervention = await ctx.db.get(args.interventionId);
      if (!intervention) throw new Error('Intervention not found');
      if (intervention.decisionId !== args.decisionId) {
        throw new Error('Intervention does not belong to the referenced decision');
      }
      if (intervention.organisationId !== asset.organisationId) {
        throw new Error('Intervention belongs to a different organisation');
      }
    }
    const now = Date.now();
    const outcomeId = await ctx.db.insert('outcomes', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      decisionId: args.decisionId,
      interventionId: args.interventionId,
      observationWindowStart: args.observationWindowStart,
      observationWindowEnd: args.observationWindowEnd,
      observedCondition: args.observedCondition,
      failureEvents: args.failureEvents,
      maintenanceEvents: args.maintenanceEvents,
      cost: args.cost,
      downtimeDays: args.downtimeDays,
      evaluationMethod: args.evaluationMethod,
      outcomeQuality: args.outcomeQuality,
      consequenceMode: args.consequenceMode,
      recordedAt: args.recordedAt,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'outcome.create', outcomeId);
    return outcomeId;
  },
});

export const listByAsset = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    return await ctx.db
      .query('outcomes')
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
      .query('outcomes')
      .withIndex('by_decision', (q) => q.eq('decisionId', decisionId))
      .order('asc')
      .collect();
  },
});

export const get = query({
  args: { outcomeId: v.id('outcomes') },
  handler: async (ctx, { outcomeId }) => {
    const outcome = await ctx.db.get(outcomeId);
    if (!outcome) return null;
    await requireMembership(ctx, outcome.organisationId);
    return outcome;
  },
});
