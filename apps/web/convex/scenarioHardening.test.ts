import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';
import { api } from './_generated/api';
import * as scenarioLabModule from './scenarioLab';
import * as scenarioAuthoringModule from './scenarioAuthoring';
import schema from './schema';
import { modules } from './test.setup';
import { defaultSimulationConfig } from '../../../packages/core/src/simulation/models';

async function setup(role: 'admin' | 'engineer' | 'researcher' | 'viewer' = 'admin') {
  const t = convexTest(schema, modules);
  const user = t.withIdentity({ subject: `user_${role}` });
  const organisationId = await user.mutation(api.organizations.create, { name: 'Hardening Org' });
  await t.run(async (ctx) => {
    const membership = await ctx.db
      .query('memberships')
      .withIndex('by_user_org', (q) =>
        q.eq('userId', `user_${role}`).eq('organisationId', organisationId)
      )
      .unique();
    if (!membership) throw new Error('Expected seed membership');
    await ctx.db.patch(membership._id, { role });
  });
  return { t, user, organisationId };
}

function draftArgs(organisationId: Awaited<ReturnType<typeof setup>>['organisationId'], index: number) {
  return {
    organisationId,
    scenarioId: `HARDENING_${index}`,
    scenarioVersion: '1.0.0',
    name: `Hardening scenario ${index}`,
    description: 'Pagination and tenant isolation fixture authored from supported primitives.',
    type: 'Gradual Degradation',
    assetId: 'ast-sim-001',
    durationDays: 10,
    seed: 1000 + index,
    configuration: {
      ...defaultSimulationConfig,
      noiseLevels: { ...defaultSimulationConfig.noiseLevels },
    },
    supportedActions: ['continue-operating', 'inspect'],
  };
}

describe('Scenario Lab hardening', () => {
  it('paginates session and definition histories with stable cursors', async () => {
    const { user, organisationId } = await setup();
    for (let index = 0; index < 5; index += 1) {
      await user.mutation(api.scenarioLab.startSession, {
        organisationId,
        scenarioId: 'SCENARIO_02',
        seed: 100 + index,
        durationDays: 4,
      });
    }
    for (let index = 0; index < 3; index += 1) {
      await user.mutation(api.scenarioAuthoring.createDraft, draftArgs(organisationId, index));
    }

    const seen = new Set<string>();
    let cursor: string | null = null;
    let pages = 0;
    for (;;) {
      const result: {
        page: Array<{ _id: string }>;
        isDone: boolean;
        continueCursor: string;
      } = await user.query(api.scenarioLab.listSessionsPage, {
        organisationId,
        paginationOpts: { numItems: 2, cursor },
      });
      pages += 1;
      expect(result.page.length).toBeLessThanOrEqual(2);
      for (const session of result.page) {
        expect(seen.has(session._id)).toBe(false);
        seen.add(session._id);
      }
      if (result.isDone) break;
      cursor = result.continueCursor;
      expect(pages).toBeLessThan(10);
    }
    expect(seen.size).toBe(5);
    expect(pages).toBe(3);

    const completed = await user.query(api.scenarioLab.listSessionsPage, {
      organisationId,
      status: 'completed',
      paginationOpts: { numItems: 20, cursor: null },
    });
    expect(completed.page).toHaveLength(0);

    const definitions = await user.query(api.scenarioAuthoring.listDefinitionsPage, {
      organisationId,
      paginationOpts: { numItems: 20, cursor: null },
    });
    expect(definitions.page).toHaveLength(3);
    expect(definitions.isDone).toBe(true);
  });

  it('isolates sessions, definitions, evaluations and dataset exports by organisation', async () => {
    const { t, user, organisationId } = await setup();
    const bob = t.withIdentity({ subject: 'user_bob' });
    const otherOrg = await bob.mutation(api.organizations.create, { name: 'Other Org' });

    const definitionId = await user.mutation(
      api.scenarioAuthoring.createDraft,
      draftArgs(organisationId, 99)
    );
    await user.mutation(api.scenarioAuthoring.publish, { definitionId });
    const sessionId = await user.mutation(api.scenarioLab.startSession, {
      organisationId,
      scenarioId: 'HARDENING_99',
      durationDays: 2,
    });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId });

    await expect(bob.query(api.scenarioLab.sessionDetail, { sessionId })).rejects.toThrow(
      /Not a member/
    );
    await expect(
      bob.query(api.scenarioAuthoring.getDefinition, { definitionId })
    ).rejects.toThrow(/Not a member/);
    await expect(bob.query(api.scenarioLab.sessionEvaluation, { sessionId })).rejects.toThrow(
      /Not a member/
    );
    await expect(
      bob.mutation(api.scenarioDatasets.createFromSession, {
        organisationId: otherOrg,
        sessionId,
        name: 'Cross-tenant export',
        schemaVersion: 'sim-v1',
        labelDefinition: 'Estimated degradation per simulated day',
        dataRole: 'training',
      })
    ).rejects.toThrow(/different organisation/);

    const otherLibrary = await bob.query(api.scenarioLab.library, {
      organisationId: otherOrg,
    });
    expect(otherLibrary.some((entry) => entry.scenarioId === 'HARDENING_99')).toBe(false);
    expect(otherLibrary).toHaveLength(8);
  });

  it('emits audit coverage for every lifecycle, evaluation and comparison operation', async () => {
    const { t, user, organisationId } = await setup();
    const start = async (seed: number) =>
      await user.mutation(api.scenarioLab.startSession, {
        organisationId,
        scenarioId: 'SCENARIO_02',
        seed,
        durationDays: 2,
      });

    const first = await start(700);
    await user.mutation(api.scenarioLab.pauseSession, { sessionId: first });
    await user.mutation(api.scenarioLab.resumeSession, { sessionId: first });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId: first, expectedVersion: 2 });
    await user.mutation(api.scenarioLab.recordSessionDecision, {
      sessionId: first,
      action: 'inspect',
      rationale: 'Inspect the simulated bearing before the completion window closes.',
    });
    await user.mutation(api.scenarioLab.applySessionAction, {
      sessionId: first,
      action: 'inspect',
    });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId: first });
    await user.mutation(api.scenarioLab.evaluateSession, { sessionId: first });

    const second = await start(700);
    await user.mutation(api.scenarioLab.advanceSession, { sessionId: second });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId: second });
    await user.mutation(api.scenarioLab.evaluateSession, { sessionId: second });
    await user.mutation(api.scenarioLab.compareSessions, {
      organisationId,
      sessionIds: [first, second],
    });

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    const actions = new Set(audits.map((event) => event.action));
    for (const expected of [
      'scenarioSession.create',
      'scenarioSession.pause',
      'scenarioSession.resume',
      'scenarioSession.advance',
      'scenarioSession.decision',
      'scenarioSession.action',
      'scenarioSession.evaluate',
      'scenarioSession.compare',
    ]) {
      expect(actions).toContain(expected);
    }
  });

  it('exposes no destructive scenario or authoring exports (archive, never delete)', () => {
    const destructive = ['delete', 'remove', 'destroy', 'replace'];
    for (const exportName of Object.keys(scenarioLabModule)) {
      expect(destructive.some((word) => exportName.toLowerCase().includes(word))).toBe(false);
    }
    for (const exportName of Object.keys(scenarioAuthoringModule)) {
      expect(destructive.some((word) => exportName.toLowerCase().includes(word))).toBe(false);
    }
  });

  it('bounds each interactive request to exactly one simulated day', async () => {
    const { user, organisationId } = await setup();
    const sessionId = await user.mutation(api.scenarioLab.startSession, {
      organisationId,
      scenarioId: 'SCENARIO_02',
      seed: 5150,
      durationDays: 120,
    });
    const first = await user.mutation(api.scenarioLab.advanceSession, {
      sessionId,
      expectedVersion: 0,
    });
    expect(first).toMatchObject({ currentDay: 1, sessionVersion: 1, status: 'running' });
    const detail = await user.query(api.scenarioLab.sessionDetail, { sessionId });
    expect(detail.session.durationDays).toBe(120);
    expect(detail.session.currentDay).toBe(1);
    expect(detail.session.result).toBeUndefined();
  });
});
