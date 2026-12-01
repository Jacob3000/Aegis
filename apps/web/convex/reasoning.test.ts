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

const assetArgs = {
  name: 'Wind Turbine A',
  assetType: 'Wind Turbine',
  criticality: 'critical' as const,
  lifecycleStatus: 'operational' as const,
  sourceType: 'Operational' as const,
};

async function fixture(options: { decisionWindowDays?: number } = {}) {
  const context = await aliceOrg();
  const { alice, organisationId } = context;
  const missionId = await alice.mutation(api.missions.create, {
    organisationId,
    name: 'Offshore Alpha',
    objective: 'O',
    priority: 'high',
    ...(options.decisionWindowDays !== undefined
      ? { decisionWindowDays: options.decisionWindowDays }
      : {}),
  });
  const assetId = await alice.mutation(api.assets.create, {
    organisationId,
    missionId,
    ...assetArgs,
  });
  return { ...context, missionId, assetId };
}

describe('reasoning.diagnostic', () => {
  it('returns estimate, prediction horizons, reliability factors and posture with justification', async () => {
    const { alice, assetId } = await fixture({ decisionWindowDays: 21 });
    const now = Date.now();

    const vibSensor = await alice.mutation(api.sensors.create, {
      assetId,
      channel: 'Vibration',
      unit: 'mm/s',
    });
    const tempSensor = await alice.mutation(api.sensors.create, {
      assetId,
      channel: 'Temperature',
      unit: '°C',
    });
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId: vibSensor,
      observedAt: now - 60_000,
      recordedAt: now,
      value: 4.2,
      unit: 'mm/s',
      quality: 'high',
      provenance: { sourceType: 'OnlineSensor', source: 'SCADA' },
    });
    await alice.mutation(api.observations.create, {
      assetId,
      sensorId: tempSensor,
      observedAt: now - 60_000,
      recordedAt: now,
      value: 61.5,
      unit: '°C',
      quality: 'high',
      provenance: { sourceType: 'OnlineSensor', source: 'SCADA' },
    });

    await alice.mutation(api.estimatedStates.create, {
      assetId,
      asOf: now,
      estimatedDegradation: 0.42,
      condition: 'Moderate degradation',
      uncertaintyLower: 0.35,
      uncertaintyUpper: 0.48,
      confidenceLevel: 'high',
      evidenceAgreement: 'strong',
      independentSourceCount: 2,
      informationGaps: ['No strain gauge coverage'],
      contributingEvidenceReferences: ['obs:1', 'obs:2'],
      estimatorVersion: 'state-estimator-v1',
    });
    await alice.mutation(api.predictions.create, {
      assetId,
      modelVersion: 'gradient-boosting-v3',
      horizons: [
        { horizonDays: 7, centralEstimate: 0.45, lowerBound: 0.4, upperBound: 0.5, predictedCondition: 'Moderate degradation' },
        { horizonDays: 14, centralEstimate: 0.52, lowerBound: 0.44, upperBound: 0.6, predictedCondition: 'Moderate degradation' },
        { horizonDays: 30, centralEstimate: 0.61, lowerBound: 0.5, upperBound: 0.72, predictedCondition: 'Severe degradation' },
      ],
      uncertaintyDrivers: ['Sparse temperature evidence', 'Wind seasonality'],
    });

    const result = await alice.query(api.reasoning.diagnostic, { assetId });

    expect(result.estimate).not.toBeNull();
    expect(result.estimate!.condition).toBe('Moderate degradation');
    expect(result.estimate!.confidenceLevel).toBe('High');
    expect(result.estimate!.evidenceAgreement).toBe('Strong');
    expect(result.estimate!.range).toEqual({ lowerBound: 0.35, upperBound: 0.48 });
    expect(result.estimate!.informationGaps).toContain('No strain gauge coverage');
    expect(result.estimate!.trends.primarySignals.sort()).toEqual(['Temperature', 'Vibration']);

    expect(result.predictions).toHaveLength(1);
    const prediction = result.predictions[0];
    expect(prediction.modelVersion).toBe('gradient-boosting-v3');
    expect(prediction.horizons.map((h) => h.horizonDays)).toEqual([7, 14, 30]);
    for (const horizon of prediction.horizons) {
      expect(horizon.confidence).toMatch(/^(High|Moderate|Low|Insufficient)$/);
      expect(horizon.lowerBound).not.toBeNull();
      expect(horizon.upperBound).not.toBeNull();
    }
    expect(prediction.uncertaintyDrivers).toHaveLength(2);

    expect(result.reliability.reliabilityLevel).toMatch(/^(High|Moderate|Low|Insufficient)$/);
    expect(result.reliability.reliabilityScore).toBeGreaterThanOrEqual(0);
    expect(result.reliability.reliabilityScore).toBeLessThanOrEqual(100);
    expect(result.reliability.contributors.sensorCoverageScore).toBe(100);
    expect(result.reliability.evidenceAgreement).toBe('Strong');
    expect(result.reliability.epistemicReliabilityVersion).toBe('epistemicReliability-v0.1');

    expect(result.posture.posture).toMatch(/^(Observe|Investigate|Prepare|Act|Escalate)$/);
    expect(result.posture.postureJustification.length).toBeGreaterThan(0);
    expect(result.posture.recommendedPostureFocus.length).toBeGreaterThan(0);
    expect(result.posture.urgencyIndicator).toBeGreaterThanOrEqual(0);
    expect(result.posture.urgencyIndicator).toBeLessThanOrEqual(100);
    expect(result.posture.urgencyBand).toMatch(/^(LOW|MODERATE|HIGH|CRITICAL)$/);

    // AEG-ACC-017/018: condition and reliability are separate surfaces.
    expect(result.estimate!.condition).not.toBe(result.reliability.reliabilityLevel);

    expect(result.timeWindow).toEqual({ days: 21, configured: true });
    expect(JSON.stringify(result)).not.toMatch(/GroundTruth/);
  });

  it('reports missing estimate and coverage gaps explicitly instead of assuming health', async () => {
    const { alice, assetId } = await fixture({ decisionWindowDays: 14 });
    await alice.mutation(api.sensors.create, { assetId, channel: 'Vibration', unit: 'mm/s' });

    const result = await alice.query(api.reasoning.diagnostic, { assetId });
    expect(result.estimate).toBeNull();
    expect(result.reliability.stateUncertainty).toBe('Insufficient');
    expect(result.evidence.missingChannels).toEqual(['Vibration']);
    expect(
      result.estimate === null && result.posture.postureJustification.length > 0
    ).toBe(true);
  });

  it('assumes an explicit default decision window when the mission has none', async () => {
    const { alice, assetId } = await fixture();
    const result = await alice.query(api.reasoning.diagnostic, { assetId });
    expect(result.timeWindow).toEqual({ days: 14, configured: false });
  });

  it('surfaces conflicting evidence as Conflicting agreement and conflicting signals', async () => {
    const { alice, assetId } = await fixture({ decisionWindowDays: 14 });
    const now = Date.now();
    const sensorId = await alice.mutation(api.sensors.create, {
      assetId,
      channel: 'Vibration',
      unit: 'mm/s',
    });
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
      recordedAt: now,
      value: 9.5,
      unit: 'mm/s',
      quality: 'high',
      provenance: { sourceType: 'Inspection', source: 'Handheld', independenceGroup: 'inspection' },
    });
    await alice.mutation(api.estimatedStates.create, {
      assetId,
      asOf: now,
      estimatedDegradation: 0.5,
      condition: 'Moderate degradation',
      confidenceLevel: 'moderate',
      evidenceAgreement: 'strong',
      contributingEvidenceReferences: ['obs:1'],
      estimatorVersion: 'state-estimator-v1',
    });

    const result = await alice.query(api.reasoning.diagnostic, { assetId });
    expect(result.evidence.conflictChannels).toEqual(['Vibration']);
    expect(result.estimate!.evidenceAgreement).toBe('Conflicting');
    expect(result.estimate!.trends.conflictingSignals).toEqual(['Vibration']);
    expect(result.reliability.evidenceAgreement).toBe('Conflicting');
    expect(
      result.estimate!.informationGaps.some((gap) => gap.includes('conflicting'))
    ).toBe(true);
  });

  it('enforces the tenant boundary', async () => {
    const { bob, assetId } = await fixture();
    await expect(
      bob.query(api.reasoning.diagnostic, { assetId })
    ).rejects.toThrowError(/Not a member of this organisation/);
  });
});
