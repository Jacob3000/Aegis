import { convexTest } from 'convex-test';
import { describe, expect, it } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';
import { modules } from './test.setup';
import { defaultSimulationConfig } from '../../../packages/core/src/simulation/models';

async function setup(role: 'admin' | 'engineer' | 'researcher' | 'viewer' = 'admin') {
  const t = convexTest(schema, modules);
  const user = t.withIdentity({ subject: `user_${role}` });
  const organisationId = await user.mutation(api.organizations.create, { name: 'Authoring Org' });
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

function draftArgs(
  organisationId: Awaited<ReturnType<typeof setup>>['organisationId'],
  overrides: Record<string, unknown> = {}
) {
  return {
    organisationId,
    scenarioId: 'AUTHORED_BEARING_01',
    scenarioVersion: '1.0.0',
    name: 'Authored bearing wear',
    description: 'Data-driven gradual degradation authored without engine changes.',
    type: 'Gradual Degradation',
    assetId: 'ast-sim-001',
    durationDays: 20,
    seed: 9090,
    decisionWindowDays: 10,
    configuration: {
      ...defaultSimulationConfig,
      initialDegradation: 0.08,
      baseLoad: 82,
      noiseLevels: { ...defaultSimulationConfig.noiseLevels },
    },
    supportedActions: ['continue-operating', 'inspect', 'schedule-maintenance', 'reduce-load'],
    category: 'degradation',
    tags: ['bearing', 'authored'],
    ...overrides,
  };
}

describe('Scenario authoring', () => {
  it('publishes an immutable definition and runs it through the session engine', async () => {
    const { user, organisationId } = await setup();
    const definitionId = await user.mutation(api.scenarioAuthoring.createDraft, draftArgs(organisationId));

    const drafts = await user.query(api.scenarioAuthoring.listDefinitions, { organisationId });
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({ status: 'draft', scenarioVersion: '1.0.0' });
    expect(drafts[0].configuration).not.toHaveProperty('groundTruth');

    await user.mutation(api.scenarioAuthoring.publish, { definitionId });

    const library = await user.query(api.scenarioLab.library, { organisationId });
    const authored = library.find((entry) => entry.scenarioId === 'AUTHORED_BEARING_01');
    expect(authored).toMatchObject({
      source: 'authored',
      scenarioVersion: '1.0.0',
      supportedActions: ['continue-operating', 'inspect', 'schedule-maintenance', 'reduce-load'],
    });

    const sessionId = await user.mutation(api.scenarioLab.startSession, {
      organisationId,
      scenarioId: 'AUTHORED_BEARING_01',
      scenarioVersion: '1.0.0',
      durationDays: 5,
    });
    const detail = await user.query(api.scenarioLab.sessionDetail, { sessionId });
    expect(detail.session).toMatchObject({
      scenarioId: 'AUTHORED_BEARING_01',
      scenarioName: 'Authored bearing wear',
      seed: 9090,
      durationDays: 5,
    });
    expect(detail.session.scenarioSnapshot.configuration).toMatchObject({
      scenarioId: 'AUTHORED_BEARING_01',
      seed: 9090,
      simulationDuration: 5,
    });
    expect(JSON.stringify(detail.session)).not.toContain('groundTruth');

    await user.mutation(api.scenarioLab.advanceSession, { sessionId, expectedVersion: 0 });
    const advanced = await user.query(api.scenarioLab.sessionDetail, { sessionId });
    expect(advanced.session.currentDay).toBe(1);
    expect(advanced.session.status).toBe('running');
  });

  it('versions immutably: publishing a new version archives the previous one', async () => {
    const { user, organisationId } = await setup();
    const v1 = await user.mutation(api.scenarioAuthoring.createDraft, draftArgs(organisationId));
    await user.mutation(api.scenarioAuthoring.publish, { definitionId: v1 });

    const updateArgs = draftArgs(organisationId, { name: 'Edited after publish' });
    delete (updateArgs as { organisationId?: unknown }).organisationId;
    await expect(
      user.mutation(api.scenarioAuthoring.updateDraft, {
        ...updateArgs,
        definitionId: v1,
      })
    ).rejects.toThrow(/only drafts can be edited/);

    const v2 = await user.mutation(
      api.scenarioAuthoring.createDraft,
      draftArgs(organisationId, { scenarioVersion: '1.1.0', name: 'Authored bearing wear v2' })
    );
    await user.mutation(api.scenarioAuthoring.publish, { definitionId: v2 });

    const definitions = await user.query(api.scenarioAuthoring.listDefinitions, { organisationId });
    expect(definitions.find((row) => row._id === v1)?.status).toBe('archived');
    expect(definitions.find((row) => row._id === v2)?.status).toBe('published');

    const library = await user.query(api.scenarioLab.library, { organisationId });
    expect(
      library.filter((entry) => entry.scenarioId === 'AUTHORED_BEARING_01')
    ).toHaveLength(1);

    await user.mutation(api.scenarioAuthoring.archive, { definitionId: v2 });
    const afterArchive = await user.query(api.scenarioLab.library, { organisationId });
    expect(afterArchive).toHaveLength(8);
    await expect(
      user.mutation(api.scenarioLab.startSession, {
        organisationId,
        scenarioId: 'AUTHORED_BEARING_01',
      })
    ).rejects.toThrow(/Unknown Scenario Lab scenario/);
  });

  it('rejects duplicate versions, reserved ids and unsupported action capabilities', async () => {
    const { user, organisationId } = await setup();
    await user.mutation(api.scenarioAuthoring.createDraft, draftArgs(organisationId));

    await expect(
      user.mutation(api.scenarioAuthoring.createDraft, draftArgs(organisationId))
    ).rejects.toThrow(/already exists/);
    await expect(
      user.mutation(
        api.scenarioAuthoring.createDraft,
        draftArgs(organisationId, { scenarioId: 'SCENARIO_01', scenarioVersion: '9.9.9' })
      )
    ).rejects.toThrow(/reserved by the seeded library/);
    await expect(
      user.mutation(
        api.scenarioAuthoring.createDraft,
        draftArgs(organisationId, {
          scenarioId: 'AUTHORED_BAD_ACTION',
          supportedActions: ['inspect', 'other'],
        })
      )
    ).rejects.toThrow(/not supported by the deterministic simulator/);
    await expect(
      user.mutation(
        api.scenarioAuthoring.createDraft,
        draftArgs(organisationId, {
          scenarioId: 'AUTHORED_BAD_TIME',
          durationDays: 5,
          decisionWindowDays: 6,
        })
      )
    ).rejects.toThrow(/decisionWindowDays/);
  });

  it('restricts authoring to admin, engineer and researcher roles', async () => {
    const { user, organisationId } = await setup('viewer');
    await expect(
      user.mutation(api.scenarioAuthoring.createDraft, draftArgs(organisationId))
    ).rejects.toThrow(/cannot author scenario definitions/);

    const engineer = await setup('engineer');
    await expect(
      engineer.user.mutation(api.scenarioAuthoring.createDraft, draftArgs(engineer.organisationId))
    ).resolves.toBeDefined();
  });

  it('records audited authoring transitions and never auto-creates a model promotion', async () => {
    const { t, user, organisationId } = await setup();
    const definitionId = await user.mutation(api.scenarioAuthoring.createDraft, draftArgs(organisationId));
    await user.mutation(api.scenarioAuthoring.publish, { definitionId });

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.map((event) => event.action)).toEqual(
      expect.arrayContaining(['scenarioDefinition.create', 'scenarioDefinition.publish'])
    );
    const models = await t.run(async (ctx) => await ctx.db.query('modelVersions').collect());
    expect(models).toHaveLength(0);
  });

  it('exports a completed session with Simulation provenance and no GroundTruth labels', async () => {
    const { t, user, organisationId } = await setup();
    const definitionId = await user.mutation(api.scenarioAuthoring.createDraft, draftArgs(organisationId));
    await user.mutation(api.scenarioAuthoring.publish, { definitionId });
    const sessionId = await user.mutation(api.scenarioLab.startSession, {
      organisationId,
      scenarioId: 'AUTHORED_BEARING_01',
      durationDays: 2,
    });
    await expect(
      user.mutation(api.scenarioDatasets.createFromSession, {
        organisationId,
        sessionId,
        name: 'Premature export',
        schemaVersion: 'sim-v1',
        labelDefinition: 'Estimated degradation at each simulated day',
        dataRole: 'training',
      })
    ).rejects.toThrow(/Only completed scenario sessions/);

    await user.mutation(api.scenarioLab.advanceSession, { sessionId, expectedVersion: 0 });
    await user.mutation(api.scenarioLab.advanceSession, { sessionId, expectedVersion: 1 });

    const datasetVersionId = await user.mutation(api.scenarioDatasets.createFromSession, {
      organisationId,
      sessionId,
      name: 'Scenario Lab authored bearing export',
      schemaVersion: 'sim-v1',
      labelDefinition: 'Estimated degradation at each simulated day',
      dataRole: 'training',
    });
    const dataset = await user.query(api.datasetVersions.get, { datasetVersionId });
    expect(dataset?.dataRole).toBe('training');
    expect(dataset?.sourceRecords).toHaveLength(2);
    expect(dataset?.manifest).toMatchObject({
      sourceDomain: 'Simulation',
      rowCount: 2,
    });
    expect(dataset?.manifest?.sourceVersions).toEqual(
      expect.arrayContaining([
        'scenario:AUTHORED_BEARING_01@1.0.0',
        `session:${sessionId}`,
      ])
    );
    expect(JSON.stringify(dataset)).not.toContain('groundTruth');
    expect(dataset?.manifest?.limitations?.join(' ')).toMatch(/not ground-truth|GroundTruth/);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.map((event) => event.action)).toContain('scenarioSession.exportDataset');
  });
});
