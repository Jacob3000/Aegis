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

const missionArgs = {
  name: 'Keep Fleet Available',
  objective: 'Sustain offshore generation above contract floor',
  priority: 'high' as const,
};

describe('missions', () => {
  it('creates, lists and reads a mission within the tenant', async () => {
    const { t, alice, organisationId } = await aliceOrg();
    const missionId = await alice.mutation(api.missions.create, {
      organisationId,
      ...missionArgs,
    });

    const list = await alice.query(api.missions.listByOrg, { organisationId });
    expect(list).toHaveLength(1);
    expect(list[0]._id).toBe(missionId);
    expect(list[0].status).toBe('active');
    expect(list[0].createdBy).toBe('user_alice');

    const read = await alice.query(api.missions.get, { missionId });
    expect(read?.name).toBe('Keep Fleet Available');

    const audits = await t.run(async (ctx) => {
      return await ctx.db.query('auditEvents').collect();
    });
    const missionAudits = audits.filter((a) => a.action === 'mission.create');
    expect(missionAudits).toHaveLength(1);
    expect(missionAudits[0].target).toBe(missionId);
  });

  it('rejects mission creation with an empty name', async () => {
    const { alice, organisationId } = await aliceOrg();
    await expect(
      alice.mutation(api.missions.create, { organisationId, ...missionArgs, name: '  ' })
    ).rejects.toThrowError(/name must be a non-empty string/);
  });

  it('rejects mission creation with a value outside the status enum (schema validation)', async () => {
    const { alice, organisationId } = await aliceOrg();
    await expect(
      alice.mutation(api.missions.create, {
        organisationId,
        ...missionArgs,
        priority: 'urgent' as never,
      })
    ).rejects.toThrow();
  });

  it('rejects decisionWindowDays <= 0', async () => {
    const { alice, organisationId } = await aliceOrg();
    await expect(
      alice.mutation(api.missions.create, {
        organisationId,
        ...missionArgs,
        decisionWindowDays: 0,
      })
    ).rejects.toThrowError(/decisionWindowDays must be greater than 0/);
  });

  it('enforces the tenant boundary for readers of another organisation', async () => {
    const { t, alice, bob, organisationId } = await aliceOrg();
    const missionId = await alice.mutation(api.missions.create, {
      organisationId,
      ...missionArgs,
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.missions.listByOrg, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.missions.get, { missionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(t.query(api.missions.get, { missionId })).rejects.toThrowError(/Not authenticated/);
  });
});
