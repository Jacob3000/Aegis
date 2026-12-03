import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';
import { modules } from './test.setup';
import type { Id } from './_generated/dataModel';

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

async function deployedModel(
  alice: ReturnType<typeof setup>['alice'],
  organisationId: Id<'organisations'>
) {
  const datasetVersionId = await alice.mutation(api.datasetVersions.create, {
    organisationId,
    name: 'Bearing degradation labelled set',
    sourceRecords: ['obs-1', 'obs-2'],
    schemaVersion: 'dataset-schema-v1',
    labelDefinition: 'Degradation at horizon',
    dataRole: 'training',
  });
  const modelVersionId = await alice.mutation(api.modelVersions.create, {
    organisationId,
    modelType: 'ridge_regressor',
    target: 'degradation_at_horizon',
    trainingDatasetVersionId: datasetVersionId,
    featureSchemaVersion: 'features-v1',
    trainingConfig: { l2: 0.01 },
    metrics: { mae: 0.03 },
    calibrationReport: { brierScore: 0.1 },
  });
  await alice.mutation(api.modelVersions.evaluate, {
    modelVersionId,
    gates: [{ name: 'mae', comparator: 'lte', threshold: 0.05, actual: 0.03 }],
  });
  await alice.mutation(api.modelVersions.approve, {
    modelVersionId,
    decision: 'approved',
  });
  await alice.mutation(api.modelVersions.deploy, { modelVersionId });
  return { datasetVersionId, modelVersionId };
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

  it('records governed inference with model provenance and uncertainty (Stage 7)', async () => {
    const { t, alice, organisationId, assetId } = await aliceContext();
    const { datasetVersionId, modelVersionId } = await deployedModel(alice, organisationId);

    const predictionId = await alice.mutation(api.predictions.recordInference, {
      assetId,
      modelVersionId,
      horizonDays: 14,
      predicted: { kind: 'distribution', mean: 0.5, stdDev: 0.05 },
      interval: { lower: 0.4, upper: 0.6, level: 0.95 },
      uncertaintyDrivers: ['[test] model residual'],
    });
    const read = await alice.query(api.predictions.get, { predictionId });
    expect(read?.modelVersionId).toBe(modelVersionId);
    expect(read?.target).toBe('degradation_at_horizon');
    expect(read?.provenance).toMatchObject({
      modelId: modelVersionId,
      modelVersion: modelVersionId,
      modelType: 'ridge_regressor',
      target: 'degradation_at_horizon',
      featureSchemaVersion: 'features-v1',
      source: 'registry',
    });
    expect(read?.uncertainty).toEqual({
      kind: 'distribution',
      stdDev: 0.05,
      interval: { lower: 0.4, upper: 0.6, level: 0.95 },
    });
    expect(read?.horizons[0]).toMatchObject({
      horizonDays: 14,
      centralEstimate: 0.5,
      lowerBound: 0.4,
      upperBound: 0.6,
    });
    expect(datasetVersionId).toBeDefined();

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'prediction.recordInference')).toHaveLength(1);
  });

  it('refuses governed inference from a model that is not deployed', async () => {
    const { alice, organisationId, assetId } = await aliceContext();
    const datasetVersionId = await alice.mutation(api.datasetVersions.create, {
      organisationId,
      name: 'Undeployed set',
      sourceRecords: ['obs-1'],
      schemaVersion: 'dataset-schema-v1',
      labelDefinition: 'Degradation at horizon',
      dataRole: 'training',
    });
    const modelVersionId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      modelType: 'ridge_regressor',
      target: 'degradation_at_horizon',
      trainingDatasetVersionId: datasetVersionId,
      featureSchemaVersion: 'features-v1',
    });
    await expect(
      alice.mutation(api.predictions.recordInference, {
        assetId,
        modelVersionId,
        horizonDays: 14,
        predicted: { kind: 'point', value: 0.5 },
      })
    ).rejects.toThrowError(/only a deployed model produces governed predictions/);
  });

  it('validates uncertainty intervals on governed inference', async () => {
    const { alice, organisationId, assetId } = await aliceContext();
    const { modelVersionId } = await deployedModel(alice, organisationId);
    await expect(
      alice.mutation(api.predictions.recordInference, {
        assetId,
        modelVersionId,
        horizonDays: 14,
        predicted: { kind: 'point', value: 0.5 },
        interval: { lower: 0.6, upper: 0.4, level: 0.95 },
      })
    ).rejects.toThrowError(/interval.lower must be less than interval.upper/);
  });

  it('rejects governed inference from another organisation’s model', async () => {
    const { alice, bob, organisationId, assetId } = await aliceContext();
    const bobOrg = await bob.mutation(api.organizations.create, { name: 'Org B' });
    const bobDataset = await bob.mutation(api.datasetVersions.create, {
      organisationId: bobOrg,
      name: 'Bob set',
      sourceRecords: ['obs-9'],
      schemaVersion: 'dataset-schema-v1',
      labelDefinition: 'Degradation at horizon',
      dataRole: 'training',
    });
    const bobModel = await bob.mutation(api.modelVersions.create, {
      organisationId: bobOrg,
      modelType: 'ridge_regressor',
      target: 'degradation_at_horizon',
      trainingDatasetVersionId: bobDataset,
      featureSchemaVersion: 'features-v1',
    });
    await expect(
      alice.mutation(api.predictions.recordInference, {
        assetId,
        modelVersionId: bobModel,
        horizonDays: 14,
        predicted: { kind: 'point', value: 0.5 },
      })
    ).rejects.toThrowError(/different organisation/);
    expect(organisationId).toBeDefined();
  });
});
