import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import { api } from './_generated/api';
import * as modelVersionsModule from './modelVersions';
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
  const datasetVersionId = await alice.mutation(api.datasetVersions.create, {
    organisationId,
    name: 'Bearing degradation labelled set',
    sourceRecords: ['obs-1', 'obs-2'],
    schemaVersion: 'dataset-schema-v1',
    labelDefinition: 'Degradation stage at end of observation window',
  });
  return { t, alice, bob, organisationId, datasetVersionId };
}

const modelArgs = {
  modelType: 'gradient_boosting_regressor',
  target: 'degradation_at_horizon',
  featureSchemaVersion: 'features-v1',
  trainingConfig: { learningRate: 0.05, maxDepth: 6 },
  metrics: { mae: 0.038, r2: 0.91 },
  calibrationReport: { binnedReliability: 'acceptable' },
};

describe('modelVersions', () => {
  it('exposes only create/list/get — no update, replace or delete export', () => {
    expect(Object.keys(modelVersionsModule).sort()).toEqual(['create', 'get', 'listByOrg']);
  });

  it('creates, lists and reads a model version tied to a governed dataset', async () => {
    const { t, alice, organisationId, datasetVersionId } = await aliceOrg();
    const modelVersionId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs,
      trainingDatasetVersionId: datasetVersionId,
    });

    const list = await alice.query(api.modelVersions.listByOrg, { organisationId });
    expect(list).toHaveLength(1);
    expect(list[0].trainingDatasetVersionId).toBe(datasetVersionId);
    expect(list[0].approvalStatus).toBe('pending');
    expect(list[0].deploymentStatus).toBe('not_deployed');

    const read = await alice.query(api.modelVersions.get, { modelVersionId });
    expect(read?.modelType).toBe('gradient_boosting_regressor');

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'modelVersion.create')).toHaveLength(1);
  });

  it('rejects a training dataset from a different organisation', async () => {
    const { bob, datasetVersionId } = await aliceOrg();
    const bobOrg = await bob.mutation(api.organizations.create, { name: 'Org B' });
    await expect(
      bob.mutation(api.modelVersions.create, {
        organisationId: bobOrg,
        ...modelArgs,
        trainingDatasetVersionId: datasetVersionId,
      })
    ).rejects.toThrowError(/Training dataset version belongs to a different organisation/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, organisationId, datasetVersionId } = await aliceOrg();
    const modelVersionId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs,
      trainingDatasetVersionId: datasetVersionId,
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.modelVersions.listByOrg, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.modelVersions.get, { modelVersionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
