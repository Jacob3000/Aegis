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

describe('demo.seedWorkspace', () => {
  it('creates a clearly labelled demo mission, simulation assets and sensors', async () => {
    const { t, alice, organisationId } = await aliceOrg();
    await alice.mutation(api.demo.seedWorkspace, { organisationId });

    const missions = await alice.query(api.missions.listByOrg, { organisationId });
    expect(missions).toHaveLength(1);
    expect(missions[0].name).toMatch(/^\[Demo\]/);

    const assets = await alice.query(api.assets.listByOrg, { organisationId });
    expect(assets).toHaveLength(2);
    for (const asset of assets) {
      expect(asset.name).toMatch(/^\[Demo\]/);
      expect(asset.sourceType).toBe('Simulation');
      expect(asset.missionId).toBe(missions[0]._id);
    }

    const sensorsA = await alice.query(api.sensors.listByAsset, { assetId: assets[0]._id });
    const sensorsB = await alice.query(api.sensors.listByAsset, { assetId: assets[1]._id });
    expect(sensorsA.length + sensorsB.length).toBe(3);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'demo.seedWorkspace')).toHaveLength(1);

    const experiments = await alice.query(api.experiments.listByOrg, { organisationId });
    expect(experiments).toHaveLength(1);
    expect(experiments[0].name).toMatch(/^\[Demo\]/);
    expect(experiments[0].status).toBe('ready');
    expect(experiments[0].seedSet).toEqual([7, 13]);
    expect(experiments[0].limitations).toHaveLength(2);

    // Learning workspace: datasets by role, pending + deployed models,
    // advisory feedback, and a completed Stage 6 training run
    // (AEG-REQ-057..062, AEG-ACC-038).
    const centre = await alice.query(api.modelVersions.centre, { organisationId });
    expect(centre.datasets).toHaveLength(4);
    expect(centre.datasets.map((d) => d.dataRole).sort()).toEqual([
      'operational',
      'test',
      'training',
      'validation',
    ]);
    expect(centre.stats.trainingRuns).toBe(1);
    expect(centre.stats.trainingRunsCompleted).toBe(1);
    expect(centre.stats.datasetsQualityPassed + centre.stats.datasetsQualityFailed).toBeLessThanOrEqual(1);
    expect(centre.stats.labelReviewsPending).toBe(1);
    const trainingDatasetId = centre.datasets.find((d) => d.dataRole === 'training')!._id;
    expect(
      centre.datasets.find((d) => d._id === trainingDatasetId)?.latestQualityStatus
    ).toBe('warn');
    expect(
      centre.datasets.find((d) => d._id === trainingDatasetId)?.pendingLabelReviews
    ).toBe(1);

    const labelReviews = await alice.query(api.datasetReviews.listLabelReviews, {
      datasetVersionId: trainingDatasetId,
    });
    expect(labelReviews.map((r) => r.status).sort()).toEqual(['confirmed', 'pending']);
    expect(labelReviews.some((r) => r.decisionNote?.startsWith('[Demo]'))).toBe(true);

    const runs = await alice.query(api.trainingRuns.listByOrg, { organisationId });
    expect(runs).toHaveLength(1);
    expect(runs[0].status).toBe('completed');
    expect(runs[0].reproducibilityHash).toMatch(/^fnv1a32:/);
    expect(runs[0].baselineComparison?.name).toMatch(/^\[Demo\]/);
    expect(runs[0].subgroupMetrics).toBeDefined();
    expect(runs[0].calibrationReport).toBeDefined();
    expect(centre.models).toHaveLength(2);
    expect(centre.models.filter((m) => m.approvalStatus === 'pending')).toHaveLength(1);
    expect(centre.models.filter((m) => m.deploymentStatus === 'deployed')).toHaveLength(1);
    expect(centre.stats.feedback).toBe(1);
    const feedback = await alice.query(api.modelFeedback.listByModel, {
      modelVersionId: centre.models.find((m) => m.evaluationStatus === 'passed')!._id,
    });
    expect(feedback).toHaveLength(1);
    expect(feedback[0].isGroundTruth).toBe(false);
    expect(feedback[0].rationale).toMatch(/^\[Demo\]/);

    const candidateId = centre.models.find((m) => m.approvalStatus === 'pending')!._id;
    const incumbentId = centre.models.find((m) => m.deploymentStatus === 'deployed')!._id;
    const shadow = await alice.query(api.shadowEvaluations.summary, {
      candidateModelVersionId: candidateId,
      incumbentModelVersionId: incumbentId,
    });
    expect(shadow.candidateSummary?.count).toBe(2);
    expect(shadow.incumbentSummary?.count).toBe(2);
    expect(shadow.pendingOutcomes).toBe(1);
    expect(shadow.comparison?.count).toBe(2);
    expect(shadow.comparison?.candidateBetter).toBe(2);
  });

  it('refuses to seed a workspace that already has data', async () => {
    const { alice, organisationId } = await aliceOrg();
    await alice.mutation(api.missions.create, {
      organisationId,
      name: 'Real mission',
      objective: 'Real work',
      priority: 'high',
    });
    await expect(
      alice.mutation(api.demo.seedWorkspace, { organisationId })
    ).rejects.toThrowError(/already has mission or asset data/);
  });

  it('enforces the tenant boundary', async () => {
    const { bob, organisationId } = await aliceOrg();
    await expect(
      bob.mutation(api.demo.seedWorkspace, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
