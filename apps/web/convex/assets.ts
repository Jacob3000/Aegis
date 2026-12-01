import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership, requireAssetAccess } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString } from './validation';

export const create = mutation({
  args: {
    organisationId: v.id('organisations'),
    missionId: v.optional(v.id('missions')),
    name: v.string(),
    assetType: v.string(),
    manufacturer: v.optional(v.string()),
    model: v.optional(v.string()),
    configuration: v.optional(v.any()),
    installationDate: v.optional(v.number()),
    operatingContext: v.optional(v.any()),
    criticality: v.union(v.literal('critical'), v.literal('high'), v.literal('medium'), v.literal('low')),
    lifecycleStatus: v.union(
      v.literal('planned'),
      v.literal('operational'),
      v.literal('maintenance'),
      v.literal('decommissioned')
    ),
    sourceType: v.union(v.literal('Operational'), v.literal('Simulation'), v.literal('Research')),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireMembership(ctx, args.organisationId);
    requireNonEmptyString(args.name, 'name', 200);
    requireNonEmptyString(args.assetType, 'assetType', 100);
    if (args.missionId) {
      const mission = await ctx.db.get(args.missionId);
      if (!mission) throw new Error('Mission not found');
      if (mission.organisationId !== args.organisationId) {
        throw new Error('Mission belongs to a different organisation');
      }
    }
    const now = Date.now();
    const assetId = await ctx.db.insert('assets', {
      organisationId: args.organisationId,
      missionId: args.missionId,
      name: args.name.trim(),
      assetType: args.assetType.trim(),
      manufacturer: args.manufacturer,
      model: args.model,
      configuration: args.configuration,
      installationDate: args.installationDate,
      operatingContext: args.operatingContext,
      criticality: args.criticality,
      lifecycleStatus: args.lifecycleStatus,
      sourceType: args.sourceType,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, args.organisationId, userId, 'asset.create', assetId);
    return assetId;
  },
});

export const listByOrg = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    return await ctx.db
      .query('assets')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .collect();
  },
});

export const listByMission = query({
  args: { missionId: v.id('missions') },
  handler: async (ctx, { missionId }) => {
    const mission = await ctx.db.get(missionId);
    if (!mission) throw new Error('Mission not found');
    await requireMembership(ctx, mission.organisationId);
    return await ctx.db
      .query('assets')
      .withIndex('by_org_mission', (q) =>
        q.eq('organisationId', mission.organisationId).eq('missionId', missionId)
      )
      .order('asc')
      .collect();
  },
});

export const get = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    const { asset } = await requireAssetAccess(ctx, assetId);
    return asset;
  },
});
