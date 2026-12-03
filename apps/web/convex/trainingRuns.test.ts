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

async function dataset(
  client: ReturnType<typeof setup>['alice'],
  organisationId: Awaited<ReturnType<typeof aliceOrg>>['organisationId'],
  dataRole: 'training' | 'validation' | 'test' | 'operational',
  index: number
) {
  return await client.mutation(api.datasetVersions.create, {
    organisationId,
    name: `${dataRole} set ${index}`,
    sourceRecords: [`obs-${index}`],
    schemaVersion: 'dataset-schema-v1',
    labelDefinition: 'Degradation stage: Healthy|Early|Moderate|Severe|Critical',
    dataRole,
    manifest: {
      sourceDomain: 'Simulation',
      sourceVersions: ['simulation-v0.1'],
      featureSchema: ['vibration', 'temperature'],
      rowCount: 1,
      generationMethod: 'export-simulation-window',
      splitStrategy: {
        kind: 'asset',
        groupBy: 'assetId',
        description: 'Hold out whole assets',
      },
    },
  });
}

const baseArgs = {
  name: 'baseline-degradation-v1',
  modelType: 'linear_trend_regressor',
  targetDefinition: 'Degradation at 14-day horizon',
  featureSchemaVersion: 'features-v1',
  splitStrategy: {
    kind: 'asset',
    groupBy: 'assetId',
    description: 'Hold out whole assets so reads never cross the split',
  },
  seed: 7,
  codeVersion: 'commit-abc123',
  hyperparameters: { windowDays: 30 },
  libraryVersions: ['aegis-core@0.0.1'],
  limitations: ['Simulation-only data'],
};

const results = {
  metrics: { mae: 0.04, rmse: 0.06 },
  baseline: { name: 'persistence', metrics: { mae: 0.08, rmse: 0.1 } },
  subgroupMetrics: {
    'asset-type:turbine': { n: 2, mae: 0.04, rmse: 0.06, bias: 0.01 },
  },
  calibrationReport: { brierScore: 0.12 },
  artefact: { location: 's3://aegis/models/v1', checksum: 'sha256:deadbeef', byteSize: 2048 },
  failureCases: ['Under-predicts rapid degradation after day 40'],
};

describe('trainingRuns (Stage 6 reproducibility)', () => {
  it('creates a draft run from governed training/validation/test datasets', async () => {
    const { t, alice, organisationId } = await aliceOrg();
    const trainingDatasetVersionId = await dataset(alice, organisationId, 'training', 1);
    const validationDatasetVersionId = await dataset(alice, organisationId, 'validation', 2);
    const testDatasetVersionId = await dataset(alice, organisationId, 'test', 3);

    const trainingRunId = await alice.mutation(api.trainingRuns.create, {
      organisationId,
      ...baseArgs,
      trainingDatasetVersionId,
      validationDatasetVersionId,
      testDatasetVersionId,
    });

    const run = await alice.query(api.trainingRuns.get, { trainingRunId });
    expect(run?.status).toBe('draft');
    expect(run?.datasetChecksums).toHaveLength(3);
    expect(run?.datasetChecksums.every((c) => /^fnv1a32:[0-9a-f]{8}$/.test(c))).toBe(true);
    expect(run?.splitStrategy).toMatchObject({ kind: 'asset', groupBy: 'assetId' });
    expect(run?.reproducibilityHash).toMatch(/^fnv1a32:[0-9a-f]{8}$/);
    expect(run?.completedAt).toBeUndefined();

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'trainingRun.create')).toHaveLength(1);

    const allRuns = await alice.query(api.trainingRuns.listByOrg, { organisationId });
    expect(allRuns).toHaveLength(1);
  });

  it('produces a stable reproducibility hash and changes it when an input changes', async () => {
    const { alice, organisationId } = await aliceOrg();
    const trainingDatasetVersionId = await dataset(alice, organisationId, 'training', 1);
    const args = {
      organisationId,
      ...baseArgs,
      trainingDatasetVersionId,
    };
    await alice.mutation(api.trainingRuns.create, args);
    await alice.mutation(api.trainingRuns.create, args);
    await alice.mutation(api.trainingRuns.create, { ...args, seed: 8 });

    const runs = await alice.query(api.trainingRuns.listByOrg, { organisationId });
    const hashes = runs.map((r) => r.reproducibilityHash);
    const seed8 = runs.find((r) => r.seed === 8)?.reproducibilityHash;
    const seed7 = runs.filter((r) => r.seed === 7).map((r) => r.reproducibilityHash);
    expect(seed7).toHaveLength(2);
    expect(seed7[0]).toBe(seed7[1]);
    expect(seed8).not.toBe(seed7[0]);
    expect(hashes).toHaveLength(3);
  });

  it('rejects a dataset whose role does not match, operational data and random splits', async () => {
    const { alice, organisationId } = await aliceOrg();
    const operationalId = await dataset(alice, organisationId, 'operational', 1);
    await expect(
      alice.mutation(api.trainingRuns.create, {
        organisationId,
        ...baseArgs,
        trainingDatasetVersionId: operationalId,
      })
    ).rejects.toThrowError(/expected "training"/);

    const trainingId = await dataset(alice, organisationId, 'training', 2);
    await expect(
      alice.mutation(api.trainingRuns.create, {
        organisationId,
        ...baseArgs,
        trainingDatasetVersionId: trainingId,
        splitStrategy: { kind: 'random', description: 'row-level' },
      })
    ).rejects.toThrowError(/random row-level splits leak/);
  });

  it('completes a run with baseline, subgroups, calibration and an artefact', async () => {
    const { alice, organisationId } = await aliceOrg();
    const trainingDatasetVersionId = await dataset(alice, organisationId, 'training', 1);
    const trainingRunId = await alice.mutation(api.trainingRuns.create, {
      organisationId,
      ...baseArgs,
      trainingDatasetVersionId,
    });

    const completed = await alice.mutation(api.trainingRuns.complete, {
      trainingRunId,
      ...results,
    });
    expect(completed.comparison.map((c) => c.metric)).toEqual(['mae', 'rmse']);
    expect(completed.comparison.every((c) => c.direction === 'improved')).toBe(true);

    const run = await alice.query(api.trainingRuns.get, { trainingRunId });
    expect(run?.status).toBe('completed');
    expect(run?.metrics).toEqual(results.metrics);
    expect(run?.baselineComparison).toEqual(results.baseline);
    expect(run?.subgroupMetrics).toEqual(results.subgroupMetrics);
    expect(run?.calibrationReport).toEqual(results.calibrationReport);
    expect(run?.artefact).toEqual(results.artefact);

    await expect(
      alice.mutation(api.trainingRuns.complete, { trainingRunId, ...results })
    ).rejects.toThrowError(/already "completed"/);
  });

  it('refuses results that lack a comparable baseline, subgroups or calibration', async () => {
    const { alice, organisationId } = await aliceOrg();
    const trainingDatasetVersionId = await dataset(alice, organisationId, 'training', 1);
    const trainingRunId = await alice.mutation(api.trainingRuns.create, {
      organisationId,
      ...baseArgs,
      trainingDatasetVersionId,
    });

    await expect(
      alice.mutation(api.trainingRuns.complete, {
        trainingRunId,
        ...results,
        baseline: { name: 'persistence', metrics: { accuracy: 0.9 } },
      })
    ).rejects.toThrowError(/must overlap the baseline metrics/);
    await expect(
      alice.mutation(api.trainingRuns.complete, {
        trainingRunId,
        ...results,
        subgroupMetrics: {},
      })
    ).rejects.toThrowError(/at least one subgroup/);
  });

  it('recording a completed run never promotes or deploys a model', async () => {
    const { alice, organisationId } = await aliceOrg();
    const trainingDatasetVersionId = await dataset(alice, organisationId, 'training', 1);
    const modelVersionId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      modelType: baseArgs.modelType,
      target: baseArgs.targetDefinition,
      trainingDatasetVersionId,
      featureSchemaVersion: baseArgs.featureSchemaVersion,
    });
    const trainingRunId = await alice.mutation(api.trainingRuns.create, {
      organisationId,
      ...baseArgs,
      trainingDatasetVersionId,
    });
    await alice.mutation(api.trainingRuns.complete, { trainingRunId, ...results });

    const model = await alice.query(api.modelVersions.get, { modelVersionId });
    expect(model?.evaluationStatus).toBe('not_evaluated');
    expect(model?.approvalStatus).toBe('pending');
    expect(model?.deploymentStatus).toBe('not_deployed');
  });

  it('records a failed run with a reason and enforces the tenant boundary', async () => {
    const { alice, bob, organisationId } = await aliceOrg();
    const trainingDatasetVersionId = await dataset(alice, organisationId, 'training', 1);
    const trainingRunId = await alice.mutation(api.trainingRuns.create, {
      organisationId,
      ...baseArgs,
      trainingDatasetVersionId,
    });
    await alice.mutation(api.trainingRuns.fail, {
      trainingRunId,
      reason: 'Training diverged at epoch 3',
    });
    const run = await alice.query(api.trainingRuns.get, { trainingRunId });
    expect(run?.status).toBe('failed');
    expect(run?.failureReason).toBe('Training diverged at epoch 3');

    await expect(bob.query(api.trainingRuns.listByOrg, { organisationId })).rejects.toThrowError(
      /Not a member of this organisation/
    );
    await expect(bob.query(api.trainingRuns.get, { trainingRunId })).rejects.toThrowError(
      /Not a member of this organisation/
    );
  });
});
