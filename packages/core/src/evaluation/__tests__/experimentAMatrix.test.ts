import { describe, it, expect } from 'vitest';
import { ComparativeExperimentRunner } from '../comparativeExperiment';
import { AegisAdaptivePolicy, AegisAdaptiveUrgencyOnlyPolicy } from '../policies/aegisAdaptive';
import { AegisStage4DPolicy } from '../policies/aegisStage4D';
import { AegisBaselinePolicy } from '../policies/aegisBaseline';
import { defaultSimulationConfig } from '../../simulation/models';
import { calculateResearchUrgency } from '../decisionUrgency';
import { PolicyInformationSnapshot } from '../../domain/policy';

describe('Experiment A — Urgency × Epistemic Reliability Matrix (Small Experiment: 1 Seed × 8 Conditions × 3 Policies = 24 Runs)', () => {
    it('genuinely generates all four urgency levels and both reliability levels across the 8 conditions for the 3 separated policies', async () => {
        const policies = [
            new AegisAdaptivePolicy(), // Full Stage 4E (aegis-adaptive-v0.1)
            new AegisAdaptiveUrgencyOnlyPolicy(), // Urgency-Only Ablation (aegis-adaptive-urgency-only-v0.1)
            new AegisStage4DPolicy() // True Stage 4D Baseline (aegis-stage4d-v0.1)
        ];

        const runs = await ComparativeExperimentRunner.runUrgencyEpistemicMatrix(
            'test-exp-a-matrix-24',
            defaultSimulationConfig,
            policies,
            [1]
        );

        // 8 conditions * 3 policies * 1 seed = 24 runs
        expect(runs).toHaveLength(24);

        // Collect unique urgency values, urgency bands, and reliability levels
        const urgencyIndicators = new Set<number>();
        const urgencyBands = new Set<string>();
        const conditionNames = new Set<string>();

        // Map condition name to observed metrics for verification
        const full4EMap = new Map<string, any>();
        const urgencyOnlyMap = new Map<string, any>();
        const stage4DMap = new Map<string, any>();

        for (const run of runs) {
            const cond = run.requestedUrgencyCondition;
            expect(cond).toBeDefined();
            conditionNames.add(cond!.conditionName);

            // 1. Verify snapshot contains controlled urgency and requested condition
            expect(run.decisionTimeSnapshot).toBeDefined();
            expect(run.decisionTimeSnapshot?.controlledUrgency).toBe(cond!.targetUrgency);
            expect(run.decisionTimeSnapshot?.requestedUrgencyCondition).toEqual(cond);

            // 2. Verify run top-level fields
            expect(run.controlledUrgency).toBe(cond!.targetUrgency);
            expect(run.decisionUrgencyIndicator).toBe(cond!.targetUrgency);
            expect(run.requestedUrgencyCondition).toEqual(cond);

            urgencyIndicators.add(run.decisionUrgencyIndicator!);
            urgencyBands.add(cond!.urgencyBand);

            // 3. Verify rationale trace exposes requested condition and resulting urgency
            expect(run.rationaleTrace).toBeDefined();
            expect(run.rationaleTrace.requestedUrgencyCondition).toEqual(cond);
            expect(run.rationaleTrace.resultingUrgency).toBe(cond!.targetUrgency);

            if (run.policyId === 'aegis-adaptive-v0.1') {
                full4EMap.set(cond!.conditionName, run);
            } else if (run.policyId === 'aegis-adaptive-urgency-only-v0.1') {
                urgencyOnlyMap.set(cond!.conditionName, run);
            } else if (run.policyId === 'aegis-stage4d-v0.1') {
                stage4DMap.set(cond!.conditionName, run);
            }
        }

        // Prove 8 unique matrix conditions exist
        expect(conditionNames.size).toBe(8);
        expect(conditionNames).toContain('LowUrgency-HighReliability');
        expect(conditionNames).toContain('LowUrgency-LowReliability');
        expect(conditionNames).toContain('ModerateUrgency-HighReliability');
        expect(conditionNames).toContain('ModerateUrgency-LowReliability');
        expect(conditionNames).toContain('HighUrgency-HighReliability');
        expect(conditionNames).toContain('HighUrgency-LowReliability');
        expect(conditionNames).toContain('CriticalUrgency-HighReliability');
        expect(conditionNames).toContain('CriticalUrgency-LowReliability');

        // Prove all four urgency bands are present and distinct
        expect(urgencyIndicators.size).toBe(4);
        expect(urgencyBands).toContain('LOW');
        expect(urgencyBands).toContain('MODERATE');
        expect(urgencyBands).toContain('HIGH');
        expect(urgencyBands).toContain('CRITICAL');

        // 4. Verify Full Stage 4E conditions
        const f4e_highLow = full4EMap.get('HighUrgency-LowReliability')!;
        expect(f4e_highLow.decisionActionPosture).toBe('Escalate');
        expect(f4e_highLow.diagnosticActionPosture).toBe('Escalate');
        expect(f4e_highLow.decisionConflict).toBe(true);
        expect(f4e_highLow.diagnosticConflict).toBe(true);
        expect(f4e_highLow.isUrgencyEpistemicConflict).toBe(true);

        const f4e_highHigh = full4EMap.get('HighUrgency-HighReliability')!;
        expect(f4e_highHigh.decisionActionPosture).toBe('Act');
        expect(f4e_highHigh.diagnosticActionPosture).toBe('Act');
        expect(f4e_highHigh.decisionConflict).toBe(false);
        expect(f4e_highHigh.diagnosticConflict).toBe(false);

        // 5. Verify Urgency-Only Ablation conditions
        const uo_highLow = urgencyOnlyMap.get('HighUrgency-LowReliability')!;
        expect(uo_highLow.diagnosticActionPosture).toBe('Escalate');
        expect(uo_highLow.decisionActionPosture).toBeNull();
        expect(uo_highLow.diagnosticConflict).toBe(true);
        expect(uo_highLow.decisionConflict).toBe(false); // Decision modulation disabled!
        expect(uo_highLow.isUrgencyEpistemicConflict).toBe(false);

        // 6. Verify True Stage 4D conditions
        const s4d_highLow = stage4DMap.get('HighUrgency-LowReliability')!;
        expect(s4d_highLow.decisionActionPosture).toBeNull();
        expect(s4d_highLow.diagnosticActionPosture).toBeNull();
        expect(s4d_highLow.decisionConflict).toBeNull();
        expect(s4d_highLow.diagnosticConflict).toBeNull();
        expect(s4d_highLow.isUrgencyEpistemicConflict).toBeNull();
        expect(s4d_highLow.epistemicReliabilityScore).toBeNull();
        expect(s4d_highLow.actualEpistemicReliabilityScore).toBeNull();
    });

    it('preserves the normal derived urgency pathway when controlled urgency is not set', () => {
        const dummySnapshot: PolicyInformationSnapshot = {
            decisionId: 'test-derived',
            simulationDay: 1,
            scenarioId: 'test',
            assetId: 'ast-sim-001',
            decisionSituation: {
                timeAvailableDays: 10,
                currentEstimatedState: {
                    estimatedDegradation: 0.1
                },
                currentPrediction: {
                    horizons: [
                        { horizonDays: 14, centralEstimate: 0.2 }
                    ]
                }
            } as any
        };

        const derived = calculateResearchUrgency(dummySnapshot);
        expect(derived).toBeGreaterThan(0);
        expect(derived).toBeLessThan(100);

        const controlledSnapshot: PolicyInformationSnapshot = {
            ...dummySnapshot,
            controlledUrgency: 75
        };
        expect(calculateResearchUrgency(controlledSnapshot)).toBe(75);
    });
});

describe('Stage 4E Experimental Separation & Ablation Verification Tests', () => {
    // Shared synthetic snapshot for isolated evaluation tests
    const createTestSnapshot = (urgency: number, dropout: boolean = false): PolicyInformationSnapshot => ({
        decisionId: 'test-snap-001',
        simulationDay: 5,
        scenarioId: 'scen-001',
        assetId: 'ast-sim-001',
        controlledUrgency: urgency,
        decisionSituation: {
            timeAvailableDays: urgency > 60 ? 3 : 20,
            uncertaintyLevel: dropout ? 'High' : 'Low',
            currentEstimatedState: {
                estimatedDegradation: urgency > 60 ? 0.65 : 0.15,
                degradationConfidenceInterval: dropout ? [0.4, 0.9] : [0.62, 0.68],
                trendSlope: 0.05
            },
            currentPrediction: {
                horizons: [
                    { horizonDays: 14, centralEstimate: 0.85, lowerBound: 0.7, upperBound: 0.95 }
                ]
            },
            availableAlternatives: [
                { id: 'alt-monitor', name: 'Monitor', actionType: 'Monitor', cost: 0, downtimeDays: 0 },
                { id: 'alt-inspect', name: 'Inspection', actionType: 'Information Gathering', cost: 500, downtimeDays: 0 },
                { id: 'alt-repair', name: 'Physical Intervention', actionType: 'Physical Intervention', cost: 5000, downtimeDays: 2 }
            ],
            analysisResults: [
                {
                    alternativeId: 'alt-monitor',
                    isFeasible: true,
                    aggregateScore: 50,
                    dimensions: {
                        'Safety': { name: 'Safety', score: 40, weight: 0.3 },
                        'Continuity': { name: 'Continuity', score: 90, weight: 0.2 },
                        'Information Sufficiency': { name: 'Information Sufficiency', score: 30, weight: 0.2 },
                        'Reversibility': { name: 'Reversibility', score: 90, weight: 0.15 },
                        'Cost': { name: 'Cost', score: 90, weight: 0.15 }
                    }
                },
                {
                    alternativeId: 'alt-inspect',
                    isFeasible: true,
                    aggregateScore: 65,
                    dimensions: {
                        'Safety': { name: 'Safety', score: 70, weight: 0.3 },
                        'Continuity': { name: 'Continuity', score: 85, weight: 0.2 },
                        'Information Sufficiency': { name: 'Information Sufficiency', score: 95, weight: 0.2 },
                        'Reversibility': { name: 'Reversibility', score: 85, weight: 0.15 },
                        'Cost': { name: 'Cost', score: 75, weight: 0.15 }
                    }
                },
                {
                    alternativeId: 'alt-repair',
                    isFeasible: true,
                    aggregateScore: 70,
                    dimensions: {
                        'Safety': { name: 'Safety', score: 95, weight: 0.3 },
                        'Continuity': { name: 'Continuity', score: 50, weight: 0.2 },
                        'Information Sufficiency': { name: 'Information Sufficiency', score: 60, weight: 0.2 },
                        'Reversibility': { name: 'Reversibility', score: 20, weight: 0.15 },
                        'Cost': { name: 'Cost', score: 40, weight: 0.15 }
                    }
                }
            ],
            constraints: [],
            leadingAlternativeId: 'alt-repair'
        } as any
    });

    // 1. Stage 4D does not calculate/use epistemic reliability.
    it('1. Stage 4D does not calculate or use epistemic reliability', () => {
        const policy = new AegisStage4DPolicy();
        const snap = createTestSnapshot(70);
        const rec = policy.evaluate(snap);
        const trace = (rec as any).rationaleTrace;

        expect(trace.epistemicReliability).toBeNull();
        expect(trace.epistemicReliabilityVersion).toBeNull();
    });

    // 2. Stage 4D does not produce Stage 4E Action Posture.
    it('2. Stage 4D does not produce Stage 4E Action Posture', () => {
        const policy = new AegisStage4DPolicy();
        const snap = createTestSnapshot(70);
        const rec = policy.evaluate(snap);
        const trace = (rec as any).rationaleTrace;

        expect(trace.actionPosture).toBeNull();
        expect(trace.diagnosticActionPosture).toBeNull();
        expect(trace.decisionActionPosture).toBeNull();
        expect(trace.actionPostureVersion).toBeNull();
    });

    // 3. Stage 4D does not produce epistemic conflict.
    it('3. Stage 4D does not produce epistemic conflict', () => {
        const policy = new AegisStage4DPolicy();
        const snap = createTestSnapshot(90);
        const rec = policy.evaluate(snap);
        const trace = (rec as any).rationaleTrace;

        expect(trace.isUrgencyEpistemicConflict).toBeNull();
        expect(trace.diagnosticConflict).toBeNull();
        expect(trace.decisionConflict).toBeNull();
        expect(trace.conflictDescription).toBeNull();
    });

    // 4. Urgency-only may calculate epistemic reliability diagnostically.
    it('4. Urgency-only calculates epistemic reliability diagnostically', () => {
        const policy = new AegisAdaptiveUrgencyOnlyPolicy();
        const snap = createTestSnapshot(70);
        const rec = policy.evaluate(snap);
        const trace = (rec as any).rationaleTrace;

        expect(trace.epistemicReliability).not.toBeNull();
        expect(typeof trace.epistemicReliability.reliabilityScore).toBe('number');
        expect(trace.diagnosticActionPosture).toBeDefined();
        expect(trace.diagnosticActionPosture).not.toBeNull();
        expect(trace.diagnosticConflict).toBeDefined();
    });

    // 5. Urgency-only does not use epistemic reliability to modify decision weights.
    it('5. Urgency-only does not use epistemic reliability to modify decision weights (matches Stage 4D weights)', () => {
        const s4dPolicy = new AegisStage4DPolicy();
        const uoPolicy = new AegisAdaptiveUrgencyOnlyPolicy();
        const snap = createTestSnapshot(70); // High urgency

        const s4dRec = s4dPolicy.evaluate(snap);
        const uoRec = uoPolicy.evaluate(snap);

        const s4dTrace = (s4dRec as any).rationaleTrace;
        const uoTrace = (uoRec as any).rationaleTrace;

        // Weights must be mathematically identical to Stage 4D
        expect(uoTrace.transformedWeights).toEqual(s4dTrace.transformedWeights);
        expect(uoTrace.normalizedWeights).toEqual(s4dTrace.normalizedWeights);
        expect(uoRec.selectedAlternativeId).toBe(s4dRec.selectedAlternativeId);
        expect(uoRec.actionType).toBe(s4dRec.actionType);

        // But Urgency-Only explicitly marks decision posture as null / not used
        expect(uoTrace.decisionActionPosture).toBeNull();
        expect(uoTrace.decisionConflict).toBe(false);
    });

    // 6. Full Stage 4E uses epistemic reliability in decision modulation.
    it('6. Full Stage 4E uses epistemic reliability in decision modulation', () => {
        const full4E = new AegisAdaptivePolicy();
        const snap = createTestSnapshot(70, true); // High urgency with epistemic gap (low reliability)
        const rec = full4E.evaluate(snap);
        const trace = (rec as any).rationaleTrace;

        // Full 4E detects posture and uses it to modulate decision weights
        expect(trace.decisionActionPosture).toBeDefined();
        expect(trace.decisionActionPosture).not.toBeNull();
        expect(trace.decisionConflict).toBeDefined();
        expect(trace.isUrgencyEpistemicConflict).toBe(trace.decisionConflict);
    });

    // 7. Diagnostic posture and decision posture can differ.
    it('7. Diagnostic posture and decision posture differ in Urgency-Only ablation', () => {
        const uoPolicy = new AegisAdaptiveUrgencyOnlyPolicy();
        const snap = createTestSnapshot(70);
        const rec = uoPolicy.evaluate(snap);
        const trace = (rec as any).rationaleTrace;

        // Diagnostic posture exists (calculated from evidence)
        expect(trace.diagnosticActionPosture).not.toBeNull();
        // Decision posture is null (not used by decision pathway)
        expect(trace.decisionActionPosture).toBeNull();
        expect(trace.diagnosticActionPosture).not.toEqual(trace.decisionActionPosture);
    });

    // 8. Existing Stage 4D behavior remains unchanged.
    it('8. Existing Stage 4D behavior remains unchanged across urgency levels', () => {
        const s4d = new AegisStage4DPolicy();
        for (const urgency of [20, 45, 70, 90]) {
            const snap = createTestSnapshot(urgency);
            const rec = s4d.evaluate(snap);
            expect(rec.policyId).toBe('aegis-stage4d-v0.1');
            expect(rec.selectedAlternativeId).toBeDefined();
            const trace = (rec as any).rationaleTrace;
            expect(trace.epistemicReliability).toBeNull();
            expect(trace.actionPosture).toBeNull();
        }
    });

    // 9. Existing full Stage 4E behavior remains unchanged.
    it('9. Existing full Stage 4E behavior remains unchanged', () => {
        const full4E = new AegisAdaptivePolicy();
        const snap = createTestSnapshot(70);
        const rec = full4E.evaluate(snap);

        expect(rec.policyId).toBe('aegis-adaptive-v0.1');
        const trace = (rec as any).rationaleTrace;
        expect(trace.epistemicReliability).toBeDefined();
        expect(trace.diagnosticActionPosture).toBe(trace.decisionActionPosture);
        expect(trace.diagnosticConflict).toBe(trace.decisionConflict);
    });

    // 10. Existing regression tests continue to pass with condition integrity.
    it('10. Condition integrity across all 8 matrix conditions in 24 runs', async () => {
        const policies = [
            new AegisAdaptivePolicy(),
            new AegisAdaptiveUrgencyOnlyPolicy(),
            new AegisStage4DPolicy()
        ];

        const runs = await ComparativeExperimentRunner.runUrgencyEpistemicMatrix(
            'test-matrix-integrity-24',
            defaultSimulationConfig,
            policies,
            [1]
        );

        expect(runs).toHaveLength(24);

        let highCount = 0;
        let lowCount = 0;

        for (const run of runs) {
            expect(run.requestedReliabilityCondition).toBeDefined();
            expect(['High', 'Low']).toContain(run.requestedReliabilityCondition);

            if (run.policyId === 'aegis-stage4d-v0.1') {
                expect(run.actualEpistemicReliabilityScore).toBeNull();
                expect(run.actualEpistemicReliabilityBand).toBeNull();
                expect(run.decisionActionPosture).toBeNull();
                expect(run.diagnosticActionPosture).toBeNull();
                expect(run.isReliabilityConditionMet).toBe(true);
            } else {
                expect(run.actualEpistemicReliabilityScore).not.toBeNull();
                expect(typeof run.actualEpistemicReliabilityScore).toBe('number');
                expect(run.actualEpistemicReliabilityBand).toBe(run.requestedReliabilityCondition);
                expect(run.isReliabilityConditionMet).toBe(true);

                if (run.requestedReliabilityCondition === 'High') {
                    highCount++;
                    expect(run.actualEpistemicReliabilityScore).toBeGreaterThanOrEqual(80);
                } else {
                    lowCount++;
                    expect(run.actualEpistemicReliabilityScore).toBeGreaterThanOrEqual(35);
                    expect(run.actualEpistemicReliabilityScore).toBeLessThan(60);
                }
            }
        }

        // 8 conditions * 2 policies with epistemic scoring * 1 seed = 16 scored runs (8 High, 8 Low)
        expect(highCount).toBe(8);
        expect(lowCount).toBe(8);
    });
});
