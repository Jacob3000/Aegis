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

async function assetWithSensor(
  alice: ReturnType<typeof setup>['alice'],
  organisationId: string,
  overrides: { status?: 'active' | 'inactive' | 'faulty' | 'retired'; calibrationValidUntil?: number } = {}
) {
  const assetId = await alice.mutation(api.assets.create, {
    organisationId: organisationId as never,
    ...assetArgs,
  });
  const sensorId = await alice.mutation(api.sensors.create, {
    assetId,
    channel: 'Vibration',
    unit: 'mm/s',
    status: overrides.status ?? 'active',
    calibrationValidUntil: overrides.calibrationValidUntil,
  });
  return { assetId, sensorId };
}

describe('evidence.list', () => {
  it('displays channel, value, unit, timestamp, source, provenance and quality (AEG-REQ-010/011)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const { assetId, sensorId } = await assetWithSensor(alice, organisationId);
    const observedAt = Date.now() - 30_000;
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      observedAt,
      recordedAt: Date.now(),
      value: 4.2,
      unit: 'mm/s',
      quality: 'high',
      provenance: {
        sourceType: 'OnlineSensor',
        source: 'SCADA',
        sourceReference: 'scada:001',
        producer: 'Edge gateway',
        independenceGroup: 'telemetry_plant_a',
      },
    });

    const result = await alice.query(api.evidence.list, { organisationId });
    expect(result.rows).toHaveLength(1);
    const row = result.rows[0];
    expect(row.sensor?.channel).toBe('Vibration');
    expect(row.sensor?.unit).toBe('mm/s');
    expect(row.observation.value).toBe(4.2);
    expect(row.observation.observedAt).toBe(observedAt);
    expect(row.observation.provenance.source).toBe('SCADA');
    expect(row.observation.provenance.independenceGroup).toBe('telemetry_plant_a');
    expect(row.observation.quality).toBe('high');
    expect(row.kind).toBe('telemetry');
    expect(result.total).toBe(1);
  });

  it('distinguishes evidence classes and never surfaces GroundTruth (AEG-REQ-012/ACC-008)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const { assetId, sensorId } = await assetWithSensor(alice, organisationId);
    const now = Date.now();
    const sources = [
      { sourceType: 'OnlineSensor' as const, source: 'SCADA', kind: 'telemetry' },
      { sourceType: 'Inspection' as const, source: 'Rope access crew', kind: 'inspection' },
      { sourceType: 'ManualRecord' as const, source: 'Maintenance log 1998', kind: 'historical' },
      { sourceType: 'Derived' as const, source: 'State estimator', kind: 'derived' },
      { sourceType: 'Simulation' as const, source: '[Demo] Sim harness', kind: 'simulation' },
    ];
    for (const [index, entry] of sources.entries()) {
      await alice.mutation(api.observations.create, {
        assetId,
        sensorId: entry.sourceType === 'OnlineSensor' ? sensorId : undefined,
        observedAt: now - (index + 1) * 1000,
        recordedAt: now,
        value: 1,
        unit: entry.sourceType === 'OnlineSensor' ? 'mm/s' : 'wear_index',
        quality: 'high',
        provenance: { sourceType: entry.sourceType, source: entry.source },
      });
    }

    const result = await alice.query(api.evidence.list, { organisationId });
    expect(result.rows).toHaveLength(5);
    expect(new Set(result.rows.map((r) => r.kind))).toEqual(
      new Set(['telemetry', 'inspection', 'historical', 'derived', 'simulation'])
    );
    const serialised = JSON.stringify(result);
    expect(serialised).not.toMatch(/GroundTruth/);
  });

  it('flags unavailable, stale, faulty and calibration-expired evidence (AEG-REQ-013)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const now = Date.now();
    const { assetId, sensorId } = await assetWithSensor(alice, organisationId, {
      status: 'faulty',
      calibrationValidUntil: now - DAY_MS,
    });
    const staleAt = now - 30 * DAY_MS;
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      observedAt: staleAt,
      recordedAt: staleAt,
      value: 1.2,
      unit: 'mm/s',
      quality: 'low',
      provenance: { sourceType: 'OnlineSensor', source: 'SCADA' },
    });
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      observedAt: now - 1000,
      recordedAt: now,
      value: null,
      unit: 'mm/s',
      quality: 'unavailable',
      provenance: { sourceType: 'OnlineSensor', source: 'SCADA' },
    });

    const result = await alice.query(api.evidence.list, { organisationId, freshnessDays: 7 });
    expect(result.rows).toHaveLength(2);
    const staleRow = result.rows.find((r) => r.observation.observedAt === staleAt)!;
    expect(staleRow.flags.stale).toBe(true);
    expect(staleRow.flags.sensorFaulty).toBe(true);
    expect(staleRow.flags.calibrationExpired).toBe(true);
    expect(staleRow.flags.unavailable).toBe(false);

    const unavailableRow = result.rows.find((r) => r.observation.value === null)!;
    expect(unavailableRow.flags.unavailable).toBe(true);
    expect(unavailableRow.flags.stale).toBe(false);
  });

  it('filters by source type, quality and time window', async () => {
    const { alice, organisationId } = await aliceOrg();
    const now = Date.now();
    const { assetId, sensorId } = await assetWithSensor(alice, organisationId);
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      observedAt: now - 1000,
      recordedAt: now,
      value: 4.2,
      unit: 'mm/s',
      quality: 'high',
      provenance: { sourceType: 'OnlineSensor', source: 'SCADA' },
    });
    await alice.mutation(api.observations.create, {
      assetId,
      observedAt: now - 5 * DAY_MS,
      recordedAt: now - 5 * DAY_MS,
      value: 3,
      unit: 'wear_index',
      quality: 'medium',
      provenance: { sourceType: 'Inspection', source: 'Crew A' },
    });

    const telemetry = await alice.query(api.evidence.list, {
      organisationId,
      sourceType: 'OnlineSensor',
    });
    expect(telemetry.rows).toHaveLength(1);
    expect(telemetry.rows[0].kind).toBe('telemetry');

    const medium = await alice.query(api.evidence.list, { organisationId, quality: 'medium' });
    expect(medium.rows).toHaveLength(1);
    expect(medium.rows[0].observation.quality).toBe('medium');

    const recent = await alice.query(api.evidence.list, {
      organisationId,
      from: now - DAY_MS,
    });
    expect(recent.rows).toHaveLength(1);
    expect(recent.rows[0].kind).toBe('telemetry');
  });

  it('enforces the tenant boundary', async () => {
    const { bob, organisationId } = await aliceOrg();
    await expect(
      bob.query(api.evidence.list, { organisationId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});

describe('evidence.inspections', () => {
  it('shows inspection validity and expiry (AEG-REQ-014)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const { assetId } = await assetWithSensor(alice, organisationId);
    const now = Date.now();
    await alice.mutation(api.inspections.create, {
      assetId,
      requestedAt: now - 40 * DAY_MS,
      completedAt: now - 39 * DAY_MS,
      method: 'Visual rope access',
      status: 'completed',
      validityWindowDays: 30,
    });
    await alice.mutation(api.inspections.create, {
      assetId,
      requestedAt: now - 2 * DAY_MS,
      method: 'Drone survey',
      status: 'requested',
      validityWindowDays: 30,
    });

    const rows = await alice.query(api.evidence.inspections, { assetId });
    expect(rows).toHaveLength(2);
    const expired = rows.find((r) => r.inspection.method === 'Visual rope access')!;
    expect(expired.expired).toBe(true);
    expect(expired.expiresAt).toBe(now - 39 * DAY_MS + 30 * DAY_MS);
    const current = rows.find((r) => r.inspection.method === 'Drone survey')!;
    expect(current.expired).toBe(false);
    expect(current.expiresAt).toBeGreaterThan(Date.now());
  });
});

describe('evidence.contradictions', () => {
  it('preserves both independent readings instead of overwriting (AEG-REQ-015)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const now = Date.now();
    const { assetId, sensorId } = await assetWithSensor(alice, organisationId);
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      observedAt: now - 2000,
      recordedAt: now - 1500,
      value: 2.0,
      unit: 'mm/s',
      quality: 'high',
      provenance: { sourceType: 'OnlineSensor', source: 'SCADA', independenceGroup: 'telemetry' },
    });
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      observedAt: now - 1000,
      recordedAt: now - 500,
      value: 9.5,
      unit: 'mm/s',
      quality: 'high',
      provenance: { sourceType: 'Inspection', source: 'Handheld', independenceGroup: 'inspection' },
    });

    const result = await alice.query(api.evidence.contradictions, { assetId });
    expect(result.contradictions).toHaveLength(1);
    const contradiction = result.contradictions[0];
    expect(contradiction.channel).toBe('Vibration');
    expect(contradiction.groups).toHaveLength(2);
    const byGroup = new Map(contradiction.groups.map((g) => [g.group, g.latestValue]));
    expect(byGroup.get('telemetry')).toBe(2.0);
    expect(byGroup.get('inspection')).toBe(9.5);

    const all = await alice.query(api.evidence.list, { organisationId });
    expect(all.rows).toHaveLength(2);
  });
});

describe('evidence.latestTrace', () => {
  it('traces an estimate to contributing evidence, flagging unmatched refs (AEG-ACC-006)', async () => {
    const { alice, organisationId } = await aliceOrg();
    const now = Date.now();
    const { assetId, sensorId } = await assetWithSensor(alice, organisationId);
    const observationId = await alice.mutation(api.observations.create, {
      assetId,
      sensorId,
      observedAt: now - 5000,
      recordedAt: now - 4000,
      value: 4.2,
      unit: 'mm/s',
      quality: 'high',
      provenance: { sourceType: 'OnlineSensor', source: 'SCADA' },
    });
    const inspectionObservationId = await alice.mutation(api.observations.create, {
      assetId,
      observedAt: now - 9000,
      recordedAt: now - 8000,
      value: 5,
      unit: 'wear_index',
      quality: 'high',
      provenance: { sourceType: 'Inspection', source: 'Crew A', sourceReference: 'insp-report-42' },
    });
    await alice.mutation(api.estimatedStates.create, {
      assetId,
      asOf: now,
      estimatedDegradation: 0.2,
      condition: 'Degraded',
      contributingEvidenceReferences: [
        observationId,
        'insp-report-42',
        'obs:missing-ref',
      ],
      estimatorVersion: 'state-estimator-v1',
    });

    const trace = await alice.query(api.evidence.latestTrace, { assetId });
    expect(trace.estimate?.condition).toBe('Degraded');
    expect(trace.matched).toHaveLength(2);
    expect(trace.matched.map((m) => m.observation._id)).toContain(observationId);
    expect(trace.matched.map((m) => m.observation._id)).toContain(inspectionObservationId);
    expect(trace.unmatched).toEqual(['obs:missing-ref']);
  });

  it('returns an explicit null estimate when none exists', async () => {
    const { alice, organisationId } = await aliceOrg();
    const { assetId } = await assetWithSensor(alice, organisationId);
    const trace = await alice.query(api.evidence.latestTrace, { assetId });
    expect(trace.estimate).toBeNull();
    expect(trace.matched).toEqual([]);
    expect(trace.unmatched).toEqual([]);
  });
});
