import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';
import { modules } from './test.setup';

async function setup(role: 'admin' | 'viewer' | 'operator' = 'admin') {
  const t = convexTest(schema, modules);
  const user = t.withIdentity({ subject: `user_${role}` });
  const organisationId = await user.mutation(api.organizations.create, { name: 'Session Org' });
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

describe('Scenario Lab interactive sessions', () => {
  it('starts a running session at day zero', async () => {
    const { user, organisationId } = await setup('admin');
    const sessionId = await user.mutation(api.scenarioLab.startSession, {
      organisationId,
      scenarioId: 'SCENARIO_01',
      durationDays: 5,
    });
    const sessions = await user.query(api.scenarioLab.listSessions, { organisationId });
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ status: 'running', currentDay: 0, sessionVersion: 0 });
    expect(sessions[0]._id).toBe(sessionId);
  });

  it('advances one deterministic step and enforces optimistic concurrency', async () => {
    const { user, organisationId } = await setup('admin');
    const sessionId = await user.mutation(api.scenarioLab.startSession, {
      organisationId,
      scenarioId: 'SCENARIO_02',
      seed: 444,
      durationDays: 4,
    });

    const first = await user.mutation(api.scenarioLab.advanceSession, {
      sessionId,
      expectedVersion: 0,
    });
    expect(first).toMatchObject({ currentDay: 1, status: 'running', sessionVersion: 1 });

    await expect(
      user.mutation(api.scenarioLab.advanceSession, { sessionId, expectedVersion: 0 })
    ).rejects.toThrow(/changed since/i);

    const second = await user.mutation(api.scenarioLab.advanceSession, {
      sessionId,
      expectedVersion: 1,
    });
    expect(second.currentDay).toBe(2);
  });

  it('pauses, resumes and cancels with valid transitions only', async () => {
    const { user, organisationId } = await setup('admin');
    const sessionId = await user.mutation(api.scenarioLab.startSession, {
      organisationId,
      scenarioId: 'SCENARIO_03',
      durationDays: 10,
    });

    await user.mutation(api.scenarioLab.pauseSession, { sessionId });
    await expect(
      user.mutation(api.scenarioLab.advanceSession, { sessionId })
    ).rejects.toThrow(/paused/i);

    await user.mutation(api.scenarioLab.resumeSession, { sessionId });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId });

    await user.mutation(api.scenarioLab.cancelSession, { sessionId });
    await expect(
      user.mutation(api.scenarioLab.resumeSession, { sessionId })
    ).rejects.toThrow(/cancelled/i);
    await expect(
      user.mutation(api.scenarioLab.advanceSession, { sessionId })
    ).rejects.toThrow(/cancelled/i);
  });

  it('records a decision, applies a supported action, and replays it on advance', async () => {
    const { user, organisationId } = await setup('admin');
    const sessionId = await user.mutation(api.scenarioLab.startSession, {
      organisationId,
      scenarioId: 'SCENARIO_02',
      seed: 123,
      durationDays: 8,
    });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId });

    const decision = await user.mutation(api.scenarioLab.recordSessionDecision, {
      sessionId,
      action: 'schedule-maintenance',
      rationale: 'Degradation trend and uncertainty warrant planned maintenance.',
      decisionConfidence: 'Moderate',
    });
    expect(decision.status).toBe('awaiting_decision');

    const applied = await user.mutation(api.scenarioLab.applySessionAction, {
      sessionId,
      action: 'schedule-maintenance',
      decisionId: decision.decisionId,
    });
    expect(applied).toMatchObject({ status: 'running', applyAtDay: 2 });

    const detail = await user.query(api.scenarioLab.sessionDetail, { sessionId });
    expect(detail.session.actions).toHaveLength(1);
    expect(detail.decisions).toHaveLength(1);
    expect(detail.decisions[0].aegisRecommendation).toMatchObject({ provenance: 'simulated' });
    expect(typeof detail.decisions[0].agreesWithAegis).toBe('boolean');
    expect(detail.actions).toHaveLength(1);
    expect(detail.actions[0]).toMatchObject({ action: 'schedule-maintenance', applyAtDay: 2 });
    expect(detail.assessments).toHaveLength(1);
    expect(detail.latestAssessment).toMatchObject({ day: 1, provenance: 'simulated' });

    const next = await user.mutation(api.scenarioLab.advanceSession, { sessionId });
    expect(next.currentDay).toBe(2);
    expect(next.timelinePoint).toBeTruthy();
    expect(next.assessment).toMatchObject({ day: 2, provenance: 'simulated' });
  });

  it('applies reduce-load and shut-down as persistent directives', async () => {
    const { user, organisationId } = await setup('admin');
    const sessionId = await user.mutation(api.scenarioLab.startSession, {
      organisationId,
      scenarioId: 'SCENARIO_02',
      seed: 321,
      durationDays: 6,
    });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId });

    const reduceDecision = await user.mutation(api.scenarioLab.recordSessionDecision, {
      sessionId,
      action: 'reduce-load',
      rationale: 'Curtail load to slow degradation while keeping the asset online.',
    });
    const reduced = await user.mutation(api.scenarioLab.applySessionAction, {
      sessionId,
      action: 'reduce-load',
      decisionId: reduceDecision.decisionId,
    });
    expect(reduced).toMatchObject({ status: 'running', applyAtDay: 2 });

    await user.mutation(api.scenarioLab.advanceSession, { sessionId });
    const shutdownDecision = await user.mutation(api.scenarioLab.recordSessionDecision, {
      sessionId,
      action: 'shut-down',
      rationale: 'Take the asset offline to eliminate further load-driven degradation.',
    });
    await user.mutation(api.scenarioLab.applySessionAction, {
      sessionId,
      action: 'shut-down',
      decisionId: shutdownDecision.decisionId,
    });

    const detail = await user.query(api.scenarioLab.sessionDetail, { sessionId });
    expect(detail.actions.map((row) => row.effect)).toEqual(['reduce-load', 'shut-down']);
    expect(detail.session.actions.map((row) => row.effect)).toEqual(['reduce-load', 'shut-down']);

    const next = await user.mutation(api.scenarioLab.advanceSession, { sessionId });
    expect(next.currentDay).toBe(3);
    expect(JSON.stringify(next.assessment)).not.toContain('groundTruth');
  });

  it('rejects unsupported actions and overly short rationales', async () => {
    const { user, organisationId } = await setup('admin');
    const sessionId = await user.mutation(api.scenarioLab.startSession, {
      organisationId,
      scenarioId: 'SCENARIO_02',
      durationDays: 5,
    });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId });

    await expect(
      user.mutation(api.scenarioLab.recordSessionDecision, {
        sessionId,
        action: 'other',
        rationale: 'This action has no modelled simulator effect yet.',
      })
    ).rejects.toThrow(/not supported/i);

    await expect(
      user.mutation(api.scenarioLab.recordSessionDecision, {
        sessionId,
        action: 'inspect',
        rationale: 'short',
      })
    ).rejects.toThrow(/between 10 and 2,000/i);
  });

  it('completes a session without persisting GroundTruth', async () => {
    const { user, organisationId } = await setup('admin');
    const sessionId = await user.mutation(api.scenarioLab.startSession, {
      organisationId,
      scenarioId: 'SCENARIO_01',
      seed: 77,
      durationDays: 2,
    });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId });
    const done = await user.mutation(api.scenarioLab.advanceSession, { sessionId });
    expect(done.status).toBe('completed');

    const sessions = await user.query(api.scenarioLab.listSessions, { organisationId });
    expect(sessions[0].status).toBe('completed');
    expect(sessions[0].result?.timeline).toHaveLength(2);
    expect(sessions[0].result?.assessment).toBeTruthy();
    expect(JSON.stringify(sessions[0])).not.toContain('groundTruth');

    const detail = await user.query(api.scenarioLab.sessionDetail, { sessionId });
    expect(detail.assessments).toHaveLength(2);
    expect(JSON.stringify(detail.assessments)).not.toContain('groundTruth');
    await expect(
      user.mutation(api.scenarioLab.advanceSession, { sessionId })
    ).rejects.toThrow(/completed/i);
  });

  it('keeps execution authority role-bound', async () => {
    const { user, organisationId } = await setup('viewer');
    await expect(
      user.mutation(api.scenarioLab.startSession, {
        organisationId,
        scenarioId: 'SCENARIO_01',
      })
    ).rejects.toThrow(/cannot start scenarios/i);

    const sessions = await user.query(api.scenarioLab.listSessions, { organisationId });
    expect(sessions).toHaveLength(0);
  });

  it('evaluates recorded decisions without exposing GroundTruth to operator detail', async () => {
    const { user, organisationId } = await setup('admin');
    const sessionId = await user.mutation(api.scenarioLab.startSession, {
      organisationId,
      scenarioId: 'SCENARIO_02',
      seed: 222,
      durationDays: 6,
    });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId });
    await user.mutation(api.scenarioLab.recordSessionDecision, {
      sessionId,
      action: 'inspect',
      rationale: 'Evidence is conflicting enough to justify a targeted inspection.',
    });
    await user.mutation(api.scenarioLab.applySessionAction, {
      sessionId,
      action: 'inspect',
    });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId });

    const result = await user.mutation(api.scenarioLab.evaluateSession, { sessionId });
    expect(result.evaluation.numberOfDecisions).toBe(1);
    expect(result.evaluation.results.metrics.decision.totalDecisions).toBe(1);
    expect(result.evaluation.results.metrics.state.validSamples).toBeGreaterThan(0);

    const stored = await user.query(api.scenarioLab.sessionEvaluation, { sessionId });
    expect(stored?.evaluationId).toBe(result.evaluation.evaluationId);
    expect(stored?.payload?.results?.metrics?.state).toBeTruthy();

    const detail = await user.query(api.scenarioLab.sessionDetail, { sessionId });
    expect(JSON.stringify(detail)).not.toContain('groundTruth');
    expect(JSON.stringify(detail)).not.toContain('trueDegradation');
  });

  it('compares sessions, persists results and flags configuration mismatches', async () => {
    const { user, organisationId } = await setup('admin');
    const runSession = async (seed: number, scenarioId = 'SCENARIO_02', days = 3) => {
      const sessionId = await user.mutation(api.scenarioLab.startSession, {
        organisationId,
        scenarioId,
        seed,
        durationDays: days,
      });
      for (let day = 0; day < days; day += 1) {
        await user.mutation(api.scenarioLab.advanceSession, { sessionId });
      }
      await user.mutation(api.scenarioLab.evaluateSession, { sessionId });
      return sessionId;
    };

    const first = await runSession(900);
    const second = await runSession(900);
    const matched = await user.mutation(api.scenarioLab.compareSessions, {
      organisationId,
      sessionIds: [first, second],
    });
    expect(matched.status).toBe('matched');
    expect(matched.mismatches).toEqual([]);
    expect(matched.sessions[0].metrics).toEqual(matched.sessions[1].metrics);

    const third = await runSession(901);
    const mismatched = await user.mutation(api.scenarioLab.compareSessions, {
      organisationId,
      sessionIds: [first, third],
    });
    expect(mismatched.status).toBe('mismatched');
    expect(mismatched.mismatches).toContain('seed');

    await expect(
      user.mutation(api.scenarioLab.compareSessions, {
        organisationId,
        sessionIds: [first, first],
      })
    ).rejects.toThrow(/exactly two/i);

    const comparisons = await user.query(api.scenarioLab.listComparisons, { organisationId });
    expect(comparisons).toHaveLength(2);
    expect(comparisons[0].status).toBe('mismatched');
  });

});
