import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import { api } from './_generated/api';
import * as experimentsModule from './experiments';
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

const experimentArgs = {
  name: 'Experiment A baseline',
  objective: 'Reproduce the archived Experiment A matrix',
  scenarioVersion: 'scenario-v0.1',
  seedSet: [1, 2, 3],
  policyVersions: ['aegis-adaptive-v0.1', 'aegis-stage4d-v0.1'],
  modelVersions: ['estimator-baseline-v0.1'],
  configuration: { matrix: 'urgency × epistemic' },
};

describe('experiments (write-once configurations)', () => {
  it('exposes only create/list/get/archive/markReady/centre/comparison/run — no update, replace or delete export', () => {
    expect(Object.keys(experimentsModule).sort()).toEqual([
      'archive',
      'centre',
      'comparison',
      'create',
      'get',
      'listByOrg',
      'markReady',
      'run',
    ]);
  });

  it('creates, lists and reads an experiment whose configuration round-trips unchanged', async () => {
    const { t, alice, organisationId } = await aliceOrg();
    const experimentId = await alice.mutation(api.experiments.create, {
      organisationId,
      ...experimentArgs,
    });

    const first = await alice.query(api.experiments.get, { experimentId });
    const second = await alice.query(api.experiments.get, { experimentId });
    expect(first).toEqual(second);
    expect(first?.seedSet).toEqual([1, 2, 3]);
    expect(first?.configuration).toEqual({ matrix: 'urgency × epistemic' });
    expect(first?.status).toBe('draft');

    const list = await alice.query(api.experiments.listByOrg, { organisationId });
    expect(list).toHaveLength(1);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'experiment.create')).toHaveLength(1);
  });

  it('rejects an empty seed set or policy set and non-integer seeds', async () => {
    const { alice, organisationId } = await aliceOrg();
    await expect(
      alice.mutation(api.experiments.create, { organisationId, ...experimentArgs, seedSet: [] })
    ).rejects.toThrowError(/seedSet must not be empty/);
    await expect(
      alice.mutation(api.experiments.create, {
        organisationId,
        ...experimentArgs,
        policyVersions: [],
      })
    ).rejects.toThrowError(/policyVersions must not be empty/);
    await expect(
      alice.mutation(api.experiments.create, {
        organisationId,
        ...experimentArgs,
        policyVersions: ['no-such-policy-v9.9'],
      })
    ).rejects.toThrowError(/Unknown policy version/);
    await expect(
      alice.mutation(api.experiments.create, {
        organisationId,
        ...experimentArgs,
        seedSet: [1.5],
      })
    ).rejects.toThrowError(/integer/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, organisationId } = await aliceOrg();
    const experimentId = await alice.mutation(api.experiments.create, {
      organisationId,
      ...experimentArgs,
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.experiments.listByOrg, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.experiments.get, { experimentId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.experiments.centre, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.experiments.comparison, { experimentId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.experiments.archive, { experimentId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.mutation(api.experiments.markReady, { experimentId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });

  it('moves draft → ready exactly once (forward-only status)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const experimentId = await alice.mutation(api.experiments.create, {
      organisationId,
      ...experimentArgs,
    });
    expect((await alice.query(api.experiments.get, { experimentId }))?.status).toBe('draft');
    await alice.mutation(api.experiments.markReady, { experimentId });
    expect((await alice.query(api.experiments.get, { experimentId }))?.status).toBe('ready');
    await expect(
      alice.mutation(api.experiments.markReady, { experimentId })
    ).rejects.toThrowError(/Only draft experiments/);
    await alice.mutation(api.experiments.archive, { experimentId });
    await expect(
      alice.mutation(api.experiments.markReady, { experimentId })
    ).rejects.toThrowError(/Only draft experiments/);
  });

  it('stores limitations with the configuration (AEG-REQ-056)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const experimentId = await alice.mutation(api.experiments.create, {
      organisationId,
      ...experimentArgs,
      limitations: ['Two seeds only — illustrative, not statistically powered'],
    });
    const read = await alice.query(api.experiments.get, { experimentId });
    expect(read?.limitations).toEqual([
      'Two seeds only — illustrative, not statistically powered',
    ]);
    await expect(
      alice.mutation(api.experiments.create, {
        organisationId,
        ...experimentArgs,
        limitations: ['ok', '  '],
      })
    ).rejects.toThrowError(/limitations\[1\]/);
  });

  it('archives one-way and refuses to archive twice (AEG-REQ-055 / AEG-ACC-034)', async () => {
    const { t, alice, organisationId } = await aliceOrg();
    const experimentId = await alice.mutation(api.experiments.create, {
      organisationId,
      ...experimentArgs,
      status: 'ready',
    });

    await alice.mutation(api.experiments.archive, { experimentId });
    const archived = await alice.query(api.experiments.get, { experimentId });
    expect(archived?.status).toBe('archived');
    await expect(
      alice.mutation(api.experiments.archive, { experimentId })
    ).rejects.toThrowError(/already archived/);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'experiment.archive')).toHaveLength(1);
  });

  it('refuses runs on archived experiments and outside the configured policy set (AEG-ACC-034 / AEG-REQ-054)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const experimentId = await alice.mutation(api.experiments.create, {
      organisationId,
      ...experimentArgs,
      status: 'ready',
    });
    // First run passes all guards.
    await alice.mutation(api.experimentRuns.create, {
      experimentId,
      seed: 1,
      scenario: { scenarioId: 'S' },
      policyVersion: 'aegis-adaptive-v0.1',
      configurationHash: 'h1',
      integrityStatus: 'verified',
      completedAt: 1_700_000_100_000,
    });
    await alice.mutation(api.experiments.archive, { experimentId });
    await expect(
      alice.mutation(api.experimentRuns.create, {
        experimentId,
        seed: 2,
        scenario: { scenarioId: 'S' },
        policyVersion: 'aegis-adaptive-v0.1',
        configurationHash: 'h2',
        integrityStatus: 'verified',
        completedAt: 1_700_000_100_000,
      })
    ).rejects.toThrowError(/immutable/);

    const unlisted = await alice.mutation(api.experiments.create, {
      organisationId,
      ...experimentArgs,
      status: 'ready',
    });
    await expect(
      alice.mutation(api.experimentRuns.create, {
        experimentId: unlisted,
        seed: 1,
        scenario: { scenarioId: 'S' },
        policyVersion: 'not-a-configured-policy',
        configurationHash: 'h1',
        integrityStatus: 'verified',
        completedAt: 1_700_000_100_000,
      })
    ).rejects.toThrowError(/experiment policyVersions/);
  });

  it('compares policies under equivalent conditions with sample size and spread (AEG-REQ-054/056, AEG-ACC-033)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const experimentId = await alice.mutation(api.experiments.create, {
      organisationId,
      ...experimentArgs,
      seedSet: [1, 2],
      policyVersions: ['aegis-adaptive-v0.1', 'aegis-stage4d-v0.1'],
      status: 'ready',
      limitations: ['Synthetic metrics for the comparison test'],
    });

    // Same configuration hash per seed across both policies → equivalent.
    for (const seed of [1, 2]) {
      for (const policyVersion of ['aegis-adaptive-v0.1', 'aegis-stage4d-v0.1']) {
        await alice.mutation(api.experimentRuns.create, {
          experimentId,
          seed,
          scenario: { scenarioId: 'S' },
          policyVersion,
          configurationHash: `hash-s${seed}`,
          integrityStatus: 'verified',
          completedAt: 1_700_000_100_000,
          metrics: { decisionCount: seed === 1 ? 4 : 6, failureDay: seed === 1 ? 40 : null },
        });
      }
    }

    const centre = await alice.query(api.experiments.centre, { organisationId });
    expect(centre[0].runCount).toBe(4);
    expect(centre[0].seedsCovered).toBe(2);
    expect(centre[0].policiesCovered).toBe(2);
    expect(centre[0].integrity.verified).toBe(4);

    const comparison = await alice.query(api.experiments.comparison, { experimentId });
    expect(comparison.runCount).toBe(4);
    expect(comparison.equivalentConditions.allEquivalent).toBe(true);
    expect(comparison.equivalentConditions.seeds.every((s) => s.equivalent)).toBe(true);
    expect(comparison.limitations).toEqual(['Synthetic metrics for the comparison test']);

    const adaptive = comparison.policies.find((p) => p.policyVersion === 'aegis-adaptive-v0.1');
    expect(adaptive?.sampleSize).toBe(2);
    const decisionCount = adaptive?.metrics.find((m) => m.key === 'decisionCount');
    expect(decisionCount).toMatchObject({ n: 2, mean: 5, min: 4, max: 6, range: 2 });
    // No aggregate score is produced — only per-metric statistics.
    expect(comparison.policies.every((p) => !('score' in p))).toBe(true);
  });

  it('flags mismatched configuration hashes as not equivalent (AEG-ACC-033)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const experimentId = await alice.mutation(api.experiments.create, {
      organisationId,
      ...experimentArgs,
      seedSet: [1],
      policyVersions: ['aegis-adaptive-v0.1', 'aegis-stage4d-v0.1'],
      status: 'ready',
    });
    await alice.mutation(api.experimentRuns.create, {
      experimentId,
      seed: 1,
      scenario: { scenarioId: 'S' },
      policyVersion: 'aegis-adaptive-v0.1',
      configurationHash: 'hash-a',
      integrityStatus: 'verified',
      completedAt: 1_700_000_100_000,
    });
    await alice.mutation(api.experimentRuns.create, {
      experimentId,
      seed: 1,
      scenario: { scenarioId: 'S' },
      policyVersion: 'aegis-stage4d-v0.1',
      configurationHash: 'hash-b',
      integrityStatus: 'verified',
      completedAt: 1_700_000_100_000,
    });

    const comparison = await alice.query(api.experiments.comparison, { experimentId });
    expect(comparison.equivalentConditions.allEquivalent).toBe(false);
    expect(comparison.equivalentConditions.seeds[0].equivalent).toBe(false);
  });

  it('runs an isolated experiment and records reproducible runs (AEG-REQ-052 / AEG-ACC-032)', async () => {
    const { t, alice, organisationId } = await aliceOrg();
    const experimentId = await alice.mutation(api.experiments.create, {
      organisationId,
      name: 'Tiny matched group',
      objective: 'Two policies, one seed, short horizon',
      scenarioVersion: 'scenario-v0.1',
      seedSet: [7],
      policyVersions: ['threshold-v0.1', 'reactive-v0.1'],
      modelVersions: [],
      configuration: { maxDays: 5 },
      status: 'ready',
    });

    const result = await alice.action(api.experiments.run, { experimentId });
    expect(result.created).toBe(2);
    expect(result.skipped).toBe(0);

    const experiment = await alice.query(api.experiments.get, { experimentId });
    expect(experiment?.status).toBe('completed');

    const runs = await alice.query(api.experimentRuns.listByExperiment, { experimentId });
    expect(runs).toHaveLength(2);
    // Identical configuration hash for both policies at the same seed.
    expect(new Set(runs.map((r) => r.configurationHash)).size).toBe(1);
    expect(runs.every((r) => r.integrityStatus === 'verified')).toBe(true);
    expect(runs.map((r) => r.policyVersion).sort()).toEqual(['reactive-v0.1', 'threshold-v0.1']);

    const comparison = await alice.query(api.experiments.comparison, { experimentId });
    expect(comparison.equivalentConditions.allEquivalent).toBe(true);
    expect(comparison.policies.map((p) => p.sampleSize)).toEqual([1, 1]);

    // Second run skips the existing pairs (runs stay immutable).
    const again = await alice.action(api.experiments.run, { experimentId });
    expect(again.created).toBe(0);
    expect(again.skipped).toBe(2);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'experiment.run')).toHaveLength(2);
  });
});
