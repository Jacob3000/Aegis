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
  const datasetVersionId = await alice.mutation(api.datasetVersions.create, {
    organisationId,
    name: 'Bearing labels',
    sourceRecords: ['obs-1', 'obs-2'],
    schemaVersion: 'dataset-schema-v1',
    labelDefinition: 'Degradation stage: Healthy|Early|Moderate|Severe|Critical',
    dataRole: 'training',
  });
  return { t, alice, bob, organisationId, datasetVersionId };
}

describe('datasetReviews (Stage 6 quality and label review)', () => {
  it('records an append-only quality review whose overall status reflects its checks', async () => {
    const { t, alice, organisationId, datasetVersionId } = await aliceOrg();

    const passId = await alice.mutation(api.datasetReviews.createQualityReview, {
      datasetVersionId,
      checks: [
        { kind: 'schema', status: 'pass', detail: 'All required columns present' },
        { kind: 'duplicates', status: 'pass', detail: 'No duplicate observation ids' },
      ],
    });
    const failId = await alice.mutation(api.datasetReviews.createQualityReview, {
      datasetVersionId,
      checks: [
        { kind: 'missingness', status: 'fail', detail: '12% of labels missing' },
        { kind: 'label', status: 'warn', detail: 'Labels are simulation-derived' },
      ],
      notes: 'Quarantine affected rows and re-export before use',
    });

    const reviews = await alice.query(api.datasetReviews.listQualityReviews, {
      datasetVersionId,
    });
    expect(reviews).toHaveLength(2);
    const byId = new Map(reviews.map((r) => [r._id, r]));
    expect(byId.get(passId)?.status).toBe('pass');
    expect(byId.get(failId)?.status).toBe('fail');
    expect(byId.get(failId)?.reviewerId).toBe('user_alice');

    const centre = await alice.query(api.modelVersions.centre, { organisationId });
    expect(centre.datasets[0].latestQualityStatus).toBe('fail');
    expect(centre.stats.datasetsQualityFailed).toBe(1);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action.startsWith('datasetQualityReview.create'))).toHaveLength(2);
  });

  it('requires at least one check and rejects an empty dataset', async () => {
    const { alice, datasetVersionId } = await aliceOrg();
    await expect(
      alice.mutation(api.datasetReviews.createQualityReview, {
        datasetVersionId,
        checks: [],
      })
    ).rejects.toThrowError(/at least one check/);
    await expect(
      alice.mutation(api.datasetReviews.createQualityReview, {
        datasetVersionId,
        checks: [{ kind: 'schema', status: 'pass', detail: ' ' }],
      })
    ).rejects.toThrowError(/detail must be a non-empty string/);
  });

  it('keeps label changes pending until an explicit one-shot decision', async () => {
    const { alice, organisationId, datasetVersionId } = await aliceOrg();
    const labelReviewId = await alice.mutation(api.datasetReviews.createLabelReview, {
      datasetVersionId,
      recordRef: 'obs-2',
      previousLabel: 'Early',
      proposedLabel: 'Moderate',
      confidence: 0.8,
      rationale: 'Inspection found pitting consistent with moderate wear',
    });

    const centre = await alice.query(api.modelVersions.centre, { organisationId });
    expect(centre.stats.labelReviewsPending).toBe(1);

    const pending = await alice.query(api.datasetReviews.listLabelReviews, {
      datasetVersionId,
    });
    expect(pending[0].status).toBe('pending');

    await alice.mutation(api.datasetReviews.decideLabelReview, {
      labelReviewId,
      decision: 'confirmed',
      note: 'Cross-checked against inspection report',
    });
    const decided = await alice.query(api.datasetReviews.listLabelReviews, {
      datasetVersionId,
    });
    expect(decided[0].status).toBe('confirmed');
    expect(decided[0].decidedBy).toBe('user_alice');

    await expect(
      alice.mutation(api.datasetReviews.decideLabelReview, {
        labelReviewId,
        decision: 'rejected',
      })
    ).rejects.toThrowError(/already recorded/);
  });

  it('enforces the tenant boundary for reviews and decisions', async () => {
    const { alice, bob, datasetVersionId } = await aliceOrg();
    const labelReviewId = await alice.mutation(api.datasetReviews.createLabelReview, {
      datasetVersionId,
      recordRef: 'obs-1',
      proposedLabel: 'Severe',
      confidence: 0.6,
      rationale: 'Vibration signature suggests severe wear',
    });

    await expect(
      bob.query(api.datasetReviews.listQualityReviews, { datasetVersionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.datasetReviews.listLabelReviews, { datasetVersionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.datasetReviews.decideLabelReview, {
        labelReviewId,
        decision: 'confirmed',
      })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
