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
    const bobOrganisationId = await bob.mutation(api.organizations.create, { name: 'Org B2' });
    const bobCentre = await bob.query(api.interventions.centre, {
      organisationId: bobOrganisationId,
    });
    expect(bobCentre.total).toBe(0);
  });

  it('moves through the audited status state machine (AEG-REQ-041)', async () => {
    const { t, alice, assetId, decisionId } = await aliceDecision();
    const interventionId = await alice.mutation(api.interventions.create, {
      assetId,
      decisionId,
      type: 'Inspect',
      status: 'requested',
    });

    const at = 1_700_000_001_000;
    await alice.mutation(api.interventions.transition, {
      interventionId,
      status: 'scheduled',
      at,
      informationEffects: 'Crew slot booked for rope-access inspection.',
    });
    await alice.mutation(api.interventions.transition, {
      interventionId,
      status: 'in_progress',
      at: at + 1_000,
    });
    await alice.mutation(api.interventions.transition, {
      interventionId,
      status: 'completed',
      at: at + 2_000,
      informationEffects: 'Bearing condition confirmed; inspection evidence recorded.',
    });

    const done = await alice.query(api.interventions.get, { interventionId });
    expect(done?.status).toBe('completed');
    expect(done?.startedAt).toBe(at + 1_000);
    expect(done?.completedAt).toBe(at + 2_000);

    await expect(
      alice.mutation(api.interventions.transition, {
        interventionId,
        status: 'scheduled',
        at: at + 3_000,
      })
    ).rejects.toThrowError(/Invalid transition/);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'intervention.transition')).toHaveLength(3);
  });

  it('reaches failed and rejects starting before the scheduled time', async () => {
    const { alice, assetId, decisionId } = await aliceDecision();
    const interventionId = await alice.mutation(api.interventions.create, {
      assetId,
      decisionId,
      ...interventionArgs,
      scheduledAt: 1_700_000_010_000,
    });
    await expect(
      alice.mutation(api.interventions.transition, {
        interventionId,
        status: 'in_progress',
        at: 1_700_000_005_000,
      })
    ).rejects.toThrowError(/must not be earlier than scheduledAt/);

    await alice.mutation(api.interventions.transition, {
      interventionId,
      status: 'failed',
      at: 1_700_000_020_000,
      informationEffects: 'Crew transfer aborted by weather.',
    });
    const failed = await alice.query(api.interventions.get, { interventionId });
    expect(failed?.status).toBe('failed');
    await expect(
      alice.mutation(api.interventions.transition, {
        interventionId,
        status: 'in_progress',
        at: 1_700_000_030_000,
      })
    ).rejects.toThrowError(/Invalid transition/);
  });

  it('never lets monitoring or inspection carry physical effects (AEG-ACC-025/026)', async () => {
    const { alice, assetId, decisionId } = await aliceDecision();
    await expect(
      alice.mutation(api.interventions.create, {
        assetId,
        decisionId,
        type: 'Monitor',
        status: 'completed',
        startedAt: 1_700_000_001_000,
        completedAt: 1_700_000_002_000,
        physicalEffects: 'Condition improved.',
      })
    ).rejects.toThrowError(/monitoring and inspection never change physical condition/);

    const inspectId = await alice.mutation(api.interventions.create, {
      assetId,
      decisionId,
      type: 'Inspect',
      status: 'in_progress',
      startedAt: 1_700_000_001_000,
    });
    await expect(
      alice.mutation(api.interventions.transition, {
        interventionId: inspectId,
        status: 'completed',
        at: 1_700_000_002_000,
        physicalEffects: 'Bearing replaced.',
      })
    ).rejects.toThrowError(/monitoring and inspection never change physical condition/);
  });

  it('requires physical effects when maintenance completes (AEG-ACC-027) and labels downtime (AEG-REQ-045)', async () => {
    const { alice, assetId, decisionId } = await aliceDecision();
    const maintenanceId = await alice.mutation(api.interventions.create, {
      assetId,
      decisionId,
      type: 'Maintenance',
      status: 'in_progress',
      startedAt: 1_700_000_001_000,
    });
    await expect(
      alice.mutation(api.interventions.transition, {
        interventionId: maintenanceId,
        status: 'completed',
        at: 1_700_000_002_000,
        downtimeDays: 1,
        downtimeKind: 'actual',
      })
    ).rejects.toThrowError(/must record its physical effects/);

    await alice.mutation(api.interventions.transition, {
      interventionId: maintenanceId,
      status: 'completed',
      at: 1_700_000_002_000,
      physicalEffects: 'Gearbox oil change and filter replacement completed.',
      downtimeDays: 1,
      downtimeKind: 'actual',
    });
    const done = await alice.query(api.interventions.get, { interventionId: maintenanceId });
    expect(done?.physicalEffects).toMatch(/Gearbox oil change/);
    expect(done?.downtimeKind).toBe('actual');

    await expect(
      alice.mutation(api.interventions.create, {
        assetId,
        decisionId,
        type: 'Monitor',
        status: 'scheduled',
        scheduledAt: 1_700_000_001_000,
        downtimeKind: 'actual',
      })
    ).rejects.toThrowError(/downtimeKind requires downtimeDays/);
  });

  it('lists the organisation centre with joins and disposition counts', async () => {
    const { alice, bob, organisationId, assetId, decisionId } = await aliceDecision();
    await alice.mutation(api.interventions.create, {
      assetId,
      decisionId,
      ...interventionArgs,
    });

    const centre = await alice.query(api.interventions.centre, { organisationId });
    expect(centre.total).toBe(1);
    expect(centre.counts.scheduled).toBe(1);
    expect(centre.interventions[0].assetName).toBe('Wind Turbine A');
    expect(centre.interventions[0].decisionDisposition).toBe('Select');
    expect(centre.interventions[0].inspectionCount).toBe(0);

    await bob.mutation(api.organizations.create, { name: 'Org B' });
    await expect(
      bob.query(api.interventions.centre, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
