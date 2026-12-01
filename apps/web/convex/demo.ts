import { mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';

/**
 * One-click demo workspace (Stage 5 acceptance: demo/simulation data is
 * clearly labelled). Creates a [Demo] mission, [Demo] simulation assets and
 * their sensors. Refuses to run when the organisation already holds mission
 * or asset data, so real workspaces are never cluttered.
 */
export const seedWorkspace = mutation({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, args) => {
    const { userId } = await requireMembership(ctx, args.organisationId);

    const existingMissions = await ctx.db
      .query('missions')
      .withIndex('by_org', (q) => q.eq('organisationId', args.organisationId))
      .first();
    const existingAssets = await ctx.db
      .query('assets')
      .withIndex('by_org', (q) => q.eq('organisationId', args.organisationId))
      .first();
    if (existingMissions || existingAssets) {
      throw new Error('Workspace already has mission or asset data — demo seeding is disabled');
    }

    const now = Date.now();
    const missionId = await ctx.db.insert('missions', {
      organisationId: args.organisationId,
      name: '[Demo] Offshore Alpha availability programme',
      objective:
        'Demo mission: sustain offshore generation above the contract availability floor while deferring non-critical maintenance.',
      priority: 'high',
      status: 'active',
      constraints: [
        '[Demo] No crew transfers in sea state > 4',
        '[Demo] Maximum 48 h planned downtime per quarter',
      ],
      riskAppetite: 'Balanced — accept monitored degradation within inspection validity window',
      decisionWindowDays: 14,
      createdAt: now,
      createdBy: userId,
    });

    const turbineA = await ctx.db.insert('assets', {
      organisationId: args.organisationId,
      missionId,
      name: '[Demo] Wind Turbine A',
      assetType: 'Wind Turbine',
      manufacturer: 'Demo Manufacturer',
      model: 'DT-100',
      criticality: 'critical',
      lifecycleStatus: 'operational',
      sourceType: 'Simulation',
      operatingContext: { regime: 'Baseload offshore', availabilityTarget: 0.97 },
      createdAt: now,
      createdBy: userId,
    });
    const turbineB = await ctx.db.insert('assets', {
      organisationId: args.organisationId,
      missionId,
      name: '[Demo] Wind Turbine B',
      assetType: 'Wind Turbine',
      manufacturer: 'Demo Manufacturer',
      model: 'DT-100',
      criticality: 'high',
      lifecycleStatus: 'maintenance',
      sourceType: 'Simulation',
      operatingContext: { regime: 'Baseload offshore', availabilityTarget: 0.95 },
      createdAt: now,
      createdBy: userId,
    });

    await ctx.db.insert('sensors', {
      organisationId: args.organisationId,
      assetId: turbineA,
      channel: 'Vibration',
      unit: 'mm/s',
      location: 'Bearing housing',
      status: 'active',
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('sensors', {
      organisationId: args.organisationId,
      assetId: turbineA,
      channel: 'Temperature',
      unit: '°C',
      location: 'Generator winding',
      status: 'active',
      createdAt: now,
      createdBy: userId,
    });
    await ctx.db.insert('sensors', {
      organisationId: args.organisationId,
      assetId: turbineB,
      channel: 'Vibration',
      unit: 'mm/s',
      location: 'Bearing housing',
      status: 'active',
      createdAt: now,
      createdBy: userId,
    });

    await recordAudit(ctx, args.organisationId, userId, 'demo.seedWorkspace', missionId);
    return missionId;
  },
});
