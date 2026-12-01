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
  return { t, alice, bob, organisationId, assetId };
}

const REQUESTED_AT = 1_700_000_000_000;

const inspectionArgs = {
  requestedAt: REQUESTED_AT,
  method: 'Ultrasonic bearing inspection',
  status: 'completed' as const,
};

describe('inspections', () => {
  it('creates, lists and reads an inspection within the tenant', async () => {
    const { t, alice, organisationId, assetId } = await aliceContext();
    const inspectionId = await alice.mutation(api.inspections.create, {
      assetId,
      ...inspectionArgs,
      completedAt: REQUESTED_AT + 3_600_000,
      confidence: 0.85,
      uncertainty: 0.05,
      validityWindowDays: 30,
      decisionId: 'dec-legacy-001',
    });

    const list = await alice.query(api.inspections.listByAsset, { assetId });
    expect(list).toHaveLength(1);
    expect(list[0]._id).toBe(inspectionId);
    expect(list[0].organisationId).toBe(organisationId);

    const read = await alice.query(api.inspections.get, { inspectionId });
    expect(read?.confidence).toBe(0.85);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'inspection.create')).toHaveLength(1);
  });

  it('rejects confidence outside [0, 1]', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.inspections.create, {
        assetId,
        ...inspectionArgs,
        confidence: 1.5,
      })
    ).rejects.toThrowError(/confidence must be between 0 and 1/);
  });

  it('rejects completion before request', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.inspections.create, {
        assetId,
        ...inspectionArgs,
        completedAt: REQUESTED_AT - 1,
      })
    ).rejects.toThrowError(/completedAt must not be earlier than requestedAt/);
  });

  it('rejects an empty method and a non-positive validity window', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.inspections.create, { assetId, ...inspectionArgs, method: ' ' })
    ).rejects.toThrowError(/method must be a non-empty string/);
    await expect(
      alice.mutation(api.inspections.create, {
        assetId,
        ...inspectionArgs,
        validityWindowDays: 0,
      })
    ).rejects.toThrowError(/validityWindowDays must be greater than 0/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, assetId } = await aliceContext();
    const inspectionId = await alice.mutation(api.inspections.create, {
      assetId,
      ...inspectionArgs,
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.inspections.listByAsset, { assetId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.inspections.get, { inspectionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
