import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import { api } from './_generated/api';
import * as decisionsModule from './decisions';
import schema from './schema';
import { modules } from './test.setup';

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
  return { t, alice, bob, organisationId, assetId };
}

const CONTEXT_SNAPSHOT = {
  policyVersion: 'aegis-adaptive-v0.1',
  urgencyBand: 'high',
  evidenceSnapshot: [{ id: 'ev-1', value: '0.48 mm/s' }],
  stateSnapshot: { degradation: 0.32, condition: 'Early degradation' },
};

const decisionArgs = {
  disposition: 'Select' as const,
  selectedAlternativeId: 'alt-schedule-inspection',
  rationale: 'Rising vibration trend with correlated inspection evidence.',
  contextSnapshot: CONTEXT_SNAPSHOT,
  decidedAt: 1_700_000_000_000,
  decisionEngineVersion: 'decision-v0.1',
};

describe('decisions (write-once snapshots)', () => {
  it('exposes only create/list/get — no update, replace or delete export', () => {
    const exports = Object.keys(decisionsModule).sort();
    expect(exports).toEqual(['create', 'get', 'listByAsset']);
  });

  it('creates a decision whose snapshot round-trips unchanged (invariant §3.6)', async () => {
    const { t, alice, organisationId, assetId } = await aliceContext();
    const decisionId = await alice.mutation(api.decisions.create, {
      assetId,
      ...decisionArgs,
    });

    const first = await alice.query(api.decisions.get, { decisionId });
    const second = await alice.query(api.decisions.get, { decisionId });
    expect(first).toEqual(second);
    expect(first?.contextSnapshot).toEqual(CONTEXT_SNAPSHOT);
    expect(first?.actorId).toBe('user_alice');
    expect(first?.organisationId).toBe(organisationId);

    const list = await alice.query(api.decisions.listByAsset, { assetId });
    expect(list).toHaveLength(1);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'decision.create')).toHaveLength(1);
  });

  it('keeps the decision snapshot untouched when later interventions and outcomes are recorded', async () => {
    const { alice, assetId } = await aliceContext();
    const decisionId = await alice.mutation(api.decisions.create, { assetId, ...decisionArgs });
    const interventionId = await alice.mutation(api.interventions.create, {
      assetId,
      decisionId,
      type: 'Inspect',
      status: 'scheduled',
      scheduledAt: 1_700_000_001_000,
    });
    await alice.mutation(api.outcomes.create, {
      assetId,
      decisionId,
      interventionId,
      observationWindowStart: 1_700_000_002_000,
      observationWindowEnd: 1_700_000_003_000,
      observedCondition: 'Stable',
      evaluationMethod: 'post-intervention review',
      outcomeQuality: 'medium',
      recordedAt: 1_700_000_004_000,
    });

    const after = await alice.query(api.decisions.get, { decisionId });
    expect(after?.contextSnapshot).toEqual(CONTEXT_SNAPSHOT);
    expect(after?.rationale).toBe(decisionArgs.rationale);
  });

  it('rejects a decision without a context snapshot or rationale', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.decisions.create, {
        assetId,
        ...decisionArgs,
        contextSnapshot: undefined as never,
      })
    ).rejects.toThrow();
    await expect(
      alice.mutation(api.decisions.create, { assetId, ...decisionArgs, rationale: '  ' })
    ).rejects.toThrowError(/rationale must be a non-empty string/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, assetId } = await aliceContext();
    const decisionId = await alice.mutation(api.decisions.create, { assetId, ...decisionArgs });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.decisions.listByAsset, { assetId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.decisions.get, { decisionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.decisions.create, { assetId, ...decisionArgs })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
