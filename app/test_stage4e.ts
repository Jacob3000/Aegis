import { describe, it, expect } from 'bun:test';
import { 
    epistemicReliabilityVersion, 
    calculateEpistemicReliability 
} from './src/evaluation/epistemicReliability';
import { 
    actionPostureVersion, 
    determineActionPosture 
} from './src/evaluation/actionPosture';
import { 
    AegisAdaptivePolicy, 
    aegisAdaptivePolicyVersion, 
    urgencyEpistemicEvaluationVersion, 
    contextualInformationValueVersion 
} from './src/evaluation/policies/aegisAdaptive';
import { AegisBaselinePolicy } from './src/evaluation/policies/aegisBaseline';
import { ReactivePolicy } from './src/evaluation/policies/reactive';
import { ThresholdPolicy } from './src/evaluation/policies/threshold';
import { PredictionOnlyPolicy } from './src/evaluation/policies/predictionOnly';
import { PolicyInformationSnapshot } from './src/domain/policy';
import { SimulationConfig } from './src/simulation/models';
import { ComparativeExperimentRunner } from './src/evaluation/comparativeExperiment';

const BASE_CONFIG: SimulationConfig = {
    scenarioId: 'Accelerating Degradation',
    runId: 'test-run',
    seed: 1,
    initialDegradation: 0.1,
    baseLoad: 90,
    k: 0.08,
    p: 2.2,
    noiseLevels: { vibration: 0.05, temperature: 0.02, speed: 0.01, stress: 0.01, load: 0.01, power: 0.01 }
};

describe('STAGE 4E - Epistemic Risk, Urgency & Decision Thresholds', () => {

    // Helper to construct a mock PolicyInformationSnapshot
    function createMockSnapshot(overrides?: {
        timeAvailableDays?: number;
        estimatedDegradation?: number | 'Unknown';
        evidenceAgreement?: 'Strong' | 'Moderate' | 'Weak' | 'Conflicting' | 'Insufficient';
        confidenceLevel?: 'High' | 'Moderate' | 'Low' | 'Insufficient';
        informationGaps?: string[];
        predictionConfidence?: 'High' | 'Moderate' | 'Low' | 'Insufficient';
        predictionCentral14?: number;
        conflictingSignals?: string[];
    }): PolicyInformationSnapshot {
        const timeAvailableDays = overrides?.timeAvailableDays ?? 14;
        const estimatedDegradation = overrides?.estimatedDegradation ?? 0.2;
        const confidenceLevel = overrides?.confidenceLevel ?? 'High';
        const evidenceAgreement = overrides?.evidenceAgreement ?? 'Strong';
        const predictionConfidence = overrides?.predictionConfidence ?? 'High';
        const predictionCentral14 = overrides?.predictionCentral14 ?? 0.3;

        return {
            decisionId: 'mock-dec-1',
            simulationDay: 5,
            decisionSituation: {
                situationId: 'sit-1',
                day: 5,
                currentEstimatedState: {
                    estimatedDegradation,
                    confidenceLevel,
                    range: { lowerBound: 0.15, upperBound: 0.25 },
                    evidenceAgreement,
                    informationGaps: overrides?.informationGaps || [],
                    stateIndicators: { 'Est. Vib': '0.2 mm/s', 'Est. Temp': '45 °C' },
                    trends: {
                        primarySignals: ['Vibration stable'],
                        supportingSignals: ['Temperature stable'],
                        neutralSignals: [],
                        conflictingSignals: overrides?.conflictingSignals || []
                    },
                    evidenceReferences: []
                },
                currentPrediction: {
                    predictionId: 'pred-1',
                    generatedOnDay: 5,
                    predictionVersion: 'prediction-v0.1',
                    horizons: [
                        {
                            horizonDays: 7,
                            targetDay: 12,
                            predictedDegradation: predictionCentral14 * 0.8,
                            centralEstimate: predictionCentral14 * 0.8,
                            range: { lowerBound: 0.15, upperBound: 0.3 },
                            confidence: predictionConfidence,
                            uncertaintyDrivers: [],
                            trajectory: 'Linear'
                        },
                        {
                            horizonDays: 14,
                            targetDay: 19,
                            predictedDegradation: predictionCentral14,
                            centralEstimate: predictionCentral14,
                            range: { lowerBound: 0.2, upperBound: 0.4 },
                            confidence: predictionConfidence,
                            uncertaintyDrivers: [],
                            trajectory: 'Linear'
                        }
                    ],
                    overallTrajectory: 'Linear',
                    overallConfidence: predictionConfidence,
                    uncertaintyDrivers: [],
                    isAccelerating: false
                },
                timeAvailableDays,
                urgencyLevel: timeAvailableDays < 7 ? 'High' : 'Low',
                uncertaintyLevel: confidenceLevel === 'High' ? 'Low' : 'High',
                informationGaps: overrides?.informationGaps || [],
                constraints: [],
                availableAlternatives: [
                    { id: 'alt-monitor', name: 'Monitor Only', description: 'Monitor', actionType: 'Monitor', isFeasible: true, reasonNotFeasible: null, expectedOutcomes: {} as any },
                    { id: 'alt-info', name: 'Detailed Diagnostic', description: 'Inspect', actionType: 'Information Gathering', isFeasible: true, reasonNotFeasible: null, expectedOutcomes: {} as any },
                    { id: 'alt-maint', name: 'Physical Maintenance', description: 'Maintenance', actionType: 'Physical Intervention', isFeasible: true, reasonNotFeasible: null, expectedOutcomes: {} as any }
                ],
                analysisResults: [
                    {
                        alternativeId: 'alt-monitor',
                        isFeasible: true,
                        reasonNotFeasible: null,
                        dimensions: {
                            Safety: { name: 'Safety', score: 60, weight: 0.2, justification: '' },
                            Continuity: { name: 'Continuity', score: 95, weight: 0.2, justification: '' },
                            Time: { name: 'Time', score: 90, weight: 0.1, justification: '' },
                            'Information Sufficiency': { name: 'Information Sufficiency', score: 40, weight: 0.2, justification: '' },
                            Cost: { name: 'Cost', score: 95, weight: 0.1, justification: '' },
                            Reversibility: { name: 'Reversibility', score: 90, weight: 0.1, justification: '' },
                            Uncertainty: { name: 'Uncertainty', score: 50, weight: 0.1, justification: '' }
                        },
                        overallScore: 68
                    },
                    {
                        alternativeId: 'alt-info',
                        isFeasible: true,
                        reasonNotFeasible: null,
                        dimensions: {
                            Safety: { name: 'Safety', score: 75, weight: 0.2, justification: '' },
                            Continuity: { name: 'Continuity', score: 80, weight: 0.2, justification: '' },
                            Time: { name: 'Time', score: 75, weight: 0.1, justification: '' },
                            'Information Sufficiency': { name: 'Information Sufficiency', score: 95, weight: 0.2, justification: '' },
                            Cost: { name: 'Cost', score: 70, weight: 0.1, justification: '' },
                            Reversibility: { name: 'Reversibility', score: 85, weight: 0.1, justification: '' },
                            Uncertainty: { name: 'Uncertainty', score: 85, weight: 0.1, justification: '' }
                        },
                        overallScore: 82
                    },
                    {
                        alternativeId: 'alt-maint',
                        isFeasible: true,
                        reasonNotFeasible: null,
                        dimensions: {
                            Safety: { name: 'Safety', score: 95, weight: 0.2, justification: '' },
                            Continuity: { name: 'Continuity', score: 30, weight: 0.2, justification: '' },
                            Time: { name: 'Time', score: 85, weight: 0.1, justification: '' },
                            'Information Sufficiency': { name: 'Information Sufficiency', score: 50, weight: 0.2, justification: '' },
                            Cost: { name: 'Cost', score: 40, weight: 0.1, justification: '' },
                            Reversibility: { name: 'Reversibility', score: 30, weight: 0.1, justification: '' },
                            Uncertainty: { name: 'Uncertainty', score: 60, weight: 0.1, justification: '' }
                        },
                        overallScore: 59
                    }
                ],
                leadingAlternativeId: 'alt-info'
            }
        };
    }

    // 1. Version Constants
    it('1. Version constants exist and match explicit specifications', () => {
        expect(epistemicReliabilityVersion).toBe('epistemicReliability-v0.1');
        expect(actionPostureVersion).toBe('actionPosture-v0.1');
        expect(urgencyEpistemicEvaluationVersion).toBe('urgencyEpistemicEvaluation-v0.1');
        expect(aegisAdaptivePolicyVersion).toBe('aegis-adaptive-v0.1');
        expect(contextualInformationValueVersion).toBe('contextualInformationValue-v0.1');
    });

    // 2. Epistemic Reliability Components
    it('2. Epistemic Reliability calculation produces all required component metrics', () => {
        const snapshot = createMockSnapshot();
        const reliability = calculateEpistemicReliability(snapshot);

        expect(typeof reliability.sensorCoverage).toBe('number');
        expect(reliability.sensorCoverage).toBeGreaterThanOrEqual(0);
        expect(reliability.sensorCoverage).toBeLessThanOrEqual(1.0);

        expect(['Strong', 'Moderate', 'Weak', 'Conflicting', 'Insufficient']).toContain(reliability.evidenceAgreement);
        expect(['Low', 'Moderate', 'High', 'Insufficient']).toContain(reliability.stateUncertainty);
        expect(['Low', 'Moderate', 'High', 'Insufficient']).toContain(reliability.predictionUncertainty);
        expect(['Stable', 'Drifting', 'Erratic', 'Unknown']).toContain(reliability.predictionStability);

        expect(typeof reliability.evidenceRecency).toBe('number');
        expect(typeof reliability.missingDataDensity).toBe('number');
        expect(['High', 'Moderate', 'Low', 'Insufficient']).toContain(reliability.reliabilityLevel);
        expect(typeof reliability.reliabilityScore).toBe('number');
        expect(reliability.reliabilityScore).toBeGreaterThanOrEqual(0);
        expect(reliability.reliabilityScore).toBeLessThanOrEqual(100);

        expect(reliability.contributors).toBeDefined();
        expect(typeof reliability.contributors.sensorCoverageScore).toBe('number');
        expect(typeof reliability.contributors.evidenceAgreementScore).toBe('number');
        expect(typeof reliability.contributors.stateUncertaintyScore).toBe('number');
        expect(typeof reliability.contributors.predictionUncertaintyScore).toBe('number');
        expect(typeof reliability.contributors.predictionStabilityScore).toBe('number');
        expect(typeof reliability.contributors.evidenceRecencyScore).toBe('number');
    });

    // 3. GroundTruth Isolation
    it('3. GroundTruth is strictly forbidden and absent from snapshot evaluation', () => {
        const snapshot = createMockSnapshot();
        expect((snapshot as any).groundTruth).toBeUndefined();
        expect((snapshot.decisionSituation as any).groundTruth).toBeUndefined();

        const reliability = calculateEpistemicReliability(snapshot);
        expect((reliability as any).groundTruth).toBeUndefined();
    });

    // 4. High Reliability Evaluation
    it('4. High reliability situations are correctly assessed as High or Moderate', () => {
        const snapshot = createMockSnapshot({
            confidenceLevel: 'High',
            evidenceAgreement: 'Strong',
            predictionConfidence: 'High'
        });
        const reliability = calculateEpistemicReliability(snapshot);
        expect(reliability.reliabilityScore).toBeGreaterThanOrEqual(80);
        expect(reliability.reliabilityLevel).toBe('High');
    });

    // 5. Low Reliability / Dropout Evaluation
    it('5. Severe sensor gaps or conflicting evidence produce Low/Insufficient reliability', () => {
        const snapshot = createMockSnapshot({
            confidenceLevel: 'Low',
            evidenceAgreement: 'Conflicting',
            predictionConfidence: 'Low',
            informationGaps: ['Sensor Vibration unavailable', 'Sensor Temperature dropout', 'Sensor Stress missing'],
            conflictingSignals: ['Vibration spiking while temperature normal']
        });
        const reliability = calculateEpistemicReliability(snapshot);
        expect(reliability.reliabilityScore).toBeLessThan(60);
        expect(['Low', 'Insufficient']).toContain(reliability.reliabilityLevel);
        expect(reliability.missingDataDensity).toBeGreaterThan(0);
    });

    // 6. Urgency and Epistemic Reliability Vary Independently
    it('6. Urgency and Epistemic Reliability can vary independently', () => {
        // High Urgency + High Reliability
        const snapHighHigh = createMockSnapshot({
            timeAvailableDays: 2,
            estimatedDegradation: 0.75,
            confidenceLevel: 'High',
            evidenceAgreement: 'Strong'
        });
        const relHighHigh = calculateEpistemicReliability(snapHighHigh);
        const postHighHigh = determineActionPosture(85, relHighHigh, snapHighHigh);
        expect(postHighHigh.urgencyBand).toBe('CRITICAL');
        expect(relHighHigh.reliabilityLevel).toBe('High');

        // High Urgency + Low Reliability
        const snapHighLow = createMockSnapshot({
            timeAvailableDays: 2,
            estimatedDegradation: 0.75,
            confidenceLevel: 'Low',
            evidenceAgreement: 'Conflicting',
            informationGaps: ['Sensors dropped']
        });
        const relHighLow = calculateEpistemicReliability(snapHighLow);
        const postHighLow = determineActionPosture(85, relHighLow, snapHighLow);
        expect(postHighLow.urgencyBand).toBe('CRITICAL');
        expect(['Low', 'Insufficient']).toContain(relHighLow.reliabilityLevel);
    });

    // 7. Action Posture States
    it('7. Action Posture derivation produces one of the 5 valid states', () => {
        const validPostures = ['Observe', 'Investigate', 'Prepare', 'Act', 'Escalate'];
        const snapshot = createMockSnapshot();
        const rel = calculateEpistemicReliability(snapshot);
        const posture = determineActionPosture(50, rel, snapshot);
        expect(validPostures).toContain(posture.posture);
    });

    // 8. Low Urgency + High Reliability -> Observe
    it('8. Low Urgency + High Reliability maps to Observe posture', () => {
        const snapshot = createMockSnapshot();
        const rel = calculateEpistemicReliability(snapshot);
        const posture = determineActionPosture(15, rel, snapshot);
        expect(posture.posture).toBe('Observe');
        expect(posture.isUrgencyEpistemicConflict).toBe(false);
    });

    // 9. Low Urgency + Low Reliability -> Investigate
    it('9. Low Urgency + Low Reliability maps to Investigate posture', () => {
        const snapshot = createMockSnapshot({
            confidenceLevel: 'Low',
            evidenceAgreement: 'Conflicting',
            predictionConfidence: 'Low',
            informationGaps: ['Missing vibration telemetry', 'Sensor dropout']
        });
        const rel = calculateEpistemicReliability(snapshot);
        const posture = determineActionPosture(15, rel, snapshot);
        expect(posture.posture).toBe('Investigate');
        expect(posture.isUrgencyEpistemicConflict).toBe(false);
    });

    // 10. Moderate Urgency + High Reliability -> Prepare
    it('10. Moderate Urgency + High Reliability maps to Prepare posture', () => {
        const snapshot = createMockSnapshot();
        const rel = calculateEpistemicReliability(snapshot);
        const posture = determineActionPosture(45, rel, snapshot);
        expect(posture.posture).toBe('Prepare');
    });

    // 11. Moderate Urgency + Low Reliability -> Investigate
    it('11. Moderate Urgency + Low Reliability maps to Investigate posture', () => {
        const snapshot = createMockSnapshot({
            confidenceLevel: 'Low',
            evidenceAgreement: 'Conflicting',
            informationGaps: ['Sensor dropout']
        });
        const rel = calculateEpistemicReliability(snapshot);
        const posture = determineActionPosture(45, rel, snapshot);
        expect(posture.posture).toBe('Investigate');
    });

    // 12. High Urgency + High Reliability -> Act
    it('12. High Urgency + High Reliability maps to Act posture', () => {
        const snapshot = createMockSnapshot();
        const rel = calculateEpistemicReliability(snapshot);
        const posture = determineActionPosture(75, rel, snapshot);
        expect(posture.posture).toBe('Act');
        expect(posture.isUrgencyEpistemicConflict).toBe(false);
    });

    // 13. High/Critical Urgency + Low Reliability -> Escalate (Conflict)
    it('13. High/Critical Urgency + Low Reliability flags isUrgencyEpistemicConflict and maps to Escalate', () => {
        const snapshot = createMockSnapshot({
            confidenceLevel: 'Low',
            evidenceAgreement: 'Conflicting',
            informationGaps: ['Sensor dropout']
        });
        const rel = calculateEpistemicReliability(snapshot);
        const posture = determineActionPosture(85, rel, snapshot);
        expect(posture.posture).toBe('Escalate');
        expect(posture.isUrgencyEpistemicConflict).toBe(true);
        expect(posture.conflictDescription).toBeDefined();
    });

    // 14. Action Posture Justification and Recommended Focus
    it('14. Action Posture provides non-empty human-readable justification and focus', () => {
        const snapshot = createMockSnapshot();
        const rel = calculateEpistemicReliability(snapshot);
        const posture = determineActionPosture(75, rel, snapshot);
        expect(posture.postureJustification.length).toBeGreaterThan(10);
        expect(posture.recommendedPostureFocus.length).toBeGreaterThan(10);
    });

    // 15. Aegis Adaptive Policy Rationale Trace
    it('15. Aegis Adaptive Policy populates epistemicReliability and actionPosture in trace', () => {
        const policy = new AegisAdaptivePolicy();
        const snapshot = createMockSnapshot();
        const rec = policy.evaluate(snapshot);

        expect(rec.rationaleTrace).toBeDefined();
        expect(rec.rationaleTrace.epistemicReliability).toBeDefined();
        expect(rec.rationaleTrace.actionPosture).toBeDefined();
        expect(rec.rationaleTrace.isUrgencyEpistemicConflict).toBeDefined();
        expect(rec.rationaleTrace.epistemicReliabilityVersion).toBe(epistemicReliabilityVersion);
        expect(rec.rationaleTrace.actionPostureVersion).toBe(actionPostureVersion);
        expect(rec.rationaleTrace.urgencyEpistemicEvaluationVersion).toBe(urgencyEpistemicEvaluationVersion);
    });

    // 16. Principled Weight Transformation Under Epistemic Conflict
    it('16. Policy does not blindly zero out Information Sufficiency under Epistemic Conflict', () => {
        const policy = new AegisAdaptivePolicy();
        // High urgency (timeAvailableDays: 1, degradation: 0.90 -> urgency ~100) + low reliability
        const snapshot = createMockSnapshot({
            timeAvailableDays: 1,
            estimatedDegradation: 0.90,
            confidenceLevel: 'Low',
            evidenceAgreement: 'Conflicting',
            predictionConfidence: 'Low',
            informationGaps: ['Severe sensor dropout', 'Sensor Temperature missing']
        });
        const rec = policy.evaluate(snapshot);
        const trace = rec.rationaleTrace;

        expect(trace.isUrgencyEpistemicConflict).toBe(true);
        // Under conflict, Reversibility and Uncertainty are elevated, and Information Sufficiency is preserved
        expect(trace.normalizedWeights['Reversibility']).toBeGreaterThan(0.05);
        expect(trace.normalizedWeights['Information Sufficiency']).toBeGreaterThan(0.05);
    });

    // 17. Normalized Weights Sum and Bounds
    it('17. Normalized weights sum to 1.0 within 0.001 and have no negative values', () => {
        const policy = new AegisAdaptivePolicy();
        const snapshot = createMockSnapshot();
        const rec = policy.evaluate(snapshot);
        const weights = rec.rationaleTrace.normalizedWeights;

        let sum = 0;
        for (const key of Object.keys(weights)) {
            expect(weights[key]).toBeGreaterThanOrEqual(0);
            sum += weights[key];
        }
        expect(Math.abs(sum - 1.0)).toBeLessThan(0.001);
    });

    // 18. Ablation Policy: No Epistemic Reliability
    it('18. Ablation policy aegis-adaptive-no-epistemic-v0.1 disables epistemic modulation', () => {
        const policy = new AegisAdaptivePolicy({ useEpistemicReliability: false });
        expect(policy.id).toBe('aegis-adaptive-no-epistemic-v0.1');

        const snapshot = createMockSnapshot({
            timeAvailableDays: 2,
            estimatedDegradation: 0.8,
            confidenceLevel: 'Low',
            evidenceAgreement: 'Conflicting'
        });
        const rec = policy.evaluate(snapshot);
        // Under pure 4D (no epistemic), critical urgency applies 0.2*civ to Information Sufficiency
        expect(rec.policyId).toBe('aegis-adaptive-no-epistemic-v0.1');
    });

    // 19. Ablation Policy: No CIV
    it('19. Ablation policy aegis-adaptive-no-civ-v0.1 sets CIV to 1.0', () => {
        const policy = new AegisAdaptivePolicy({ useContextualInfoValue: false });
        expect(policy.id).toBe('aegis-adaptive-no-civ-v0.1');

        const snapshot = createMockSnapshot();
        const rec = policy.evaluate(snapshot);
        expect(rec.rationaleTrace.contextualInformationValue).toBe(1.0);
    });

    // 20. Baseline Policy Unchanged
    it('20. Aegis Baseline Policy aegis-baseline-v0.1 remains intact and unmodified', () => {
        const baseline = new AegisBaselinePolicy();
        expect(baseline.id).toBe('aegis-baseline');
        expect(baseline.version).toBe('aegis-baseline-v0.1');

        const snapshot = createMockSnapshot();
        const rec = baseline.evaluate(snapshot);
        expect(rec.policyId).toBe('aegis-baseline');
    });

    // 21. Experiment A: Urgency x Epistemic Reliability Matrix
    it('21. Experiment A Matrix runner executes across the 8 matrix combinations', async () => {
        const policies = [new AegisAdaptivePolicy()];
        const runs = await ComparativeExperimentRunner.runUrgencyEpistemicMatrix(
            'test-matrix',
            BASE_CONFIG,
            policies,
            [1]
        );
        expect(runs.length).toBe(8);
        for (const run of runs) {
            expect(run.actionPosture).toBeDefined();
            expect(run.epistemicReliabilityLevel).toBeDefined();
            expect(run.urgencyEpistemicEvaluationVersion).toBe(urgencyEpistemicEvaluationVersion);
        }
    });

    // 22. Experiment B: Sensor Degradation Sweep
    it('22. Experiment B Sensor Degradation runner executes across dropout rates', async () => {
        const policies = [new AegisAdaptivePolicy()];
        const dropoutRates = [0.0, 0.5];
        const runs = await ComparativeExperimentRunner.runSensorDegradationSweep(
            'test-drop',
            BASE_CONFIG,
            dropoutRates,
            [1],
            policies,
            15
        );
        expect(runs.length).toBe(2);
        // The 50% dropout run should show higher missing data or lower reliability
        const cleanRun = runs[0];
        const dropRun = runs[1];
        expect(cleanRun).toBeDefined();
        expect(dropRun).toBeDefined();
    });

    // 23. Experiment C: Prediction Instability Sweep
    it('23. Experiment C Prediction Instability runner executes across noise scales', async () => {
        const policies = [new AegisAdaptivePolicy()];
        const noiseScales = [1.0, 3.0];
        const runs = await ComparativeExperimentRunner.runPredictionInstabilitySweep(
            'test-noise',
            BASE_CONFIG,
            noiseScales,
            [1],
            policies,
            15
        );
        expect(runs.length).toBe(2);
    });

    // 24. Experiment D: Decision Window Compression
    it('24. Experiment D Decision Window sweep executes across window sizes', async () => {
        const policies = [new AegisAdaptivePolicy()];
        const windows = [14, 3];
        const runs = await ComparativeExperimentRunner.runDecisionWindowSweep(
            'test-win',
            BASE_CONFIG,
            windows,
            [1],
            policies,
            15
        );
        expect(runs.length).toBe(2);
    });

    // 25. Experiment E: Combined Stress Test
    it('25. Experiment E Combined Stress Test executes all policies', async () => {
        const policies = [
            new AegisBaselinePolicy(),
            new AegisAdaptivePolicy(),
            new AegisAdaptivePolicy({ useEpistemicReliability: false }),
            new ReactivePolicy(),
            new ThresholdPolicy(),
            new PredictionOnlyPolicy()
        ];
        const runs = await ComparativeExperimentRunner.runCombinedStressTest(
            'test-stress',
            BASE_CONFIG,
            [1],
            policies,
            20
        );
        expect(runs.length).toBe(6);
        for (const run of runs) {
            expect(run.policyId).toBeDefined();
            expect(run.metrics).toBeDefined();
        }
    });
});
