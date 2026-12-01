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
  const decisionId = await alice.mutation(api.decisions.create, {
    assetId,
    disposition: 'Select',
    rationale: 'Inspection requested to confirm the bearing condition.',
    contextSnapshot: { urgencyBand: 'high' },
    decidedAt: 1_700_000_000_000,
    decisionEngineVersion: 'decision-v0.1',
  });
  return { t, alice, bob, organisationId, assetId, decisionId };
}

const REQUESTED_AT = 1_700_000_000_000;

const inspectionArgs = {
  requestedAt: REQUESTED_AT,
  method: 'Ultrasonic bearing inspection',
  status: 'completed' as const,
};

describe('inspections', () => {
  it('creates, lists and reads an inspection within the tenant', async () => {
    const { t, alice, organisationId, assetId, decisionId } = await aliceContext();
    const inspectionId = await alice.mutation(api.inspections.create, {
      assetId,
      ...inspectionArgs,
      completedAt: REQUESTED_AT + 3_600_000,
      confidence: 0.85,
      uncertainty: 0.05,
      validityWindowDays: 30,
      decisionId,
    });

    const list = await alice.query(api.inspections.listByAsset, { assetId });
    expect(list).toHaveLength(1);
    expect(list[0]._id).toBe(inspectionId);
    expect(list[0].organisationId).toBe(organisationId);

    const read = await alice.query(api.inspections.get, { inspectionId });
    expect(read?.confidence).toBe(0.85);
    expect(read?.decisionId).toBe(decisionId);

    const audits = await t.run(async (ctx) => await ctx.db.query('auditEvents').collect());
    expect(audits.filter((a) => a.action === 'inspection.create')).toHaveLength(1);
  });

  it('records instrument, measurements, sensor verification and contradiction status (AEG-REQ-043)', async () => {
    const { alice, assetId, decisionId } = await aliceContext();
    const inspectionId = await alice.mutation(api.inspections.create, {
      assetId,
      ...inspectionArgs,
      completedAt: REQUESTED_AT + 3_600_000,
      instrument: 'Pocket UT-300',
      confidence: 0.9,
      measurements: [
        { channel: 'Vibration', value: 4.2, unit: 'mm/s', uncertainty: 0.3 },
        { channel: 'Temperature', value: null, unit: '°C' },
      ],
      sensorVerification: [
        { sensorType: 'Vibration', verifiedWorking: true, note: 'Calibrated 2026-11-01' },
      ],
      contradictionStatus: 'detected',
      decisionId,
    });

    const read = await alice.query(api.inspections.get, { inspectionId });
    expect(read?.instrument).toBe('Pocket UT-300');
    expect(read?.measurements).toHaveLength(2);
    expect(read?.measurements?.[0]).toEqual({
      channel: 'Vibration',
      value: 4.2,
      unit: 'mm/s',
      uncertainty: 0.3,
    });
    expect(read?.sensorVerification?.[0].verifiedWorking).toBe(true);
    expect(read?.contradictionStatus).toBe('detected');
  });

  it('rejects malformed measurements and verification records', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.inspections.create, {
        assetId,
        ...inspectionArgs,
        measurements: [{ channel: ' ', value: 1, unit: 'mm/s' }],
      })
    ).rejects.toThrowError(/measurements\[0\]\.channel must be a non-empty string/);
    await expect(
      alice.mutation(api.inspections.create, {
        assetId,
        ...inspectionArgs,
        measurements: [{ channel: 'Vibration', value: 1, unit: 'mm/s', uncertainty: -1 }],
      })
    ).rejects.toThrowError(/measurements\[0\]\.uncertainty must be a non-negative number/);
    await expect(
      alice.mutation(api.inspections.create, {
        assetId,
        ...inspectionArgs,
        sensorVerification: [{ sensorType: ' ', verifiedWorking: true }],
      })
    ).rejects.toThrowError(/sensorVerification\[0\]\.sensorType must be a non-empty string/);
  });

  it('keeps inspection links traceable to the same asset (AEG-ACC-028)', async () => {
    const { alice, organisationId, assetId } = await aliceContext();
    const otherAssetId = await alice.mutation(api.assets.create, {
      organisationId,
      name: 'Wind Turbine B',
      assetType: 'Wind Turbine',
      criticality: 'high',
      lifecycleStatus: 'operational',
      sourceType: 'Operational',
    });
    const otherDecisionId = await alice.mutation(api.decisions.create, {
      assetId: otherAssetId,
      disposition: 'Defer',
      rationale: 'Decision recorded against a different asset for mismatch testing.',
      contextSnapshot: {},
      decidedAt: 1_700_000_000_000,
      decisionEngineVersion: 'decision-v0.1',
    });

    await expect(
      alice.mutation(api.inspections.create, {
        assetId,
        ...inspectionArgs,
        decisionId: otherDecisionId,
      })
    ).rejects.toThrowError(/Decision belongs to a different asset/);

    const monitorDecisionId = await alice.mutation(api.decisions.create, {
      assetId,
      disposition: 'RequestInformation',
      rationale: 'Monitoring decision used to test inspection intervention linkage rules.',
      contextSnapshot: {},
      decidedAt: 1_700_000_000_100,
      decisionEngineVersion: 'decision-v0.1',
    });
    const monitorInterventionId = await alice.mutation(api.interventions.create, {
      assetId,
      decisionId: monitorDecisionId,
      type: 'Monitor',
      status: 'scheduled',
      scheduledAt: REQUESTED_AT,
    });
    await expect(
      alice.mutation(api.inspections.create, {
        assetId,
        ...inspectionArgs,
        interventionId: monitorInterventionId,
      })
    ).rejects.toThrowError(/Inspections link to Inspect interventions only/);
  });

  it('a completed inspection creates evidence observations without touching condition (AEG-ACC-026)', async () => {
    const { t, alice, assetId, decisionId } = await aliceContext();
    await alice.mutation(api.sensors.create, {
      assetId,
      channel: 'Vibration',
      unit: 'mm/s',
      location: 'Bearing housing',
      status: 'active',
    });
    const interventionId = await alice.mutation(api.interventions.create, {
      assetId,
      decisionId,
      type: 'Inspect',
      status: 'in_progress',
      startedAt: REQUESTED_AT,
    });

    await alice.mutation(api.inspections.create, {
      assetId,
      decisionId,
      interventionId,
      requestedAt: REQUESTED_AT,
      completedAt: REQUESTED_AT + 3_600_000,
      method: 'Ultrasonic bearing inspection',
      inspector: 'engineer_ana',
      instrument: 'Pocket UT-300',
      confidence: 0.9,
      status: 'completed',
      measurements: [{ channel: 'Vibration', value: 4.2, unit: 'mm/s', uncertainty: 0.3 }],
    });

    const observations = await t.run(async (ctx) => await ctx.db.query('observations').collect());
    expect(observations).toHaveLength(1);
    expect(observations[0].value).toBe(4.2);
    expect(observations[0].provenance.sourceType).toBe('Inspection');
    expect(observations[0].provenance.independenceGroup).toBe('inspection:engineer_ana');
    expect(observations[0].provenance.sourceReference).toBeTruthy();
    expect(observations[0].quality).toBe('high');

    const estimates = await t.run(async (ctx) => await ctx.db.query('estimatedStates').collect());
    expect(estimates).toHaveLength(0);

    const byIntervention = await alice.query(api.inspections.listByIntervention, {
      interventionId,
    });
    expect(byIntervention).toHaveLength(1);
  });

  it('rejects confidence outside [0, 1]', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.inspections.create, {
        assetId,
        ...inspectionArgs,
        confidence: 1.5,
      })
    ).rejects.toThrowError(/confidence must be between 0 and 1/);
  });

  it('rejects completion before request', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.inspections.create, {
        assetId,
        ...inspectionArgs,
        completedAt: REQUESTED_AT - 1,
      })
    ).rejects.toThrowError(/completedAt must not be earlier than requestedAt/);
  });

  it('rejects an empty method and a non-positive validity window', async () => {
    const { alice, assetId } = await aliceContext();
    await expect(
      alice.mutation(api.inspections.create, { assetId, ...inspectionArgs, method: ' ' })
    ).rejects.toThrowError(/method must be a non-empty string/);
    await expect(
      alice.mutation(api.inspections.create, {
        assetId,
        ...inspectionArgs,
        validityWindowDays: 0,
      })
    ).rejects.toThrowError(/validityWindowDays must be greater than 0/);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, assetId } = await aliceContext();
    const inspectionId = await alice.mutation(api.inspections.create, {
      assetId,
      ...inspectionArgs,
    });
    await bob.mutation(api.organizations.create, { name: 'Org B' });

    await expect(
      bob.query(api.inspections.listByAsset, { assetId })
    ).rejects.toThrowError(/Not a member of this organisation/);
    await expect(
      bob.query(api.inspections.get, { inspectionId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
