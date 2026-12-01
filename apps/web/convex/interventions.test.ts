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

const interventionArgs = {
  type: 'Inspect' as const,
  status: 'scheduled' as const,
  scheduledAt: 1_700_000_001_000,
};

describe('interventions', () => {
  it('creates, lists by asset and by decision, and reads back', async () => {
    const { t, alice, assetId, decisionId } = await aliceDecision();
    const interventionId = await alice.mutation(api.interventions.create, {
      assetId,
      decisionId,
      ...interventionArgs,
    });

    const byAsset = await alice.query(api.interventions.listByAsset, { assetId });
    expect(byAsset).toHaveLength(1);
    const byDecision = await alice.query(api.interventions.listByDecision, { decisionId });
    expect(byDecision.map((i) => i._id)).toEqual([interventionId]);

    const read = await alice.query(api.interventions.get, { interventionId });
    expect(read?.type).toBe('Inspect');

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'intervention.create')).toHaveLength(1);
  });

  it('rejects an intervention linked to a decision from a different asset', async () => {
    const { alice, organisationId, decisionId } = await aliceDecision();
    const otherAssetId = await alice.mutation(api.assets.create, {
      organisationId,
      name: 'Wind Turbine B',
      assetType: 'Wind Turbine',
      criticality: 'high',
      lifecycleStatus: 'operational',
      sourceType: 'Operational',
    });
    await expect(
      alice.mutation(api.interventions.create, {
        assetId: otherAssetId,
        decisionId,
        ...interventionArgs,
      })
    ).rejects.toThrowError(/Decision belongs to a different asset/);
  });

  it('rejects impossible timestamp ordering and negative cost', async () => {
    const { alice, assetId, decisionId } = await aliceDecision();
    await expect(
      alice.mutation(api.interventions.create, {
        assetId,
        decisionId,
        ...interventionArgs,
        startedAt: 1_700_000_000_500,
      })
    ).rejects.toThrowError(/startedAt must not be earlier than scheduledAt/);
    await expect(
      alice.mutation(api.interventions.create, {
        assetId,
        decisionId,
        ...interventionArgs,
        cost: -10,
      })
    ).rejects.toThrowError(/non-negative/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, assetId, decisionId } = await aliceDecision();
    const interventionId = await alice.mutation(api.interventions.create, {
      assetId,
      decisionId,
      ...interventionArgs,
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.interventions.listByAsset, { assetId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.interventions.get, { interventionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.interventions.listByDecision, { decisionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
