import { describe, it, expect } from 'vitest';
import { SimulationEngine } from '../../simulation/engine';
import { SimulationDataProvider } from '../../simulation/provider';
import { defaultSimulationConfig, SimulationConfig } from '../../simulation/models';
import { calculateEpistemicReliability } from '../epistemicReliability';
import { PolicyInformationSnapshot } from '../../domain/policy';
import { ComparativeExperimentRunner } from '../comparativeExperiment';
import { AegisAdaptivePolicy, AegisAdaptiveUrgencyOnlyPolicy } from '../policies/aegisAdaptive';
import { AegisStage4DPolicy } from '../policies/aegisStage4D';
import {
  StateEstimator,
  classifyEvidenceAgreement,
  DISAGREEMENT_VARIANCE_THRESHOLDS,
  HIGH_CONFIDENCE_UNCERTAINTY_FLOOR
} from '../../estimation/estimator';
import { Evidence } from '../../domain/models';

describe('Stage 4E.1a & 4E.1a.1 — Closed-Loop Inspection & Evidence Fusion Integrity', () => {
  const lowReliabilityBaseConfig: SimulationConfig = {
    ...defaultSimulationConfig,
    seed: 1,
    initialDegradation: 0.65,
    p: 2.0,
    conflictingEvidence: true,
    sensorAvailability: {
      dropoutProbability: 0.8,
      prolongedDropoutDay: 1,
      prolongedDropoutDuration: 15,
      targetSensors: ['Vibration', 'Temperature', 'Stress', 'Power']
    }
  };

  it('defaults closedLoopInspection to false and preserves open-loop behavior when false', async () => {
    expect(defaultSimulationConfig.closedLoopInspection).toBe(false);
    expect(defaultSimulationConfig.inspectionQuality).toBe('Standard');

    const engine = new SimulationEngine({ ...lowReliabilityBaseConfig });
    const provider = new SimulationDataProvider(engine);

    engine.step();
    await provider.saveIntervention({
      interventionId: 'int-open-1',
      decisionId: 'dec-open-1',
      simulationDay: 1,
      interventionType: 'Information Gathering',
      targetAssetId: 'ast-sim-001',
      requestedAt: new Date().toISOString(),
      status: 'Pending',
      sourceAlternativeId: 'alt-inspect'
    });

    engine.step();
    engine.step();

    const state = engine.getState();
    const completedEvent = state.events.find(e => e.eventType === 'InspectionCompleted');
    expect(completedEvent).toBeDefined();
    expect(state.inspectionResults).toEqual([]);

    const evidence = await provider.getEvidence('ast-sim-001');
    const inspectionEvidence = evidence.filter(e => e.type === 'Inspection');
    expect(inspectionEvidence).toHaveLength(0);
  });

  it('A & G. preserves valid online sensor readings after inspection and does not narrow high-confidence uncertainty below the 0.08 floor (Scenario 4)', async () => {
    const highRelConfig: SimulationConfig = {
      ...defaultSimulationConfig,
      seed: 1,
      initialDegradation: 0.35,
      p: 1.5,
      conflictingEvidence: false,
      closedLoopInspection: true,
      inspectionQuality: 'Standard',
      noiseLevels: {
        vibration: 0.1,
        temperature: 0.5,
        speed: 5,
        load: 1.0,
        stress: 2.0,
        power: 5.0
      },
      sensorAvailability: {
        dropoutProbability: 0.0
      }
    };

    const engineOpen = new SimulationEngine({ ...highRelConfig, closedLoopInspection: false });
    const providerOpen = new SimulationDataProvider(engineOpen);

    const engineClosed = new SimulationEngine(highRelConfig);
    const providerClosed = new SimulationDataProvider(engineClosed);

    // Day 1: Before inspection
    engineOpen.step();
    engineClosed.step();

    const sitBefore = await providerClosed.getDecisionSituation('ast-sim-001');
    const widthBefore = sitBefore!.currentEstimatedState.range!.upperBound - sitBefore!.currentEstimatedState.range!.lowerBound;
    expect(widthBefore).toBeCloseTo(HIGH_CONFIDENCE_UNCERTAINTY_FLOOR, 5);
    expect(sitBefore!.currentEstimatedState.confidenceLevel).toBe('High');

    await providerOpen.saveIntervention({
      interventionId: 'int-high-1',
      decisionId: 'dec-high-1',
      simulationDay: 1,
      interventionType: 'Information Gathering',
      targetAssetId: 'ast-sim-001',
      requestedAt: 'Day 1',
      status: 'Pending',
      sourceAlternativeId: 'alt-inspect'
    });
    await providerClosed.saveIntervention({
      interventionId: 'int-high-1',
      decisionId: 'dec-high-1',
      simulationDay: 1,
      interventionType: 'Information Gathering',
      targetAssetId: 'ast-sim-001',
      requestedAt: 'Day 1',
      status: 'Pending',
      sourceAlternativeId: 'alt-inspect'
    });

    // Advance to Day 3 (inspection completes)
    engineOpen.step();
    engineOpen.step();
    engineClosed.step();
    engineClosed.step();

    const stateOpen = await providerOpen.getLatestAssetState('ast-sim-001') as any;
    const sitAfter = await providerClosed.getDecisionSituation('ast-sim-001');
    const stateClosed = sitAfter!.currentEstimatedState;

    // A. Valid online sensor readings remain represented as OnlineSensor and are not overwritten
    expect(stateClosed.channelProvenance).toEqual({
      Vibration: 'OnlineSensor',
      Temperature: 'OnlineSensor',
      Speed: 'OnlineSensor',
      Load: 'OnlineSensor',
      Stress: 'OnlineSensor',
      Power: 'OnlineSensor'
    });
    expect(stateClosed.stateIndicators['Est. Vib']).toBe(stateOpen.stateIndicators['Est. Vib']);
    expect(stateClosed.stateIndicators['Est. Temp']).toBe(stateOpen.stateIndicators['Est. Temp']);

    // Early degradation (0.3425) is properly identified as early degradation rather than normal healthy condition
    const insp = engineClosed.getState().inspectionResults![0];
    expect(insp.physicalObservation.observedConditionBand).toBe('Early degradation');
    expect(insp.anomalyConfirmation.anomalyDetected).toBe(true);
    expect(insp.anomalyConfirmation.sensorDriftDetected).toBe(false);
    expect(stateClosed.trends.supportingSignals).toContain('Field inspection observed early physical degradation');

    // G. High-confidence uncertainty does not narrow below the established 0.08 floor
    const widthAfter = stateClosed.range!.upperBound - stateClosed.range!.lowerBound;
    expect(widthAfter).toBeCloseTo(HIGH_CONFIDENCE_UNCERTAINTY_FLOOR, 8);
    expect(widthAfter).toBeGreaterThanOrEqual(HIGH_CONFIDENCE_UNCERTAINTY_FLOOR - 1e-12);
  });

  it('B & C. distinguishes inspection-recovered channels from live online channels and prevents a single inspection from counting as multiple independent confirmations', () => {
    const estimator = new StateEstimator();

    // Case 1: Only a single inspection exists (zero online sensor observations)
    // Even though the inspection verifies all 6 sensor channels AND provides observedWearIndex,
    // all 5 degradation measurements originate from the SAME inspection event and must count as 1 source, not 5.
    const singleInspectionOnly: Evidence[] = [
      {
        id: 'ev-insp-solo',
        assetId: 'ast-sim-001',
        type: 'Inspection',
        source: 'Field Inspection',
        value: '0.5000',
        unit: 'wear_index',
        timestamp: 'Day 3',
        quality: 'High',
        relevance: 'High',
        status: 'active',
        provenance: {
          source: 'FieldInspection',
          evidenceCategory: 'Inspection',
          completedDay: 3,
          validityWindowDays: 5,
          measurementConfidence: 'High',
          verifiedSensors: ['Vibration', 'Temperature', 'Speed', 'Load', 'Stress', 'Power'],
          sensorVerifications: [
            { sensorType: 'Vibration', verifiedWorking: true, calibratedReading: 3.5, unit: 'mm/s', measurementNoiseStd: 0.12 },
            { sensorType: 'Temperature', verifiedWorking: true, calibratedReading: 75.0, unit: '°C', measurementNoiseStd: 0.5 },
            { sensorType: 'Speed', verifiedWorking: true, calibratedReading: 1500, unit: 'RPM', measurementNoiseStd: 2.5 },
            { sensorType: 'Load', verifiedWorking: true, calibratedReading: 70.0, unit: '%', measurementNoiseStd: 0.8 },
            { sensorType: 'Stress', verifiedWorking: true, calibratedReading: 181.0, unit: 'MPa', measurementNoiseStd: 2.0 },
            { sensorType: 'Power', verifiedWorking: true, calibratedReading: 1350.0, unit: 'kW', measurementNoiseStd: 5.0 }
          ],
          inspectionUncertainty: 0.07,
          anomalyDetected: true,
          contradictionResolved: true
        }
      }
    ];

    const soloState = estimator.estimateState('ast-sim-001', 3, singleInspectionOnly);
    // B. All channels were recovered from inspection, none are OnlineSensor
    expect(soloState.channelProvenance?.Vibration).toBe('InspectionRecovered');
    expect(soloState.channelProvenance?.Temperature).toBe('InspectionRecovered');

    // C. Only 1 independent source exists (the single inspection), so agreement is capped at Moderate (never Strong)
    // and confidenceLevel is Moderate (never High from self-agreement of a single inspection)
    expect(soloState.independentSourceCount).toBe(1);
    expect(soloState.evidenceAgreement).toBe('Moderate');
    expect(soloState.confidenceLevel).toBe('Moderate');
  });

  it('D. improves estimate and reliability when independent corroborating inspection evidence confirms true degradation (Scenario 1) or resolves a false alarm (Scenario 2)', async () => {
    // Scenario 1: Low Reliability + True Degradation
    const eng1 = new SimulationEngine({
      ...lowReliabilityBaseConfig,
      closedLoopInspection: true,
      inspectionQuality: 'Standard'
    });
    const prov1 = new SimulationDataProvider(eng1);

    eng1.step(); // Day 1
    const sit1Before = await prov1.getDecisionSituation('ast-sim-001');
    const rel1Before = calculateEpistemicReliability({
      decisionId: 'dec-1-b',
      simulationDay: 1,
      scenarioId: lowReliabilityBaseConfig.scenarioId,
      assetId: 'ast-sim-001',
      decisionSituation: sit1Before!
    });
    expect(rel1Before.reliabilityScore).toBe(52);
    expect(rel1Before.reliabilityLevel).toBe('Low');

    await prov1.saveIntervention({
      interventionId: 'int-s1',
      decisionId: 'dec-s1',
      simulationDay: 1,
      interventionType: 'Information Gathering',
      targetAssetId: 'ast-sim-001',
      requestedAt: 'Day 1',
      status: 'Pending',
      sourceAlternativeId: 'alt-inspect'
    });
    eng1.step(); // Day 2
    eng1.step(); // Day 3

    const sit1After = await prov1.getDecisionSituation('ast-sim-001');
    const rel1After = calculateEpistemicReliability({
      decisionId: 'dec-1-a',
      simulationDay: 3,
      scenarioId: lowReliabilityBaseConfig.scenarioId,
      assetId: 'ast-sim-001',
      decisionSituation: sit1After!
    });

    // Estimate moves closer to true degradation (~0.666) without equaling GroundTruth
    const gt1After = eng1.getState().groundTruth[3].degradation;
    const est1Before = sit1Before!.currentEstimatedState.estimatedDegradation as number;
    const est1After = sit1After!.currentEstimatedState.estimatedDegradation as number;
    expect(Math.abs(est1After - gt1After)).toBeLessThan(Math.abs(est1Before - gt1After));
    expect(est1After).not.toBe(gt1After);
    expect(sit1After!.currentEstimatedState.evidenceAgreement).toBe('Strong');
    expect(rel1After.reliabilityScore).toBeGreaterThan(rel1Before.reliabilityScore);

    // Scenario 2: Low Reliability + False Alarm (Seed 5: noisy Day 0 spike ~0.53 while true degradation is ~0.06)
    const eng2 = new SimulationEngine({
      ...defaultSimulationConfig,
      seed: 5,
      initialDegradation: 0.06,
      k: 0.001,
      p: 1.0,
      conflictingEvidence: false,
      closedLoopInspection: true,
      inspectionQuality: 'Standard',
      noiseLevels: {
        vibration: 2.2,
        temperature: 12.0,
        speed: 15,
        load: 3.0,
        stress: 25.0,
        power: 50.0
      },
      sensorAvailability: {
        dropoutProbability: 0.8,
        prolongedDropoutDay: 1,
        prolongedDropoutDuration: 10,
        targetSensors: ['Vibration', 'Temperature', 'Stress', 'Power']
      }
    });
    const prov2 = new SimulationDataProvider(eng2);
    eng2.step(); // Day 1
    const sit2Before = await prov2.getDecisionSituation('ast-sim-001');
    expect(sit2Before!.currentEstimatedState.estimatedDegradation as number).toBeGreaterThan(0.45);
    expect(sit2Before!.currentEstimatedState.condition).toBe('Moderate degradation');

    await prov2.saveIntervention({
      interventionId: 'int-s2',
      decisionId: 'dec-s2',
      simulationDay: 1,
      interventionType: 'Information Gathering',
      targetAssetId: 'ast-sim-001',
      requestedAt: 'Day 1',
      status: 'Pending',
      sourceAlternativeId: 'alt-inspect'
    });
    eng2.step();
    eng2.step();

    const sit2After = await prov2.getDecisionSituation('ast-sim-001');
    // False alarm is resolved: estimated degradation drops to Healthy (< 0.15)
    expect(sit2After!.currentEstimatedState.estimatedDegradation as number).toBeLessThan(0.15);
    expect(sit2After!.currentEstimatedState.condition).toBe('Healthy');
  });

  it('E. widens uncertainty and lowers agreement & epistemic reliability when inspection evidence conflicts with sensor observations (Scenario 3)', async () => {
    const eng3 = new SimulationEngine({
      ...defaultSimulationConfig,
      seed: 1,
      initialDegradation: 0.35,
      p: 1.5,
      conflictingEvidence: true,
      closedLoopInspection: true,
      inspectionQuality: 'Conflicting',
      sensorAvailability: {
        dropoutProbability: 0.8,
        prolongedDropoutDay: 1,
        prolongedDropoutDuration: 10,
        targetSensors: ['Vibration', 'Temperature', 'Stress', 'Power']
      }
    });
    const prov3 = new SimulationDataProvider(eng3);

    eng3.step(); // Day 1
    const sit3Before = await prov3.getDecisionSituation('ast-sim-001');
    const rel3Before = calculateEpistemicReliability({
      decisionId: 'dec-3-b',
      simulationDay: 1,
      scenarioId: defaultSimulationConfig.scenarioId,
      assetId: 'ast-sim-001',
      decisionSituation: sit3Before!
    });
    const widthBefore = sit3Before!.currentEstimatedState.range!.upperBound - sit3Before!.currentEstimatedState.range!.lowerBound;

    await prov3.saveIntervention({
      interventionId: 'int-s3',
      decisionId: 'dec-s3',
      simulationDay: 1,
      interventionType: 'Information Gathering',
      targetAssetId: 'ast-sim-001',
      requestedAt: 'Day 1',
      status: 'Pending',
      sourceAlternativeId: 'alt-inspect'
    });
    eng3.step();
    eng3.step();

    const insp = eng3.getState().inspectionResults![0];
    // Conflicting mode does not automatically verify every channel
    const verifiedCount = insp.sensorVerifications.filter(v => v.verifiedWorking).length;
    expect(verifiedCount).toBeLessThan(6);
    expect(insp.anomalyConfirmation.contradictionResolved).toBe(false);

    const sit3After = await prov3.getDecisionSituation('ast-sim-001');
    const est3After = sit3After!.currentEstimatedState;
    const widthAfter = est3After.range!.upperBound - est3After.range!.lowerBound;

    // Uncertainty widens, agreement drops to Conflicting, confidence drops to Low, and reliability decreases
    expect(widthAfter).toBeGreaterThan(widthBefore);
    expect(est3After.evidenceAgreement).toBe('Conflicting');
    expect(est3After.confidenceLevel).toBe('Low');

    const rel3After = calculateEpistemicReliability({
      decisionId: 'dec-3-a',
      simulationDay: 3,
      scenarioId: defaultSimulationConfig.scenarioId,
      assetId: 'ast-sim-001',
      decisionSituation: sit3After!
    });
    expect(rel3After.reliabilityScore).toBeLessThan(rel3Before.reliabilityScore);
  });

  it('F. classifies variance accurately immediately below, at, and above all candidate thresholds and for representative [0, 1] source disagreements', () => {
    expect(DISAGREEMENT_VARIANCE_THRESHOLDS).toEqual({
      strongMax: 0.015,
      moderateMax: 0.040,
      weakMax: 0.075
    });

    // Boundary 1: 0.015 (Strong vs Moderate)
    expect(classifyEvidenceAgreement(0.0149, 2)).toBe('Strong');
    expect(classifyEvidenceAgreement(0.0150, 2)).toBe('Moderate');
    expect(classifyEvidenceAgreement(0.0151, 2)).toBe('Moderate');

    // Boundary 2: 0.040 (Moderate vs Weak)
    expect(classifyEvidenceAgreement(0.0399, 2)).toBe('Moderate');
    expect(classifyEvidenceAgreement(0.0400, 2)).toBe('Weak');
    expect(classifyEvidenceAgreement(0.0401, 2)).toBe('Weak');

    // Boundary 3: 0.075 (Weak vs Conflicting)
    expect(classifyEvidenceAgreement(0.0749, 2)).toBe('Weak');
    expect(classifyEvidenceAgreement(0.0750, 2)).toBe('Conflicting');
    expect(classifyEvidenceAgreement(0.0751, 2)).toBe('Conflicting');

    // Representative [0, 1] source disagreements (for two equal-weight modalities, Var = 0.25 * (d1 - d2)^2)
    // 1. Small disagreement: d1 = 0.40, d2 = 0.50 (delta = 0.10 -> Var = 0.0025 < 0.015) -> Strong
    expect(classifyEvidenceAgreement(0.25 * Math.pow(0.40 - 0.50, 2), 2)).toBe('Strong');
    // 2. Moderate disagreement: d1 = 0.30, d2 = 0.60 (delta = 0.30 -> Var = 0.0225 in [0.015, 0.040)) -> Moderate
    expect(classifyEvidenceAgreement(0.25 * Math.pow(0.30 - 0.60, 2), 2)).toBe('Moderate');
    // 3. Weak agreement: d1 = 0.25, d2 = 0.70 (delta = 0.45 -> Var = 0.0506 in [0.040, 0.075)) -> Weak
    expect(classifyEvidenceAgreement(0.25 * Math.pow(0.25 - 0.70, 2), 2)).toBe('Weak');
    // 4. Severe disagreement: d1 = 0.16, d2 = 0.82 (delta = 0.66 -> Var = 0.1089 >= 0.075) -> Conflicting
    expect(classifyEvidenceAgreement(0.25 * Math.pow(0.16 - 0.82, 2), 2)).toBe('Conflicting');
  });

  it('H. enforces a finite validity/recency window so inspection evidence expires and is not permanently authoritative', async () => {
    const validityWindowDays = 3;
    const engine = new SimulationEngine({
      ...lowReliabilityBaseConfig,
      closedLoopInspection: true,
      inspectionValidityDays: validityWindowDays
    });
    const provider = new SimulationDataProvider(engine);

    engine.step();
    await provider.saveIntervention({
      interventionId: 'int-expiry-test',
      decisionId: 'dec-expiry-1',
      simulationDay: 1,
      interventionType: 'Information Gathering',
      targetAssetId: 'ast-sim-001',
      requestedAt: new Date().toISOString(),
      status: 'Pending',
      sourceAlternativeId: 'alt-inspect'
    });

    engine.step();
    engine.step(); // Day 3 (inspection completes)

    const sitAtCompletion = await provider.getDecisionSituation('ast-sim-001');
    const relAtCompletion = calculateEpistemicReliability({
      decisionId: 'dec-d3',
      simulationDay: 3,
      scenarioId: lowReliabilityBaseConfig.scenarioId,
      assetId: 'ast-sim-001',
      decisionSituation: sitAtCompletion!
    });
    expect(relAtCompletion.reliabilityLevel).toBe('High');
    expect(sitAtCompletion!.currentEstimatedState.stateIndicators['Inspection Wear']).toBeDefined();

    // Advance 4 more days (to Day 7, age = 7 - 3 = 4 > validityWindowDays = 3)
    engine.step(); // Day 4
    engine.step(); // Day 5
    engine.step(); // Day 6
    engine.step(); // Day 7 (expired)

    const sitExpired = await provider.getDecisionSituation('ast-sim-001');
    expect(sitExpired!.currentEstimatedState.stateIndicators['Inspection Wear']).toBeUndefined();
    expect(sitExpired!.currentEstimatedState.informationGaps.length).toBeGreaterThan(0);

    const relExpired = calculateEpistemicReliability({
      decisionId: 'dec-d7',
      simulationDay: 7,
      scenarioId: lowReliabilityBaseConfig.scenarioId,
      assetId: 'ast-sim-001',
      decisionSituation: sitExpired!
    });
    expect(relExpired.reliabilityScore).toBeLessThan(relAtCompletion.reliabilityScore);
    expect(['Low', 'Insufficient']).toContain(relExpired.reliabilityLevel);
  });

  it('I, J & K. guarantees deterministic inspection quality modes under inspectionPrng, GroundTruth isolation, and main PRNG trajectory invariance', async () => {
    const modes: Array<'Standard' | 'Noisy' | 'Conflicting'> = ['Standard', 'Noisy', 'Conflicting'];
    const engineOpen = new SimulationEngine({ ...lowReliabilityBaseConfig, closedLoopInspection: false });
    engineOpen.step();
    engineOpen.applyIntervention({
      interventionId: 'int-1',
      decisionId: 'dec-1',
      simulationDay: 1,
      interventionType: 'Information Gathering',
      targetAssetId: 'ast-sim-001',
      requestedAt: 'Day 1',
      status: 'Pending',
      sourceAlternativeId: 'alt-inspect'
    });
    for (let d = 2; d <= 10; d++) engineOpen.step();

    for (const mode of modes) {
      const engA = new SimulationEngine({ ...lowReliabilityBaseConfig, closedLoopInspection: true, inspectionQuality: mode });
      const engB = new SimulationEngine({ ...lowReliabilityBaseConfig, closedLoopInspection: true, inspectionQuality: mode });

      engA.step();
      engB.step();

      const inv = {
        interventionId: 'int-1',
        decisionId: 'dec-1',
        simulationDay: 1,
        interventionType: 'Information Gathering' as const,
        targetAssetId: 'ast-sim-001',
        requestedAt: 'Day 1',
        status: 'Pending' as const,
        sourceAlternativeId: 'alt-inspect'
      };
      engA.applyIntervention(inv);
      engB.applyIntervention(inv);

      for (let d = 2; d <= 10; d++) {
        engA.step();
        engB.step();
      }

      // I. Deterministic under inspectionPrng across identical runs
      expect(engA.getState().inspectionResults).toEqual(engB.getState().inspectionResults);

      // J. GroundTruth is never exposed in InspectionResult or Evidence
      const insp = engA.getState().inspectionResults![0];
      const gtAtDay3 = engA.getState().groundTruth[3];
      expect(insp.physicalObservation.observedWearIndex).not.toBe(gtAtDay3.degradation);
      expect((insp as any).groundTruth).toBeUndefined();

      const prov = new SimulationDataProvider(engA);
      const evs = await prov.getEvidence('ast-sim-001');
      for (const ev of evs) {
        expect((ev as any).groundTruth).toBeUndefined();
        expect((ev.provenance as any).groundTruth).toBeUndefined();
      }

      // K. Main simulation PRNG trajectory (groundTruth and sensor observations) is 100% invariant
      expect(engA.getState().groundTruth).toEqual(engineOpen.getState().groundTruth);
      expect(engA.getState().observations).toEqual(engineOpen.getState().observations);
    }

    // Verify Conflicting mode across seeds does not fabricate an identical outcome on every seed
    const conflictingOutcomes = new Set<string>();
    for (let s = 1; s <= 12; s++) {
      const eng = new SimulationEngine({ ...lowReliabilityBaseConfig, seed: s, closedLoopInspection: true, inspectionQuality: 'Conflicting' });
      eng.step();
      eng.applyIntervention({
        interventionId: 'int-c',
        decisionId: 'dec-c',
        simulationDay: 1,
        interventionType: 'Information Gathering',
        targetAssetId: 'ast-sim-001',
        requestedAt: 'Day 1',
        status: 'Pending',
        sourceAlternativeId: 'alt-inspect'
      });
      eng.step();
      eng.step();
      conflictingOutcomes.add(eng.getState().inspectionResults![0].measurementConfidence);
    }
    expect(conflictingOutcomes.size).toBeGreaterThan(1);
  });

  it('L. preserves 100% Experiment A backward compatibility when closedLoopInspection is default (false)', async () => {
    const policies = [
      new AegisAdaptivePolicy(),
      new AegisAdaptiveUrgencyOnlyPolicy(),
      new AegisStage4DPolicy()
    ];

    const runs = await ComparativeExperimentRunner.runUrgencyEpistemicMatrix(
      'exp-a-backward-compat',
      defaultSimulationConfig,
      policies,
      [1]
    );

    expect(runs).toHaveLength(24);
    const highLowAdaptive = runs.find(
      r => r.policyId === 'aegis-adaptive-v0.1' && r.requestedUrgencyCondition?.conditionName === 'HighUrgency-LowReliability'
    )!;
    expect(highLowAdaptive.actualEpistemicReliabilityScore).toBe(52);
    expect(highLowAdaptive.actualEpistemicReliabilityBand).toBe('Low');
    expect(highLowAdaptive.decisionActionPosture).toBe('Escalate');
    expect(highLowAdaptive.numberOfInformationRequests).toBe(30);
  });
});
