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

const assetArgs = {
  name: 'Wind Turbine A',
  assetType: 'Wind Turbine',
  criticality: 'critical' as const,
  lifecycleStatus: 'operational' as const,
  sourceType: 'Operational' as const,
};

describe('assets', () => {
  it('creates, lists and reads an asset within the tenant', async () => {
    const { t, alice, organisationId } = await aliceOrg();
    const assetId = await alice.mutation(api.assets.create, {
      organisationId,
      ...assetArgs,
    });

    const list = await alice.query(api.assets.listByOrg, { organisationId });
    expect(list).toHaveLength(1);
    expect(list[0]._id).toBe(assetId);
    expect(list[0].createdBy).toBe('user_alice');

    const read = await alice.query(api.assets.get, { assetId });
    expect(read?.assetType).toBe('Wind Turbine');

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'asset.create')).toHaveLength(1);
  });

  it('links an asset to a mission in the same organisation', async () => {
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
      ...assetArgs,
    });
    const asset = await alice.query(api.assets.get, { assetId });
    expect(asset?.missionId).toBe(missionId);
  });

  it('rejects a mission belonging to a different organisation', async () => {
    const { alice, bob, organisationId } = await aliceOrg();
    const missionId = await alice.mutation(api.missions.create, {
      organisationId,
      name: 'M',
      objective: 'O',
      priority: 'high',
    });
    const bobOrg = await bob.mutation(api.organizations.create, { name: 'Org B' });
    await expect(
      bob.mutation(api.assets.create, { organisationId: bobOrg, missionId, ...assetArgs })
    ).rejects.toThrowError(/Mission belongs to a different organisation/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, organisationId } = await aliceOrg();
    const assetId = await alice.mutation(api.assets.create, {
      organisationId,
      ...assetArgs,
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.assets.listByOrg, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(bob.query(api.assets.get, { assetId })).rejects.toThrowError(
      /Not a member of this organisation/
    );
  });

  it('lists only the assets associated with a mission (AEG-REQ-002)', async () => {
    const { alice, bob, organisationId } = await aliceOrg();
    const missionOne = await alice.mutation(api.missions.create, {
      organisationId,
      name: 'Mission One',
      objective: 'First',
      priority: 'high',
    });
    const missionTwo = await alice.mutation(api.missions.create, {
      organisationId,
      name: 'Mission Two',
      objective: 'Second',
      priority: 'low',
    });
    const assetOne = await alice.mutation(api.assets.create, {
      organisationId,
      missionId: missionOne,
      ...assetArgs,
    });
    await alice.mutation(api.assets.create, {
      organisationId,
      missionId: missionTwo,
      name: 'Wind Turbine B',
      assetType: 'Wind Turbine',
      criticality: 'medium',
      lifecycleStatus: 'planned',
      sourceType: 'Operational',
    });

    const forMissionOne = await alice.query(api.assets.listByMission, { missionId: missionOne });
    expect(forMissionOne.map((a) => a._id)).toEqual([assetOne]);

    await bob.mutation(api.organizations.create, { name: 'Org B' });
    await expect(
      bob.query(api.assets.listByMission, { missionId: missionOne })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
