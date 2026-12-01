import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString, requirePositiveTimestamp } from './validation';

/**
 * Decisions are write-once snapshots (invariant §3.6: decision records
 * preserve the context available at decision time). There is deliberately
 * no update/replace/delete export on this module.
 */
export const create = mutation({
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
    contextSnapshot: v.any(),
    decidedAt: v.number(),
    decisionEngineVersion: v.string(),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    requireNonEmptyString(args.rationale, 'rationale', 5000);
    requirePositiveTimestamp(args.decidedAt, 'decidedAt');
    requireNonEmptyString(args.decisionEngineVersion, 'decisionEngineVersion', 100);
    if (args.contextSnapshot === undefined || args.contextSnapshot === null) {
      throw new Error('contextSnapshot is required to preserve decision-time context (invariant §3.6)');
    }
    if (args.missionId) {
      const mission = await ctx.db.get(args.missionId);
      if (!mission) throw new Error('Mission not found');
      if (mission.organisationId !== asset.organisationId) {
        throw new Error('Mission belongs to a different organisation');
      }
    }
    const now = Date.now();
    const decisionId = await ctx.db.insert('decisions', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      missionId: args.missionId,
      disposition: args.disposition,
      selectedAlternativeId: args.selectedAlternativeId,
      rationale: args.rationale,
      contextSnapshot: args.contextSnapshot,
      actorId: userId,
      decidedAt: args.decidedAt,
      decisionEngineVersion: args.decisionEngineVersion,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'decision.create', decisionId);
    return decisionId;
  },
});

export const listByAsset = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    return await ctx.db
      .query('decisions')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .collect();
  },
});

export const get = query({
  args: { decisionId: v.id('decisions') },
  handler: async (ctx, { decisionId }) => {
    const decision = await ctx.db.get(decisionId);
    if (!decision) return null;
    await requireMembership(ctx, decision.organisationId);
    return decision;
  },
});
