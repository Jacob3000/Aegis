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
    dataRole: 'training',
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
  it('exposes only create/evaluate/approve/deploy/rollback/list/get/centre — no update, replace or delete export', () => {
    expect(Object.keys(modelVersionsModule).sort()).toEqual([
      'approve',
      'centre',
      'create',
      'deploy',
      'evaluate',
      'get',
      'listByOrg',
      'rollback',
    ]);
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
    await expect(
      bob.query(api.modelVersions.centre, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.modelVersions.evaluate, { modelVersionId, gates: [] })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.modelVersions.approve, {
        modelVersionId,
        decision: 'approved',
      })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.modelVersions.deploy, { modelVersionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.modelVersions.rollback, {
        modelVersionId,
        toVersionId: modelVersionId,
      })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });

  const passingGates = [
    { name: 'mae', comparator: 'lte' as const, threshold: 0.05, actual: 0.038 },
    { name: 'r2', comparator: 'gte' as const, threshold: 0.85, actual: 0.91 },
  ];

  async function evaluatedModel() {
    const { t, alice, organisationId, datasetVersionId } = await aliceOrg();
    const modelVersionId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs,
      trainingDatasetVersionId: datasetVersionId,
    });
    return { t, alice, organisationId, datasetVersionId, modelVersionId };
  }

  it('refuses create-time approval or deployment shortcuts (AEG-ACC-036/039)', async () => {
    const { alice, organisationId, datasetVersionId } = await aliceOrg();
    await expect(
      alice.mutation(api.modelVersions.create, {
        organisationId,
        ...modelArgs,
        trainingDatasetVersionId: datasetVersionId,
        approvalStatus: 'approved',
      })
    ).rejects.toThrowError(/approvalStatus "pending"/);
    await expect(
      alice.mutation(api.modelVersions.create, {
        organisationId,
        ...modelArgs,
        trainingDatasetVersionId: datasetVersionId,
        deploymentStatus: 'deployed',
      })
    ).rejects.toThrowError(/deploymentStatus "not_deployed"/);
  });

  it('records evaluation gates server-side and fails the model when any gate fails (AEG-REQ-058/ACC-036)', async () => {
    const { t, alice, modelVersionId } = await evaluatedModel();
    const result = await alice.mutation(api.modelVersions.evaluate, {
      modelVersionId,
      gates: passingGates,
      driftReport: { psi: 0.04, status: 'stable' },
      failureCases: ['Under-predicts rapid degradation after day 40'],
    });
    expect(result.evaluationStatus).toBe('passed');
    expect(result.gates.every((g) => g.passed)).toBe(true);

    const read = await alice.query(api.modelVersions.get, { modelVersionId });
    expect(read?.evaluationStatus).toBe('passed');
    expect(read?.evaluatedAt).toBeGreaterThan(0);
    expect(read?.driftReport).toEqual({ psi: 0.04, status: 'stable' });
    expect(read?.failureCases).toHaveLength(1);

    const failing = await alice.mutation(api.modelVersions.evaluate, {
      modelVersionId,
      gates: [{ name: 'mae', comparator: 'lte', threshold: 0.01, actual: 0.038 }],
    });
    expect(failing.evaluationStatus).toBe('failed');
    expect(
      (await alice.query(api.modelVersions.get, { modelVersionId }))?.evaluationStatus
    ).toBe('failed');

    await expect(
      alice.mutation(api.modelVersions.evaluate, { modelVersionId, gates: [] })
    ).rejects.toThrowError(/At least one evaluation gate/);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'modelVersion.evaluate.passed')).toHaveLength(1);
    expect(audits.filter((a) => a.action === 'modelVersion.evaluate.failed')).toHaveLength(1);
  });

  it('requires passing evaluation gates before approval, and approval is one-shot (AEG-REQ-061/ACC-036)', async () => {
    const { alice, modelVersionId } = await evaluatedModel();
    await expect(
      alice.mutation(api.modelVersions.approve, { modelVersionId, decision: 'approved' })
    ).rejects.toThrowError(/evaluation status is "not_evaluated"/);

    await alice.mutation(api.modelVersions.evaluate, {
      modelVersionId,
      gates: passingGates,
    });
    await alice.mutation(api.modelVersions.approve, {
      modelVersionId,
      decision: 'approved',
      note: 'Gates met on the validation split.',
    });
    const read = await alice.query(api.modelVersions.get, { modelVersionId });
    expect(read?.approvalStatus).toBe('approved');
    expect(read?.approvalDecidedAt).toBeGreaterThan(0);

    await expect(
      alice.mutation(api.modelVersions.approve, { modelVersionId, decision: 'rejected' })
    ).rejects.toThrowError(/one-shot/);
  });

  it('allows rejection without passing gates but never approval', async () => {
    const { alice, modelVersionId } = await evaluatedModel();
    await alice.mutation(api.modelVersions.evaluate, {
      modelVersionId,
      gates: [{ name: 'mae', comparator: 'lte', threshold: 0.01, actual: 0.038 }],
    });
    expect(
      (await alice.query(api.modelVersions.get, { modelVersionId }))?.evaluationStatus
    ).toBe('failed');
    await expect(
      alice.mutation(api.modelVersions.approve, { modelVersionId, decision: 'approved' })
    ).rejects.toThrowError(/evaluation status is "failed"/);
    await alice.mutation(api.modelVersions.approve, {
      modelVersionId,
      decision: 'rejected',
      note: 'Gates not met.',
    });
    expect(
      (await alice.query(api.modelVersions.get, { modelVersionId }))?.approvalStatus
    ).toBe('rejected');
  });

  it('deploys only approved+passed models, superseding the incumbent audibly (AEG-ACC-039)', async () => {
    const { t, alice, organisationId, datasetVersionId, modelVersionId } = await evaluatedModel();
    await alice.mutation(api.modelVersions.evaluate, { modelVersionId, gates: passingGates });
    await expect(
      alice.mutation(api.modelVersions.deploy, { modelVersionId })
    ).rejects.toThrowError(/approval status is "pending"/);

    await alice.mutation(api.modelVersions.approve, { modelVersionId, decision: 'approved' });
    await alice.mutation(api.modelVersions.deploy, { modelVersionId });
    const first = await alice.query(api.modelVersions.get, { modelVersionId });
    expect(first?.deploymentStatus).toBe('deployed');
    expect(first?.deployedAt).toBeGreaterThan(0);

    await expect(
      alice.mutation(api.modelVersions.deploy, { modelVersionId })
    ).rejects.toThrowError(/already deployed/);

    // A second approved model of the same family supersedes the first.
    const secondId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs,
      trainingDatasetVersionId: datasetVersionId,
    });
    await alice.mutation(api.modelVersions.evaluate, { modelVersionId: secondId, gates: passingGates });
    await alice.mutation(api.modelVersions.approve, { modelVersionId: secondId, decision: 'approved' });
    await alice.mutation(api.modelVersions.deploy, { modelVersionId: secondId });

    const retired = await alice.query(api.modelVersions.get, { modelVersionId });
    const deployed = await alice.query(api.modelVersions.get, { modelVersionId: secondId });
    expect(retired?.deploymentStatus).toBe('retired');
    expect(deployed?.deploymentStatus).toBe('deployed');

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'modelVersion.deploy')).toHaveLength(2);
    expect(audits.filter((a) => a.action === 'modelVersion.deploy.superseded')).toHaveLength(1);
  });

  it('rolls back to a prior approved version with recorded lineage (AEG-REQ-062)', async () => {
    const { alice, organisationId, datasetVersionId, modelVersionId } = await evaluatedModel();
    await alice.mutation(api.modelVersions.evaluate, { modelVersionId, gates: passingGates });
    await alice.mutation(api.modelVersions.approve, { modelVersionId, decision: 'approved' });
    await alice.mutation(api.modelVersions.deploy, { modelVersionId });

    const olderId = await alice.mutation(api.modelVersions.create, {
      organisationId,
      ...modelArgs,
      trainingDatasetVersionId: datasetVersionId,
    });
    // Older version: never evaluated/approved → rollback must refuse.
    await expect(
      alice.mutation(api.modelVersions.rollback, {
        modelVersionId,
        toVersionId: olderId,
      })
    ).rejects.toThrowError(/approval status is "pending"/);

    await alice.mutation(api.modelVersions.evaluate, { modelVersionId: olderId, gates: passingGates });
    await alice.mutation(api.modelVersions.approve, { modelVersionId: olderId, decision: 'approved' });

    const result = await alice.mutation(api.modelVersions.rollback, {
      modelVersionId,
      toVersionId: olderId,
    });
    expect(result).toBe(olderId);
    const rolledBackFrom = await alice.query(api.modelVersions.get, { modelVersionId });
    const nowDeployed = await alice.query(api.modelVersions.get, { modelVersionId: olderId });
    expect(rolledBackFrom?.deploymentStatus).toBe('retired');
    expect(nowDeployed?.deploymentStatus).toBe('deployed');
    expect(nowDeployed?.rollbackOfModelVersionId).toBe(modelVersionId);

    // Self-rollback and wrong-family targets are refused.
    await expect(
      alice.mutation(api.modelVersions.rollback, {
        modelVersionId: olderId,
        toVersionId: olderId,
      })
    ).rejects.toThrowError(/must differ/);
  });

  it('centres models with dataset traceability and lifecycle stats (AEG-REQ-057/ACC-037)', async () => {
    const { alice, organisationId, modelVersionId } = await evaluatedModel();
    await alice.mutation(api.modelVersions.evaluate, { modelVersionId, gates: passingGates });

    const centre = await alice.query(api.modelVersions.centre, { organisationId });
    expect(centre.stats.models).toBe(1);
    expect(centre.stats.pendingApproval).toBe(1);
    expect(centre.stats.evaluationPassed).toBe(1);
    expect(centre.stats.datasetsByRole.training).toBe(1);
    expect(centre.models[0].trainingDatasetName).toBe('Bearing degradation labelled set');
    expect(centre.models[0].trainingDatasetRole).toBe('training');
    expect(centre.models[0].feedbackCount).toBe(0);
  });
});
