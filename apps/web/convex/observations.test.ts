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

async function aliceContext() {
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
  const sensorId = await alice.mutation(api.sensors.create, {
    assetId,
    channel: 'Vibration',
    unit: 'mm/s',
  });
  return { t, alice, bob, organisationId, assetId, sensorId };
}

const OBSERVED_AT = 1_700_000_000_000;

const observationArgs = {
  observedAt: OBSERVED_AT,
  recordedAt: OBSERVED_AT + 1000,
  value: 0.48,
  unit: 'mm/s',
  quality: 'high' as const,
  provenance: {
    sourceType: 'OnlineSensor' as const,
    source: 'SCADA vibration channel',
    independenceGroup: 'inspection-2026-001',
  },
};

describe('observations', () => {
  it('creates, lists (newest first) and reads an observation with provenance', async () => {
    const { t, alice, organisationId, assetId, sensorId } = await aliceContext();
    const first = await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      ...observationArgs,
    });
    const second = await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      ...observationArgs,
      observedAt: OBSERVED_AT + 60_000,
      recordedAt: OBSERVED_AT + 61_000,
      value: 0.51,
    });

    const list = await alice.query(api.observations.listByAsset, { assetId });
    expect(list.map((o) => o._id)).toEqual([second, first]);

    const limited = await alice.query(api.observations.listByAsset, { assetId, limit: 1 });
    expect(limited).toHaveLength(1);

    const read = await alice.query(api.observations.get, { observationId: first });
    expect(read?.provenance.source).toBe('SCADA vibration channel');
    expect(read?.organisationId).toBe(organisationId);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'observation.create')).toHaveLength(2);
  });

  it('rejects an unknown unit', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.observations.create, {
        assetId,
        ...observationArgs,
        unit: 'furlongs',
      })
    ).rejects.toThrowError(/Unknown unit/);
  });

  it('rejects a unit that disagrees with the referenced sensor', async () => {
    const { alice, assetId, sensorId } = await aliceContext();
    await expect(
      alice.mutation(api.observations.create, {
        assetId,
        sensorId,
        ...observationArgs,
        unit: 'kW',
      })
    ).rejects.toThrowError(/does not match sensor unit/);
  });

  it('permits null values only for unavailable quality (invariant §3.11)', async () => {
    const { alice, assetId, sensorId } = await aliceContext();
    await expect(
      alice.mutation(api.observations.create, {
        assetId,
        sensorId,
        ...observationArgs,
        value: null,
      })
    ).rejects.toThrowError(/only permitted when quality/);

    const ok = await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      ...observationArgs,
      value: null,
      quality: 'unavailable',
    });
    expect(ok).toBeTruthy();
  });

  it('rejects recording before observation', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.observations.create, {
        assetId,
        ...observationArgs,
        observedAt: OBSERVED_AT,
        recordedAt: OBSERVED_AT - 1,
      })
    ).rejects.toThrowError(/recordedAt must not be earlier than observedAt/);
  });

  it('rejects missing provenance', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.observations.create, {
        assetId,
        ...observationArgs,
        provenance: { sourceType: 'ManualRecord', source: '  ' },
      })
    ).rejects.toThrowError(/provenance.source must be a non-empty string/);
  });

  it('rejects a sensor from a different asset', async () => {
    const { alice, organisationId, sensorId } = await aliceContext();
    const otherAssetId = await alice.mutation(api.assets.create, {
      organisationId,
      name: 'Wind Turbine B',
      assetType: 'Wind Turbine',
      criticality: 'high',
      lifecycleStatus: 'operational',
      sourceType: 'Operational',
    });
    await expect(
      alice.mutation(api.observations.create, {
        assetId: otherAssetId,
        sensorId,
        ...observationArgs,
        unit: 'mm/s',
      })
    ).rejects.toThrowError(/Sensor belongs to a different asset/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, assetId, sensorId } = await aliceContext();
    const observationId = await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      ...observationArgs,
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.observations.listByAsset, { assetId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.observations.get, { observationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.observations.create, { assetId, ...observationArgs })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
