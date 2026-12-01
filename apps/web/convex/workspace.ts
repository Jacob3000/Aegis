import { query } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { Doc, Id } from './_generated/dataModel';

export interface AttentionItem {
  id: string;
  severity: 'high' | 'medium';
  message: string;
  href?: string;
}

export const summary = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    const { role } = await requireMembership(ctx, organisationId);

    const missions = await ctx.db
      .query('missions')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();
    const assets = await ctx.db
      .query('assets')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();
    const sensors = await ctx.db
      .query('sensors')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();
    const estimates = await ctx.db
      .query('estimatedStates')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();

    const sensorAssetIds = new Set(sensors.map((s) => s.assetId));
    const estimatedAssetIds = new Set(estimates.map((e) => e.assetId));
    const assetsPerMission = new Map<string, number>();
    for (const asset of assets) {
      if (asset.missionId) {
        assetsPerMission.set(asset.missionId, (assetsPerMission.get(asset.missionId) ?? 0) + 1);
      }
    }

    const attention: AttentionItem[] = [];
    for (const mission of missions) {
      if (mission.status === 'active' && !assetsPerMission.has(mission._id)) {
        attention.push({
          id: mission._id,
          severity: 'medium',
          message: `Active mission "${mission.name}" has no associated assets`,
          href: `/missions/${mission._id}`,
        });
      }
    }
    for (const asset of assets) {
      if (!sensorAssetIds.has(asset._id)) {
        attention.push({
          id: asset._id,
          severity: 'high',
          message: `Asset "${asset.name}" has no sensors`,
        });
      }
      if (!estimatedAssetIds.has(asset._id)) {
        attention.push({
          id: asset._id,
          severity: 'medium',
          message: `Asset "${asset.name}" has no current estimate`,
        });
      }
    }

    const recentMissions = [...missions]
      .sort((a, b) => b._creationTime - a._creationTime)
      .slice(0, 5)
      .map((m) => ({
        id: m._id as Id<'missions'>,
        name: m.name,
        priority: m.priority,
        status: m.status,
        decisionWindowDays: m.decisionWindowDays ?? null,
      }));

    return {
      role,
      missions: {
        total: missions.length,
        active: missions.filter((m) => m.status === 'active').length,
      },
      assets: {
        total: assets.length,
        withoutSensors: assets.filter((a) => !sensorAssetIds.has(a._id)).length,
        withEstimate: assets.filter((a) => estimatedAssetIds.has(a._id)).length,
      },
      sensors: { total: sensors.length },
      estimates: { total: estimates.length },
      recentMissions,
      attention,
    };
  },
});

export const missionDetail = query({
  args: { missionId: v.id('missions') },
  handler: async (ctx, { missionId }) => {
    const mission = await ctx.db.get(missionId);
    if (!mission) return null;
    await requireMembership(ctx, mission.organisationId);

    const assets = await ctx.db
      .query('assets')
      .withIndex('by_org_mission', (q) =>
        q.eq('organisationId', mission.organisationId).eq('missionId', missionId)
      )
      .order('asc')
      .collect();
    const sensors = await ctx.db
      .query('sensors')
      .withIndex('by_org', (q) => q.eq('organisationId', mission.organisationId))
      .collect();
    const estimates = await ctx.db
      .query('estimatedStates')
      .withIndex('by_org', (q) => q.eq('organisationId', mission.organisationId))
      .collect();

    const sensorCountByAsset = new Map<string, number>();
    for (const sensor of sensors) {
      sensorCountByAsset.set(sensor.assetId, (sensorCountByAsset.get(sensor.assetId) ?? 0) + 1);
    }
    const latestEstimateByAsset = new Map<string, Doc<'estimatedStates'>>();
    for (const estimate of estimates) {
      const current = latestEstimateByAsset.get(estimate.assetId);
      if (!current || estimate.asOf > current.asOf) {
        latestEstimateByAsset.set(estimate.assetId, estimate);
      }
    }

    return {
      mission,
      assets: assets.map((asset) => ({
        asset,
        sensorCount: sensorCountByAsset.get(asset._id) ?? 0,
        latestEstimate: latestEstimateByAsset.get(asset._id)
          ? {
              asOf: latestEstimateByAsset.get(asset._id)!.asOf,
              condition: latestEstimateByAsset.get(asset._id)!.condition,
              estimatedDegradation: latestEstimateByAsset.get(asset._id)!.estimatedDegradation,
              estimatorVersion: latestEstimateByAsset.get(asset._id)!.estimatorVersion,
            }
          : null,
      })),
    };
  },
});
