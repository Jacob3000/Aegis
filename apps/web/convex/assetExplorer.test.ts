import { convexTest } from 'convex-test';
import { describe, it, expect } from 'vitest';
import { api } from './_generated/api';
import schema from './schema';
import { modules } from './test.setup';

const DAY_MS = 86_400_000;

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

const assetArgs = {
  name: 'Wind Turbine A',
  assetType: 'Wind Turbine',
  criticality: 'critical' as const,
  lifecycleStatus: 'operational' as const,
  sourceType: 'Operational' as const,
};

function provenance(source: string, independenceGroup?: string) {
  return {
    sourceType: 'OnlineSensor' as const,
    source,
    ...(independenceGroup ? { independenceGroup } : {}),
  };
}

describe('assetExplorer.list', () => {
  it('searches, filters by mission and reports explicit coverage status (AEG-REQ-005, AEG-ACC-004)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const missionId = await alice.mutation(api.missions.create, {
      organisationId,
      name: 'Offshore Alpha',
      objective: 'O',
      priority: 'high',
    });
    const now = Date.now();
    const turbineId = await alice.mutation(api.assets.create, {
      organisationId,
      missionId,
      ...assetArgs,
    });
    const pumpId = await alice.mutation(api.assets.create, {
      organisationId,
      name: 'Feed Pump 1',
      assetType: 'Pump',
      criticality: 'high' as const,
      lifecycleStatus: 'operational' as const,
      sourceType: 'Operational' as const,
    });

    const sensorId = await alice.mutation(api.sensors.create, {
      assetId: turbineId,
      channel: 'Vibration',
      unit: 'mm/s',
    });
    await alice.mutation(api.sensors.create, {
      assetId: turbineId,
      channel: 'Temperature',
      unit: '°C',
    });
    await alice.mutation(api.observations.create, {
      assetId: turbineId,
      sensorId,
      observedAt: now - 60_000,
      recordedAt: now,
      value: 4.2,
      unit: 'mm/s',
      quality: 'high',
      provenance: provenance('SCADA'),
    });

    const all = await alice.query(api.assetExplorer.list, { organisationId });
    expect(all.counts.total).toBe(2);
    expect(all.counts.withoutEstimate).toBe(2);

    const turbineRow = all.rows.find((r) => r.asset._id === turbineId)!;
    expect(turbineRow.missionName).toBe('Offshore Alpha');
    expect(turbineRow.sensorCount).toBe(2);
    expect(turbineRow.sensorsWithEvidence).toBe(1);
    expect(turbineRow.missingChannelCount).toBe(1);
    expect(turbineRow.evidenceStatus).toBe('fresh');
    expect(turbineRow.latestEstimate).toBeNull();

    const pumpRow = all.rows.find((r) => r.asset._id === pumpId)!;
    expect(pumpRow.evidenceStatus).toBe('missing');
    expect(pumpRow.sensorCount).toBe(0);

    const search = await alice.query(api.assetExplorer.list, {
      organisationId,
      search: 'pump',
    });
    expect(search.rows).toHaveLength(1);
    expect(search.rows[0].asset._id).toBe(pumpId);

    const byMission = await alice.query(api.assetExplorer.list, { organisationId, missionId });
    expect(byMission.rows).toHaveLength(1);
    expect(byMission.rows[0].asset._id).toBe(turbineId);
  });

  it('flags stale evidence instead of showing it as healthy (AEG-ACC-004)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const old = Date.now() - 30 * DAY_MS;
    const assetId = await alice.mutation(api.assets.create, {
      organisationId,
      ...assetArgs,
    });
    const sensorId = await alice.mutation(api.sensors.create, {
      assetId,
      channel: 'Vibration',
      unit: 'mm/s',
    });
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      observedAt: old,
      recordedAt: old,
      value: 1.1,
      unit: 'mm/s',
      quality: 'low',
      provenance: provenance('SCADA'),
    });

    const result = await alice.query(api.assetExplorer.list, { organisationId });
    const row = result.rows[0];
    expect(row.evidenceStatus).toBe('stale');
    expect(result.counts.stale).toBe(1);
    expect(result.counts.fresh).toBe(0);
    expect(result.freshnessDays).toBe(7);
  });

  it('preserves conflicting independent readings as a conflict flag (AEG-REQ-008/015)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const now = Date.now();
    const assetId = await alice.mutation(api.assets.create, {
      organisationId,
      ...assetArgs,
    });
    const sensorId = await alice.mutation(api.sensors.create, {
      assetId,
      channel: 'Vibration',
      unit: 'mm/s',
    });
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      observedAt: now - 1000,
      recordedAt: now,
      value: 2.0,
      unit: 'mm/s',
      quality: 'high',
      provenance: provenance('SCADA', 'telemetry'),
    });
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      observedAt: now - 500,
      recordedAt: now,
      value: 9.5,
      unit: 'mm/s',
      quality: 'high',
      provenance: provenance('Handheld meter', 'manual_round'),
    });

    const result = await alice.query(api.assetExplorer.list, { organisationId });
    expect(result.rows[0].conflictChannels).toEqual(['Vibration']);
    expect(result.counts.withConflicts).toBe(1);
  });

  it('enforces the tenant boundary', async () => {
    const { bob, organisationId } = await aliceOrg();
    await expect(
      bob.query(api.assetExplorer.list, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});

describe('assetExplorer.detail', () => {
  it('shows estimate with timestamp and evidence window, condition and epistemic blocks separate (AEG-ACC-003/005)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const now = Date.now();
    const assetId = await alice.mutation(api.assets.create, {
      organisationId,
      ...assetArgs,
    });
    const sensorId = await alice.mutation(api.sensors.create, {
      assetId,
      channel: 'Vibration',
      unit: 'mm/s',
    });
    await alice.mutation(api.sensors.create, {
      assetId,
      channel: 'Temperature',
      unit: '°C',
    });
    const earlierAt = now - 5 * 60_000;
    const observedAt = now - 2 * 60_000;
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      observedAt: earlierAt,
      recordedAt: earlierAt,
      value: 3.9,
      unit: 'mm/s',
      quality: 'high',
      provenance: provenance('SCADA'),
    });
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      observedAt,
      recordedAt: now - 60_000,
      value: 4.2,
      unit: 'mm/s',
      quality: 'high',
      provenance: provenance('SCADA'),
    });
    await alice.mutation(api.estimatedStates.create, {
      assetId,
      asOf: now,
      estimatedDegradation: 0.31,
      condition: 'Degraded',
      uncertaintyLower: 0.2,
      uncertaintyUpper: 0.45,
      confidenceLevel: 'moderate',
      evidenceAgreement: 'partial',
      independentSourceCount: 2,
      informationGaps: ['No temperature evidence'],
      contributingEvidenceReferences: ['obs:1'],
      estimatorVersion: 'state-estimator-v1',
    });

    const detail = await alice.query(api.assetExplorer.detail, { assetId });

    expect(detail.condition).not.toBeNull();
    expect(detail.condition!.condition).toBe('Degraded');
    expect(detail.condition!.asOf).toBe(now);
    expect(detail.condition!.evidenceWindow).toEqual({ start: earlierAt, end: observedAt });

    expect(detail.epistemic).not.toBeNull();
    expect(detail.epistemic!.confidenceLevel).toBe('moderate');
    expect(detail.epistemic!.independentSourceCount).toBe(2);
    expect(detail.epistemic!.informationGaps).toEqual(['No temperature evidence']);

    expect(detail.evidence.status).toBe('fresh');
    expect(detail.evidence.missingChannels).toBe(1);
    expect(detail.evidence.conflictChannels).toEqual([]);

    const vibration = detail.sensors.find((s) => s.sensor.channel === 'Vibration')!;
    expect(vibration.evidenceStatus).toBe('fresh');
    expect(vibration.observationCountInWindow).toBe(2);
    const temperature = detail.sensors.find((s) => s.sensor.channel === 'Temperature')!;
    expect(temperature.evidenceStatus).toBe('missing');

    expect(detail.links.counts).toEqual({
      predictions: 0,
      decisions: 0,
      interventions: 0,
      outcomes: 0,
      inspections: 0,
    });
    expect(detail.links.decisions).toEqual([]);
    expect(detail.mission).toBeNull();
  });

  it('returns an explicit null condition when no estimate exists (AEG-ACC-004)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const assetId = await alice.mutation(api.assets.create, {
      organisationId,
      ...assetArgs,
    });
    const detail = await alice.query(api.assetExplorer.detail, { assetId });
    expect(detail.condition).toBeNull();
    expect(detail.epistemic).toBeNull();
    expect(detail.evidence.status).toBe('missing');
    expect(detail.evidence.latestObservationAt).toBeNull();
    expect(detail.recentObservations).toEqual([]);
  });

  it('enforces the tenant boundary', async () => {
    const { alice, bob, organisationId } = await aliceOrg();
    const assetId = await alice.mutation(api.assets.create, {
      organisationId,
      ...assetArgs,
    });
    await expect(
      bob.query(api.assetExplorer.detail, { assetId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
