import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';
import { modules } from './test.setup';
import { PREDEFINED_SCENARIOS } from '../../../packages/core/src/experiment/scenarioLibrary';
import { ExperimentRunner } from '../../../packages/core/src/experiment/runner';

async function setupExecution(role: 'admin' | 'viewer' | 'operator' = 'admin') {
  const t = convexTest(schema, modules);
  const user = t.withIdentity({ subject: `user_${role}` });
  const organisationId = await user.mutation(api.organizations.create, { name: 'Scenario Org' });
  await t.run(async (ctx) => {
    const membership = await ctx.db
      .query('memberships')
      .withIndex('by_user_org', (q) => q.eq('userId', `user_${role}`).eq('organisationId', organisationId))
      .unique();
    if (!membership) throw new Error('Expected seed membership');
    await ctx.db.patch(membership._id, { role });
  });
  const executionId = await t.run(async (ctx) =>
    await ctx.db.insert('scenarioExecutions', {
      organisationId,
      scenarioId: 'SCENARIO_01',
      scenarioVersion: 'scenario-v0.1',
      scenarioName: 'Healthy Stable Asset',
      scenarioType: 'Healthy Stable',
      seed: 1001,
      durationDays: 5,
      configurationSnapshot: {},
      configurationHash: 'h-test',
      engineVersion: 'test',
      modelVersions: ['test'],
      provenance: 'simulated',
      status: 'completed',
      startedAt: 1,
      completedAt: 2,
      createdAt: 2,
      createdBy: `user_${role}`,
    })
  );
  return { t, user, organisationId, executionId };
}

describe('Scenario Lab', () => {
  it('makes viewing broad but keeps execution authority role-bound', async () => {
    const { user, organisationId } = await setupExecution('viewer');
    await expect(user.query(api.scenarioLab.library, { organisationId })).resolves.toHaveLength(8);
    await expect(user.query(api.scenarioLab.access, { organisationId })).resolves.toMatchObject({
      canRun: false,
      canRecordDecision: false,
    });
  });

  it('records an additive human decision without changing the execution', async () => {
    const { user, organisationId, executionId } = await setupExecution('operator');
    await user.mutation(api.scenarioLab.recordDecision, {
      executionId,
      posture: 'inspect',
      rationale: 'The simulated trend and uncertainty warrant an inspection before action.',
    });
    const decisions = await user.query(api.scenarioLab.decisionsForExecution, { executionId });
    const executions = await user.query(api.scenarioLab.list, { organisationId });
    expect(decisions).toHaveLength(1);
    expect(decisions[0].posture).toBe('inspect');
    expect(executions[0].configurationHash).toBe('h-test');
  });

  it('produces deterministic, ground-truth-free operator timelines', () => {
    const scenario = { ...PREDEFINED_SCENARIOS[0], durationDays: 8 };
    const first = new ExperimentRunner().runExperiment(scenario, 444);
    const second = new ExperimentRunner().runExperiment(scenario, 444);
    expect(first.operatorTimeline).toEqual(second.operatorTimeline);
    expect(first.operatorTimeline).toHaveLength(8);
    expect(JSON.stringify(first.operatorTimeline)).not.toContain('groundTruth');
    expect(JSON.stringify(first.operatorTimeline)).not.toContain('finalGroundTruth');
  });
});
