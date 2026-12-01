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

const stateArgs = {
  asOf: 1_700_000_000_000,
  estimatedDegradation: 0.32,
  condition: 'Early degradation',
  contributingEvidenceReferences: ['ev-1', 'ev-2'],
  estimatorVersion: 'baseline-v0.1',
};

describe('estimatedStates', () => {
  it('creates, lists and reads a derived state with provenance of inputs', async () => {
    const { t, alice, organisationId, assetId } = await aliceContext();
    const stateId = await alice.mutation(api.estimatedStates.create, {
      assetId,
      ...stateArgs,
      independentSourceCount: 2,
      uncertaintyLower: 0.28,
      uncertaintyUpper: 0.37,
    });

    const list = await alice.query(api.estimatedStates.listByAsset, { assetId });
    expect(list).toHaveLength(1);
    expect(list[0]._id).toBe(stateId);
    expect(list[0].organisationId).toBe(organisationId);

    const read = await alice.query(api.estimatedStates.get, { stateId });
    expect(read?.estimatorVersion).toBe('baseline-v0.1');

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'estimatedState.create')).toHaveLength(1);
  });

  it('requires at least one contributing evidence reference (invariant §3.4)', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.estimatedStates.create, {
        assetId,
        ...stateArgs,
        contributingEvidenceReferences: [],
      })
    ).rejects.toThrowError(/contributingEvidenceReferences must not be empty/);
  });

  it('rejects a negative degradation and an inverted uncertainty range', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.estimatedStates.create, { assetId, ...stateArgs, estimatedDegradation: -0.1 })
    ).rejects.toThrowError(/non-negative/);
    await expect(
      alice.mutation(api.estimatedStates.create, {
        assetId,
        ...stateArgs,
        uncertaintyLower: 0.4,
        uncertaintyUpper: 0.3,
      })
    ).rejects.toThrowError(/uncertaintyLower must not exceed uncertaintyUpper/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, assetId } = await aliceContext();
    const stateId = await alice.mutation(api.estimatedStates.create, { assetId, ...stateArgs });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.estimatedStates.listByAsset, { assetId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.estimatedStates.get, { stateId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
