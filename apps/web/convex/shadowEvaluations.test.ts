import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import { api } from './_generated/api';
import * as shadowEvaluationsModule from './shadowEvaluations';
import schema from './schema';
import { modules } from './test.setup';
import type { Id } from './_generated/dataModel';

const TARGET = 'degradation_at_horizon';
const INFERRED_AT = 1_700_000_000_000;
const OBSERVED_AT = INFERRED_AT + 100_000;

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
  const datasetVersionId = await alice.mutation(api.datasetVersions.create, {
    organisationId,
    name: 'Bearing degradation labelled set',
    sourceRecords: ['obs-1', 'obs-2'],
    schemaVersion: 'dataset-schema-v1',
    labelDefinition: 'Degradation at horizon',
    dataRole: 'training',
  });
  return { t, alice, bob, organisationId, assetId, datasetVersionId };
}

function modelArgs() {
  return {
    modelType: 'ridge_regressor',
    target: TARGET,
    featureSchemaVersion: 'features-v1',
    trainingConfig: { l2: 0.01 },
    metrics: { mae: 0.03 },
    calibrationReport: { brierScore: 0.1 },
  } as const;
}

function provenance(modelVersion: string) {
  return {
    modelId: 'bearing-degradation',
    modelVersion,
    modelType: 'ridge_regressor',
    target: TARGET,
    featureSchemaVersion: 'features-v1',
    source: 'registry' as const,
    trainingRunId: 'run-1',
    trainingDatasetChecksum: 'fnv1a32:deadbeef',
    artefactChecksum: 'fnv1a32:feedface',
  };
}

function shadowArgs(
  assetId: Id<'assets'>,
  candidateModelVersionId: Id<'modelVersions'>,
  predictedValue: number,
  modelVersion = 'candidate-v1',
  interval = { lower: 0.4, upper: 0.7, level: 0.95 }
) {
  return {
    assetId,
    candidateModelVersionId,
    target: TARGET,
    horizon: { value: 14, unit: 'days' as const },
    predicted: { kind: 'point' as const, value: predictedValue },
    interval,
    provenance: provenance(modelVersion),
    limitations: ['Simulation only.'],
    inferredAt: INFERRED_AT,
  };
}

describe('shadowEvaluations (Stage 7)', () => {
  it('exposes only record/recordOutcome/summary/listByModel/get', () => {
    expect(Object.keys(shadowEvaluationsModule).sort()).toEqual([
      'get',
      'listByModel',
      'record',
      'recordOutcome',
      'summary',
    ]);
  });

  it('records an observation without writing to the predictions table', async () => {
    const { t, alice, organisationId, assetId, datasetVersionId } = await aliceContext();
    const candidateId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs(),
      trainingDatasetVersionId: datasetVersionId,
    });
    const shadowEvaluationId = await alice.mutation(api.shadowEvaluations.record, {
      ...shadowArgs(assetId, candidateId, 0.6),
    });

    const read = await alice.query(api.shadowEvaluations.get, { shadowEvaluationId });
    expect(read).toMatchObject({
      status: 'pending_outcome',
      target: TARGET,
      horizon: { value: 14, unit: 'days' },
      predicted: { kind: 'point', value: 0.6 },
      provenance: { modelVersion: 'candidate-v1', source: 'registry' },
      limitations: ['Simulation only.'],
      inferredAt: INFERRED_AT,
    });
    expect(read?.observation).toBeUndefined();

    const predictions = await t.run(async (ctx) => ctx.db.query('predictions').collect());
    expect(predictions).toHaveLength(0);

    const audits = await t.run(async (ctx) => ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'shadowEvaluation.record')).toHaveLength(1);
  });

  it('auto-resolves the deployed incumbent of the same model family', async () => {
    const { alice, organisationId, assetId, datasetVersionId } = await aliceContext();
    const incumbentId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs(),
      trainingDatasetVersionId: datasetVersionId,
    });
    await alice.mutation(api.modelVersions.evaluate, {
      modelVersionId: incumbentId,
      gates: [{ name: 'mae', comparator: 'lte', threshold: 0.05, actual: 0.03 }],
    });
    await alice.mutation(api.modelVersions.approve, {
      modelVersionId: incumbentId,
      decision: 'approved',
    });
    await alice.mutation(api.modelVersions.deploy, { modelVersionId: incumbentId });
    const candidateId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs(),
      trainingDatasetVersionId: datasetVersionId,
    });

    const id = await alice.mutation(api.shadowEvaluations.record, {
      ...shadowArgs(assetId, candidateId, 0.6),
    });
    const read = await alice.query(api.shadowEvaluations.get, { shadowEvaluationId: id });
    expect(read?.incumbentModelVersionId).toBe(incumbentId);
  });

  it('records one outcome with server-computed error, coverage and lead time', async () => {
    const { alice, organisationId, assetId, datasetVersionId } = await aliceContext();
    const candidateId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs(),
      trainingDatasetVersionId: datasetVersionId,
    });
    const shadowEvaluationId = await alice.mutation(api.shadowEvaluations.record, {
      ...shadowArgs(assetId, candidateId, 0.6),
    });

    await alice.mutation(api.shadowEvaluations.recordOutcome, {
      shadowEvaluationId,
      value: 0.5,
      observedAt: OBSERVED_AT,
    });
    const read = await alice.query(api.shadowEvaluations.get, { shadowEvaluationId });
    expect(read?.status).toBe('observed');
    expect(read?.observation).toMatchObject({
      value: 0.5,
      observedAt: OBSERVED_AT,
      intervalCovered: true,
      leadTime: OBSERVED_AT - INFERRED_AT,
    });
    expect(read?.observation?.error).toBeCloseTo(0.1);
    expect(read?.observation?.absoluteError).toBeCloseTo(0.1);

    await expect(
      alice.mutation(api.shadowEvaluations.recordOutcome, {
        shadowEvaluationId,
        value: 0.55,
        observedAt: OBSERVED_AT,
      })
    ).rejects.toThrowError(/outcomes are one-shot/);

    const pending = await alice.mutation(api.shadowEvaluations.record, {
      ...shadowArgs(assetId, candidateId, 0.6),
    });
    await expect(
      alice.mutation(api.shadowEvaluations.recordOutcome, {
        shadowEvaluationId: pending,
        value: 0.5,
        observedAt: INFERRED_AT - 1,
      })
    ).rejects.toThrowError(/cannot precede/);
  });

  it('summarises and compares candidate against incumbent on shared observations', async () => {
    const { alice, organisationId, assetId, datasetVersionId } = await aliceContext();
    const incumbentId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs(),
      trainingDatasetVersionId: datasetVersionId,
    });
    const candidateId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs(),
      trainingDatasetVersionId: datasetVersionId,
    });

    const candidateShadow = await alice.mutation(api.shadowEvaluations.record, {
      ...shadowArgs(assetId, candidateId, 0.6, 'candidate-v1'),
    });
    await alice.mutation(api.shadowEvaluations.recordOutcome, {
      shadowEvaluationId: candidateShadow,
      value: 0.5,
      observedAt: OBSERVED_AT,
    });
    const incumbentShadow = await alice.mutation(api.shadowEvaluations.record, {
      ...shadowArgs(assetId, incumbentId, 0.8, 'incumbent-v1', {
        lower: 0.6,
        upper: 0.9,
        level: 0.95,
      }),
    });
    await alice.mutation(api.shadowEvaluations.recordOutcome, {
      shadowEvaluationId: incumbentShadow,
      value: 0.5,
      observedAt: OBSERVED_AT,
    });

    const summary = await alice.query(api.shadowEvaluations.summary, {
      candidateModelVersionId: candidateId,
      incumbentModelVersionId: incumbentId,
    });
    expect(summary.candidateSummary?.count).toBe(1);
    expect(summary.candidateSummary?.mae).toBeCloseTo(0.1);
    expect(summary.incumbentSummary?.mae).toBeCloseTo(0.3);
    expect(summary.comparison).toMatchObject({
      count: 1,
      candidateBetter: 1,
      incumbentBetter: 0,
      ties: 0,
    });
    expect(summary.comparison?.maeDelta).toBeCloseTo(-0.2);
    expect(summary.pendingOutcomes).toBe(0);
    expect(summary.observedOutcomes).toBe(1);
  });

  it('rejects wrong targets, cross-tenant models and wrong-family incumbents', async () => {
    const { alice, bob, organisationId, assetId, datasetVersionId } = await aliceContext();
    const candidateId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs(),
      trainingDatasetVersionId: datasetVersionId,
    });
    await expect(
      alice.mutation(api.shadowEvaluations.record, {
        ...shadowArgs(assetId, candidateId, 0.6),
        target: 'other_target',
      })
    ).rejects.toThrowError(/Candidate model predicts/);

    const otherModelId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs(),
      target: 'other_target',
      trainingDatasetVersionId: datasetVersionId,
    });
    await expect(
      alice.mutation(api.shadowEvaluations.record, {
        ...shadowArgs(assetId, candidateId, 0.6),
        incumbentModelVersionId: otherModelId,
      })
    ).rejects.toThrowError(/same modelType and target/);

    const bobOrg = await bob.mutation(api.organizations.create, { name: 'Org B' });
    const bobDataset = await bob.mutation(api.datasetVersions.create, {
      organisationId: bobOrg,
      name: 'Other set',
      sourceRecords: ['obs-9'],
      schemaVersion: 'dataset-schema-v1',
      labelDefinition: 'Degradation at horizon',
      dataRole: 'training',
    });
    const bobCandidate = await bob.mutation(api.modelVersions.create, {
      organisationId: bobOrg,
      ...modelArgs(),
      trainingDatasetVersionId: bobDataset,
    });
    await expect(
      alice.mutation(api.shadowEvaluations.record, {
        ...shadowArgs(assetId, bobCandidate, 0.6),
      })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });

  it('enforces the tenant boundary for reads and writes', async () => {
    const { alice, bob, organisationId, assetId, datasetVersionId } = await aliceContext();
    const candidateId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs(),
      trainingDatasetVersionId: datasetVersionId,
    });
    const shadowEvaluationId = await alice.mutation(api.shadowEvaluations.record, {
      ...shadowArgs(assetId, candidateId, 0.6),
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.shadowEvaluations.listByModel, {
        candidateModelVersionId: candidateId,
      })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.shadowEvaluations.get, { shadowEvaluationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.shadowEvaluations.recordOutcome, {
        shadowEvaluationId,
        value: 0.5,
        observedAt: OBSERVED_AT,
      })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
