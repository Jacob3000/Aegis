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

export const update = mutation({
  args: {
    missionId: v.id('missions'),
    name: v.optional(v.string()),
    objective: v.optional(v.string()),
    priority: v.optional(
      v.union(v.literal('critical'), v.literal('high'), v.literal('medium'), v.literal('low'))
    ),
    status: v.optional(
      v.union(v.literal('draft'), v.literal('active'), v.literal('completed'), v.literal('archived'))
    ),
    constraints: v.optional(v.array(v.string())),
    riskAppetite: v.optional(v.string()),
    decisionWindowDays: v.optional(v.number()),
    ownerId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const mission = await ctx.db.get(args.missionId);
    if (!mission) throw new Error('Mission not found');
    const { userId } = await requireMembership(ctx, mission.organisationId);
    const patch: Record<string, unknown> = {};
    if (args.name !== undefined) {
      requireNonEmptyString(args.name, 'name', 200);
      patch.name = args.name.trim();
    }
    if (args.objective !== undefined) {
      requireNonEmptyString(args.objective, 'objective', 2000);
      patch.objective = args.objective.trim();
    }
    if (args.priority !== undefined) patch.priority = args.priority;
    if (args.status !== undefined) patch.status = args.status;
    if (args.constraints !== undefined) patch.constraints = args.constraints;
    if (args.riskAppetite !== undefined) patch.riskAppetite = args.riskAppetite;
    if (args.decisionWindowDays !== undefined) {
      requireFiniteNumber(args.decisionWindowDays, 'decisionWindowDays');
      if (args.decisionWindowDays <= 0) {
        throw new Error('decisionWindowDays must be greater than 0');
      }
      patch.decisionWindowDays = args.decisionWindowDays;
    }
    if (args.ownerId !== undefined) patch.ownerId = args.ownerId;
    patch.updatedAt = Date.now();
    patch.updatedBy = userId;
    await ctx.db.patch(args.missionId, patch);
    await recordAudit(ctx, mission.organisationId, userId, 'mission.update', args.missionId);
    return args.missionId;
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
