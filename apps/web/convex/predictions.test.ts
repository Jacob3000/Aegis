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
  const stateId = await alice.mutation(api.estimatedStates.create, {
    assetId,
    asOf: 1_700_000_000_000,
    estimatedDegradation: 0.3,
    condition: 'Early degradation',
    contributingEvidenceReferences: ['ev-1'],
    estimatorVersion: 'baseline-v0.1',
  });
  return { t, alice, bob, organisationId, assetId, stateId };
}

const predictionArgs = {
  modelVersion: 'predictor-v0.1',
  horizons: [
    { horizonDays: 7, centralEstimate: 0.35, predictedCondition: 'Early degradation' },
    { horizonDays: 14, centralEstimate: 0.42, lowerBound: 0.36, upperBound: 0.48, predictedCondition: 'Moderate degradation' },
  ],
};

describe('predictions', () => {
  it('creates, lists and reads a prediction identifying model version and horizons (invariant §3.5)', async () => {
    const { t, alice, organisationId, assetId, stateId } = await aliceContext();
    const predictionId = await alice.mutation(api.predictions.create, {
      assetId,
      inputStateId: stateId,
      ...predictionArgs,
    });

    const list = await alice.query(api.predictions.listByAsset, { assetId });
    expect(list).toHaveLength(1);
    expect(list[0].organisationId).toBe(organisationId);
    expect(list[0].horizons.map((h) => h.horizonDays)).toEqual([7, 14]);

    const read = await alice.query(api.predictions.get, { predictionId });
    expect(read?.modelVersion).toBe('predictor-v0.1');
    expect(read?.inputStateId).toBe(stateId);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'prediction.create')).toHaveLength(1);
  });

  it('accepts an Unknown central estimate without coercion', async () => {
    const { alice, assetId } = await aliceContext();
    const predictionId = await alice.mutation(api.predictions.create, {
      assetId,
      ...predictionArgs,
      horizons: [{ horizonDays: 30, centralEstimate: 'Unknown', predictedCondition: 'Unknown' }],
    });
    const read = await alice.query(api.predictions.get, { predictionId });
    expect(read?.horizons[0].centralEstimate).toBe('Unknown');
  });

  it('rejects empty horizons, non-positive horizonDays and inverted bounds', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.predictions.create, { assetId, ...predictionArgs, horizons: [] })
    ).rejects.toThrowError(/horizons must not be empty/);
    await expect(
      alice.mutation(api.predictions.create, {
        assetId,
        ...predictionArgs,
        horizons: [{ horizonDays: 0, centralEstimate: 0.3, predictedCondition: 'x' }],
      })
    ).rejects.toThrowError(/positive integer/);
    await expect(
      alice.mutation(api.predictions.create, {
        assetId,
        ...predictionArgs,
        horizons: [{ horizonDays: 7, centralEstimate: 0.3, lowerBound: 0.5, upperBound: 0.4, predictedCondition: 'x' }],
      })
    ).rejects.toThrowError(/lowerBound must not exceed upperBound/);
  });

  it('rejects an input state from a different asset', async () => {
    const { alice, organisationId, assetId } = await aliceContext();
    const otherAssetId = await alice.mutation(api.assets.create, {
      organisationId,
      name: 'Wind Turbine B',
      assetType: 'Wind Turbine',
      criticality: 'high',
      lifecycleStatus: 'operational',
      sourceType: 'Operational',
    });
    const otherStateId = await alice.mutation(api.estimatedStates.create, {
      assetId: otherAssetId,
      asOf: 1_700_000_000_000,
      estimatedDegradation: 0.1,
      condition: 'Healthy',
      contributingEvidenceReferences: ['ev-9'],
      estimatorVersion: 'baseline-v0.1',
    });
    await expect(
      alice.mutation(api.predictions.create, {
        assetId,
        inputStateId: otherStateId,
        ...predictionArgs,
      })
    ).rejects.toThrowError(/Input state belongs to a different asset/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, assetId, stateId } = await aliceContext();
    const predictionId = await alice.mutation(api.predictions.create, {
      assetId,
      inputStateId: stateId,
      ...predictionArgs,
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.predictions.listByAsset, { assetId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.predictions.get, { predictionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
