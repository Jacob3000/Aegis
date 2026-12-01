import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString, requireFiniteNumber } from './validation';

export const create = mutation({
  args: {
    organisationId: v.id('organisations'),
    name: v.string(),
    objective: v.string(),
    priority: v.union(v.literal('critical'), v.literal('high'), v.literal('medium'), v.literal('low')),
    status: v.optional(
      v.union(v.literal('draft'), v.literal('active'), v.literal('completed'), v.literal('archived'))
    ),
    constraints: v.optional(v.array(v.string())),
    riskAppetite: v.optional(v.string()),
    decisionWindowDays: v.optional(v.number()),
    ownerId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireMembership(ctx, args.organisationId);
    requireNonEmptyString(args.name, 'name', 200);
    requireNonEmptyString(args.objective, 'objective', 2000);
    if (args.decisionWindowDays !== undefined) {
      requireFiniteNumber(args.decisionWindowDays, 'decisionWindowDays');
      if (args.decisionWindowDays <= 0) {
        throw new Error('decisionWindowDays must be greater than 0');
      }
    }
    const now = Date.now();
    const missionId = await ctx.db.insert('missions', {
      organisationId: args.organisationId,
      name: args.name.trim(),
      objective: args.objective.trim(),
      priority: args.priority,
      status: args.status ?? 'active',
      constraints: args.constraints,
      riskAppetite: args.riskAppetite,
      decisionWindowDays: args.decisionWindowDays,
      ownerId: args.ownerId,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, args.organisationId, userId, 'mission.create', missionId);
    return missionId;
  },
});

export const listByOrg = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    return await ctx.db
      .query('missions')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .collect();
  },
});

export const get = query({
  args: { missionId: v.id('missions') },
  handler: async (ctx, { missionId }) => {
    const mission = await ctx.db.get(missionId);
    if (!mission) return null;
    await requireMembership(ctx, mission.organisationId);
    return mission;
  },
});
