import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';
import { modules } from './test.setup';

function setup() {
  const t = convexTest(schema, modules);
  const alice = t.withIdentity({ subject: 'user_alice' });
  const bob = t.withIdentity({ subject: 'user_bob' });
  return { t, alice, bob };
}

async function aliceOrg() {
  const { t, alice, bob } = setup();
  const organisationId = await alice.mutation(api.organizations.create, { name: 'Org A' });
  return { t, alice, bob, organisationId };
}

describe('workspace.summary', () => {
  it('returns an empty, explicitly-flagged summary for a new workspace', async () => {
    const { alice, organisationId } = await aliceOrg();
    const summary = await alice.query(api.workspace.summary, { organisationId });
    expect(summary.role).toBe('admin');
    expect(summary.missions).toEqual({ total: 0, active: 0 });
    expect(summary.assets).toEqual({ total: 0, withoutSensors: 0, withEstimate: 0 });
    expect(summary.attention).toEqual([]);
    expect(summary.recentMissions).toEqual([]);
  });

  it('computes coverage counts and attention items from the workspace data', async () => {
    const { alice, organisationId } = await aliceOrg();
    await alice.mutation(api.missions.create, {
      organisationId,
      name: 'Mission with assets',
      objective: 'O',
      priority: 'high',
    });
    const lonelyMissionId = await alice.mutation(api.missions.create, {
      organisationId,
      name: 'Lonely mission',
      objective: 'O',
      priority: 'low',
    });
    const missionOne = await alice.query(api.missions.listByOrg, { organisationId });
    const missionWithAssets = missionOne.find((m) => m.name === 'Mission with assets')!;

    const assetId = await alice.mutation(api.assets.create, {
      organisationId,
      missionId: missionWithAssets._id,
      name: 'Turbine A',
      assetType: 'Wind Turbine',
      criticality: 'critical',
      lifecycleStatus: 'operational',
      sourceType: 'Simulation',
    });
    await alice.mutation(api.assets.create, {
      organisationId,
      name: 'Turbine B',
      assetType: 'Wind Turbine',
      criticality: 'high',
      lifecycleStatus: 'operational',
      sourceType: 'Simulation',
    });
    await alice.mutation(api.sensors.create, {
      assetId,
      channel: 'Vibration',
      unit: 'mm/s',
    });

    const summary = await alice.query(api.workspace.summary, { organisationId });
    expect(summary.missions).toEqual({ total: 2, active: 2 });
    expect(summary.assets).toEqual({ total: 2, withoutSensors: 1, withEstimate: 0 });
    expect(summary.sensors.total).toBe(1);

    const messages = summary.attention.map((a) => a.message);
    expect(messages).toContain('Active mission "Lonely mission" has no associated assets');
    expect(messages).toContain('Asset "Turbine B" has no sensors');
    expect(messages).toContain('Asset "Turbine A" has no current estimate');
    expect(messages).toContain('Asset "Turbine B" has no current estimate');
    const lonely = summary.attention.find((a) => a.id === lonelyMissionId);
    expect(lonely?.href).toBe(`/missions/${lonelyMissionId}`);
  });

  it('enforces the tenant boundary', async () => {
    const { bob, organisationId } = await aliceOrg();
    await expect(
      bob.query(api.workspace.summary, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});

describe('workspace.missionDetail', () => {
  it('returns mission with per-asset sensor counts and latest estimates', async () => {
    const { alice, organisationId } = await aliceOrg();
    const missionId = await alice.mutation(api.missions.create, {
      organisationId,
      name: 'M',
      objective: 'O',
      priority: 'high',
    });
    const assetId = await alice.mutation(api.assets.create, {
      organisationId,
      missionId,
      name: 'Turbine A',
      assetType: 'Wind Turbine',
      criticality: 'critical',
      lifecycleStatus: 'operational',
      sourceType: 'Simulation',
    });
    await alice.mutation(api.sensors.create, { assetId, channel: 'Vibration', unit: 'mm/s' });
    await alice.mutation(api.sensors.create, { assetId, channel: 'Temperature', unit: '°C' });
    await alice.mutation(api.estimatedStates.create, {
      assetId,
      asOf: 1_700_000_000_000,
      estimatedDegradation: 0.31,
      condition: 'Early degradation',
      contributingEvidenceReferences: ['ev-1'],
      estimatorVersion: 'baseline-v0.1',
    });

    const detail = await alice.query(api.workspace.missionDetail, { missionId });
    expect(detail?.mission.name).toBe('M');
    expect(detail?.assets).toHaveLength(1);
    expect(detail?.assets[0].sensorCount).toBe(2);
    expect(detail?.assets[0].latestEstimate).toMatchObject({
      condition: 'Early degradation',
      estimatedDegradation: 0.31,
      estimatorVersion: 'baseline-v0.1',
    });
  });

  it('enforces the tenant boundary and returns null for missing missions', async () => {
    const { t, alice, bob, organisationId } = await aliceOrg();
    const missionId = await alice.mutation(api.missions.create, {
      organisationId,
      name: 'M',
      objective: 'O',
      priority: 'high',
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });
    await expect(
      bob.query(api.workspace.missionDetail, { missionId })
    ).rejects.toThrowError(/Not a member of this organisation/);

    await t.run(async (ctx) => {
      await ctx.db.delete(missionId);
    });
    expect(await alice.query(api.workspace.missionDetail, { missionId })).toBeNull();
  });
});
