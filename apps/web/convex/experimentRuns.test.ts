import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import { api } from './_generated/api';
import * as experimentRunsModule from './experimentRuns';
import schema from './schema';
import { modules } from './test.setup';

function setup() {
  const t = convexTest(schema, modules);
  const alice = t.withIdentity({ subject: 'user_alice' });
  const bob = t.withIdentity({ subject: 'user_bob' });
  return { t, alice, bob };
}

async function aliceExperiment() {
  const { t, alice, bob } = setup();
  const organisationId = await alice.mutation(api.organizations.create, { name: 'Org A' });
  const experimentId = await alice.mutation(api.experiments.create, {
    organisationId,
    name: 'Experiment A baseline',
    objective: 'Reproduce the archived Experiment A matrix',
    scenarioVersion: 'scenario-v0.1',
    seedSet: [1, 2],
    policyVersions: ['aegis-adaptive-v0.1'],
    modelVersions: [],
    configuration: { matrix: 'urgency × epistemic' },
  });
  return { t, alice, bob, organisationId, experimentId };
}

const runArgs = {
  seed: 1,
  scenario: { scenarioId: 'SCENARIO_01', durationDays: 100 },
  policyVersion: 'aegis-adaptive-v0.1',
  configurationHash: 'sha256:abc123',
  integrityStatus: 'verified' as const,
  completedAt: 1_700_000_100_000,
};

describe('experimentRuns (immutable execution records)', () => {
  it('exposes only create/list/get — no update, replace or delete export', () => {
    expect(Object.keys(experimentRunsModule).sort()).toEqual([
      'create',
      'get',
      'listByExperiment',
    ]);
  });

  it('creates a run whose results snapshot round-trips unchanged', async () => {
    const { t, alice, experimentId } = await aliceExperiment();
    const runId = await alice.mutation(api.experimentRuns.create, {
      experimentId,
      ...runArgs,
      metrics: { mae: 0.042, bias: 0.001 },
      results: { finalDegradation: 0.41 },
    });

    const first = await alice.query(api.experimentRuns.get, { runId });
    const second = await alice.query(api.experimentRuns.get, { runId });
    expect(first).toEqual(second);
    expect(first?.metrics).toEqual({ mae: 0.042, bias: 0.001 });
    expect(first?.configurationHash).toBe('sha256:abc123');
    expect(first?.integrityStatus).toBe('verified');

    const list = await alice.query(api.experimentRuns.listByExperiment, { experimentId });
    expect(list).toHaveLength(1);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'experimentRun.create')).toHaveLength(1);
  });

  it('rejects a run whose seed is outside the experiment seed set or has no configuration hash', async () => {
    const { alice, experimentId } = await aliceExperiment();
    await expect(
      alice.mutation(api.experimentRuns.create, { experimentId, ...runArgs, seed: 99 })
    ).rejects.toThrowError(/seed must belong to the experiment seedSet/);
    await expect(
      alice.mutation(api.experimentRuns.create, {
        experimentId,
        ...runArgs,
        configurationHash: ' ',
      })
    ).rejects.toThrowError(/configurationHash must be a non-empty string/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, experimentId } = await aliceExperiment();
    const runId = await alice.mutation(api.experimentRuns.create, {
      experimentId,
      ...runArgs,
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.experimentRuns.listByExperiment, { experimentId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(bob.query(api.experimentRuns.get, { runId })).rejects.toThrowError(
      /Not a member of this organisation/
    );
    await expect(
      bob.mutation(api.experimentRuns.create, { experimentId, ...runArgs })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
