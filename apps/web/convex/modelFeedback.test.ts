import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import { api } from './_generated/api';
import * as modelFeedbackModule from './modelFeedback';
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
    name: 'Labelled set',
    sourceRecords: ['obs-1'],
    schemaVersion: 'dataset-schema-v1',
    labelDefinition: 'Degradation stage',
    dataRole: 'training',
  });
  const modelVersionId = await alice.mutation(api.modelVersions.create, {
    organisationId,
    modelType: 'gradient_boosting_regressor',
    target: 'degradation_at_horizon',
    trainingDatasetVersionId: datasetVersionId,
    featureSchemaVersion: 'features-v1',
  });
  return { t, alice, bob, organisationId, modelVersionId };
}

describe('modelFeedback (AEG-REQ-059 / AEG-ACC-038)', () => {
  it('exposes only create/dispose/list/get — no update or delete export', () => {
    expect(Object.keys(modelFeedbackModule).sort()).toEqual([
      'create',
      'dispose',
      'get',
      'listByModel',
    ]);
  });

  it('captures expert provenance and rationale, pinned as not ground truth', async () => {
    const { t, alice, modelVersionId } = await aliceOrg();
    const feedbackId = await alice.mutation(api.modelFeedback.create, {
      modelVersionId,
      category: 'disagreement',
      rationale: 'The model under-predicts degradation after the inspection window closes.',
    });

    const read = await alice.query(api.modelFeedback.get, { feedbackId });
    expect(read?.expertId).toBe('user_alice');
    expect(read?.expertRole).toBe('admin');
    expect(read?.isGroundTruth).toBe(false);
    expect(read?.disposition).toBeUndefined();

    const list = await alice.query(api.modelFeedback.listByModel, { modelVersionId });
    expect(list).toHaveLength(1);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'modelFeedback.create')).toHaveLength(1);
  });

  it('requires a substantive rationale (AEG-REQ-059)', async () => {
    const { alice, modelVersionId } = await aliceOrg();
    await expect(
      alice.mutation(api.modelFeedback.create, {
        modelVersionId,
        category: 'other',
        rationale: 'too short',
      })
    ).rejects.toThrowError(/at least 10 characters/);
  });

  it('dispositions are one-shot and never promote feedback to ground truth (AEG-ACC-038)', async () => {
    const { t, alice, modelVersionId } = await aliceOrg();
    const feedbackId = await alice.mutation(api.modelFeedback.create, {
      modelVersionId,
      category: 'label_correction',
      rationale: 'Label says Moderate but vibration signature indicates Severe.',
    });

    await alice.mutation(api.modelFeedback.dispose, {
      feedbackId,
      status: 'accepted',
      note: 'Reviewed against inspection evidence.',
    });
    const accepted = await alice.query(api.modelFeedback.get, { feedbackId });
    expect(accepted?.disposition?.status).toBe('accepted');
    // Acceptance does not turn feedback into ground truth.
    expect(accepted?.isGroundTruth).toBe(false);

    await expect(
      alice.mutation(api.modelFeedback.dispose, {
        feedbackId,
        status: 'rejected',
      })
    ).rejects.toThrowError(/already has a disposition/);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'modelFeedback.dispose.accepted')).toHaveLength(1);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, organisationId, modelVersionId } = await aliceOrg();
    const feedbackId = await alice.mutation(api.modelFeedback.create, {
      modelVersionId,
      category: 'context',
      rationale: 'Sea state context missing from the feature window for this period.',
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.modelFeedback.listByModel, { modelVersionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.modelFeedback.get, { feedbackId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.modelFeedback.create, {
        modelVersionId,
        category: 'other',
        rationale: 'Attempting to write into another organisation.',
      })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.modelFeedback.dispose, { feedbackId, status: 'accepted' })
    ).rejects.toThrowError(/Not a member of this organisation/);
    void organisationId;
  });
});
