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

async function aliceOrgWithAsset() {
  const { t, alice, bob } = setup();
  const organisationId = await alice.mutation(api.organizations.create, { name: 'Org A' });
  const assetId = await alice.mutation(api.assets.create, {
    organisationId,
    name: 'Wind Turbine A',
    assetType: 'Wind Turbine',
    criticality: 'critical',
    lifecycleStatus: 'operational',
    sourceType: 'Operational',
  });
  return { t, alice, bob, organisationId, assetId };
}

const sensorArgs = {
  channel: 'Vibration',
  unit: 'mm/s',
  location: 'Bearing housing',
};

describe('sensors', () => {
  it('creates, lists and reads a sensor within the asset tenant', async () => {
    const { t, alice, organisationId, assetId } = await aliceOrgWithAsset();
    const sensorId = await alice.mutation(api.sensors.create, { assetId, ...sensorArgs });

    const list = await alice.query(api.sensors.listByAsset, { assetId });
    expect(list).toHaveLength(1);
    expect(list[0]._id).toBe(sensorId);
    expect(list[0].organisationId).toBe(organisationId);
    expect(list[0].status).toBe('active');

    const read = await alice.query(api.sensors.get, { sensorId });
    expect(read?.unit).toBe('mm/s');

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'sensor.create')).toHaveLength(1);
  });

  it('rejects a sensor whose unit is not in the known-unit set', async () => {
    const { alice, assetId } = await aliceOrgWithAsset();
    await expect(
      alice.mutation(api.sensors.create, { assetId, channel: 'Strain', unit: 'furlongs' })
    ).rejects.toThrowError(/Unknown unit/);
  });

  it('rejects an empty channel', async () => {
    const { alice, assetId } = await aliceOrgWithAsset();
    await expect(
      alice.mutation(api.sensors.create, { assetId, channel: '  ', unit: 'mm/s' })
    ).rejects.toThrowError(/channel must be a non-empty string/);
  });

  it('rejects creating a sensor on another organisation’s asset', async () => {
    const { bob, assetId } = await aliceOrgWithAsset();
    await bob.mutation(api.organizations.create, { name: 'Org B' });
    await expect(
      bob.mutation(api.sensors.create, { assetId, ...sensorArgs })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });

  it('enforces the tenant boundary for readers', async () => {
    const { alice, bob, assetId } = await aliceOrgWithAsset();
    const sensorId = await alice.mutation(api.sensors.create, { assetId, ...sensorArgs });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.sensors.listByAsset, { assetId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(bob.query(api.sensors.get, { sensorId })).rejects.toThrowError(
      /Not a member of this organisation/
    );
  });
});
