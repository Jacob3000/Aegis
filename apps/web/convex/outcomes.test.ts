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

async function aliceDecision() {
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
  const decisionId = await alice.mutation(api.decisions.create, {
    assetId,
    disposition: 'Select',
    rationale: 'Act on rising trend.',
    contextSnapshot: { urgencyBand: 'high' },
    decidedAt: 1_700_000_000_000,
    decisionEngineVersion: 'decision-v0.1',
  });
  return { t, alice, bob, organisationId, assetId, decisionId };
}

const outcomeArgs = {
  observationWindowStart: 1_700_000_002_000,
  observationWindowEnd: 1_700_000_009_000,
  observedCondition: 'Stable after inspection',
  evaluationMethod: 'post-intervention review',
  outcomeQuality: 'high' as const,
  consequenceMode: 'simulated' as const,
  recordedAt: 1_700_000_010_000,
};

describe('outcomes', () => {
  it('creates, lists by asset and by decision, and reads back', async () => {
    const { t, alice, assetId, decisionId } = await aliceDecision();
    const outcomeId = await alice.mutation(api.outcomes.create, {
      assetId,
      decisionId,
      ...outcomeArgs,
      downtimeDays: 1,
      cost: 1500,
    });

    const byAsset = await alice.query(api.outcomes.listByAsset, { assetId });
    expect(byAsset).toHaveLength(1);
    const byDecision = await alice.query(api.outcomes.listByDecision, { decisionId });
    expect(byDecision.map((o) => o._id)).toEqual([outcomeId]);

    const read = await alice.query(api.outcomes.get, { outcomeId });
    expect(read?.outcomeQuality).toBe('high');
    expect(read?.consequenceMode).toBe('simulated');

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'outcome.create')).toHaveLength(1);
  });

  it('accepts an intervention only when it belongs to the same decision', async () => {
    const { alice, assetId, decisionId } = await aliceDecision();
    const interventionId = await alice.mutation(api.interventions.create, {
      assetId,
      decisionId,
      type: 'Maintenance',
      status: 'completed',
      scheduledAt: 1_700_000_001_000,
      completedAt: 1_700_000_001_500,
      physicalEffects: 'Bearing cartridge replaced and aligned.',
    });

    const ok = await alice.mutation(api.outcomes.create, {
      assetId,
      decisionId,
      interventionId,
      ...outcomeArgs,
    });
    expect(ok).toBeTruthy();

    const otherDecisionId = await alice.mutation(api.decisions.create, {
      assetId,
      disposition: 'Defer',
      rationale: 'Second decision.',
      contextSnapshot: { urgencyBand: 'low' },
      decidedAt: 1_700_000_000_500,
      decisionEngineVersion: 'decision-v0.1',
    });
    await expect(
      alice.mutation(api.outcomes.create, {
        assetId,
        decisionId: otherDecisionId,
        interventionId,
        ...outcomeArgs,
      })
    ).rejects.toThrowError(/does not belong to the referenced decision/);
  });

  it('rejects an inverted observation window and a decision from another asset', async () => {
    const { alice, organisationId, assetId, decisionId } = await aliceDecision();
    await expect(
      alice.mutation(api.outcomes.create, {
        assetId,
        decisionId,
        ...outcomeArgs,
        observationWindowStart: 1_700_000_009_000,
        observationWindowEnd: 1_700_000_002_000,
      })
    ).rejects.toThrowError(/observationWindowEnd must not be earlier than observationWindowStart/);

    const otherAssetId = await alice.mutation(api.assets.create, {
      organisationId,
      name: 'Wind Turbine B',
      assetType: 'Wind Turbine',
      criticality: 'high',
      lifecycleStatus: 'operational',
      sourceType: 'Operational',
    });
    await expect(
      alice.mutation(api.outcomes.create, {
        assetId: otherAssetId,
        decisionId,
        ...outcomeArgs,
      })
    ).rejects.toThrowError(/Decision belongs to a different asset/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, assetId, decisionId } = await aliceDecision();
    const outcomeId = await alice.mutation(api.outcomes.create, {
      assetId,
      decisionId,
      ...outcomeArgs,
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.outcomes.listByAsset, { assetId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(bob.query(api.outcomes.get, { outcomeId })).rejects.toThrowError(
      /Not a member of this organisation/
    );
  });
});
