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
    const { alice, bob, organisationId, assetId, decisionId } = await aliceDecision();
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
    await expect(
      bob.query(api.outcomes.centre, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });

  it('stores counterfactual estimates, limitations and prediction comparison separately (AEG-REQ-048/049/050)', async () => {
    const { alice, assetId, decisionId } = await aliceDecision();
    const outcomeId = await alice.mutation(api.outcomes.create, {
      assetId,
      decisionId,
      ...outcomeArgs,
      counterfactual: {
        label: 'No-intervention baseline',
        estimatedOutcome: 'Degradation would have reached 0.62 by window end',
        method: 'Replay of the frozen pre-decision state without intervention (estimate)',
        isEstimate: true,
      },
      limitations: ['Single asset, single window — not generalisable'],
      predictionComparison: {
        predictionSummary: 'Frozen prediction: stable-to-early degradation within 14 days',
        observedSummary: 'Observed: stable after inspection, no new evidence required',
        accuracy: 'as-predicted',
        notes: 'Prediction horizon fully covered by the observation window',
      },
    });

    const read = await alice.query(api.outcomes.get, { outcomeId });
    expect(read?.counterfactual?.isEstimate).toBe(true);
    expect(read?.counterfactual?.label).toBe('No-intervention baseline');
    expect(read?.limitations).toEqual(['Single asset, single window — not generalisable']);
    expect(read?.predictionComparison?.accuracy).toBe('as-predicted');
  });

  it('rejects a counterfactual that is not flagged as an estimate (AEG-ACC-030)', async () => {
    const { alice, assetId, decisionId } = await aliceDecision();
    const impostor = {
      label: 'Observed baseline',
      estimatedOutcome: 'Would have failed',
      method: 'claimed observation',
      isEstimate: false,
    } as unknown as {
      label: string;
      estimatedOutcome: string;
      method: string;
      isEstimate: true;
    };
    await expect(
      alice.mutation(api.outcomes.create, {
        assetId,
        decisionId,
        ...outcomeArgs,
        counterfactual: impostor,
      })
    ).rejects.toThrowError();
  });

  it('rejects empty counterfactual and limitation entries', async () => {
    const { alice, assetId, decisionId } = await aliceDecision();
    await expect(
      alice.mutation(api.outcomes.create, {
        assetId,
        decisionId,
        ...outcomeArgs,
        counterfactual: {
          label: '   ',
          estimatedOutcome: 'x',
          method: 'y',
          isEstimate: true,
        },
      })
    ).rejects.toThrowError(/counterfactual\.label/);
    await expect(
      alice.mutation(api.outcomes.create, {
        assetId,
        decisionId,
        ...outcomeArgs,
        limitations: ['ok', '  '],
      })
    ).rejects.toThrowError(/limitations\[1\]/);
  });

  it('keeps executed interventions without outcomes explicitly unresolved (AEG-ACC-031)', async () => {
    const { alice, organisationId, assetId, decisionId } = await aliceDecision();
    const interventionId = await alice.mutation(api.interventions.create, {
      assetId,
      decisionId,
      type: 'Inspect',
      status: 'completed',
      scheduledAt: 1_700_000_001_000,
      startedAt: 1_700_000_001_100,
      completedAt: 1_700_000_001_200,
    });

    let centre = await alice.query(api.outcomes.centre, { organisationId });
    expect(centre.stats.evaluated).toBe(0);
    expect(centre.stats.pending).toBe(1);
    expect(centre.pending[0]._id).toBe(interventionId);
    expect(centre.pending[0].assetName).toBe('Wind Turbine A');

    await alice.mutation(api.outcomes.create, {
      assetId,
      decisionId,
      interventionId,
      ...outcomeArgs,
    });

    centre = await alice.query(api.outcomes.centre, { organisationId });
    expect(centre.stats.evaluated).toBe(1);
    expect(centre.stats.pending).toBe(0);
    expect(centre.outcomes[0].assetName).toBe('Wind Turbine A');
    expect(centre.outcomes[0].decisionDisposition).toBe('Select');
    expect(centre.outcomes[0].interventionType).toBe('Inspect');
  });

  it('lists outcomes by intervention and guards the centre behind membership', async () => {
    const { alice, bob, organisationId, assetId, decisionId } = await aliceDecision();
    const interventionId = await alice.mutation(api.interventions.create, {
      assetId,
      decisionId,
      type: 'Maintenance',
      status: 'completed',
      scheduledAt: 1_700_000_001_000,
      completedAt: 1_700_000_001_500,
      physicalEffects: 'Bearing cartridge replaced.',
    });
    const outcomeId = await alice.mutation(api.outcomes.create, {
      assetId,
      decisionId,
      interventionId,
      ...outcomeArgs,
    });

    const byIntervention = await alice.query(api.outcomes.listByIntervention, {
      interventionId,
    });
    expect(byIntervention.map((o) => o._id)).toEqual([outcomeId]);

    await bob.mutation(api.organizations.create, { name: 'Org B' });
    await expect(
      bob.query(api.outcomes.listByIntervention, { interventionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.outcomes.centre, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
