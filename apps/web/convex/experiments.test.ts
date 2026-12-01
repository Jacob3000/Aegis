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
  it('exposes only create/list/get — no update, replace or delete export', () => {
    expect(Object.keys(experimentsModule).sort()).toEqual(['create', 'get', 'listByOrg']);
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
  });
});
