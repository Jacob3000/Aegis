import { describe, it, expect } from 'vitest';
import { defaultSimulationConfig } from '../../simulation/models';
import { ComparativeExperimentRunner } from '../comparativeExperiment';
import { AegisAdaptivePolicy, AegisAdaptiveUrgencyOnlyPolicy } from '../policies/aegisAdaptive';
import { AegisStage4DPolicy } from '../policies/aegisStage4D';
import { calculateConditionIntegrity, EXPERIMENT_A_CONDITION_NAMES } from '../conditionIntegrity';

describe('Experiment A Condition Integrity & Summary Aggregation Audit', () => {
    it('verifies 120 runs across 8 conditions × 3 policies × 5 seeds and correct aggregate reporting', async () => {
        const policies = [
            new AegisAdaptivePolicy(),
            new AegisAdaptiveUrgencyOnlyPolicy(),
            new AegisStage4DPolicy()
        ];

        const seeds = [1, 2, 3, 4, 5];
        const runs = await ComparativeExperimentRunner.runUrgencyEpistemicMatrix(
            'audit-matrix-120',
            defaultSimulationConfig,
            policies,
            seeds
        );

        // Verification: 8 conditions × 3 policies × 5 seeds = 120 runs
        expect(runs).toHaveLength(120);

        // Verify each condition contains exactly 15 runs (3 policies × 5 seeds)
        for (const condName of EXPERIMENT_A_CONDITION_NAMES) {
            const condRuns = runs.filter(r => r.requestedUrgencyCondition?.conditionName === condName);
            expect(condRuns).toHaveLength(15);

            const policyCounts = {
                'aegis-adaptive-v0.1': condRuns.filter(r => r.policyId === 'aegis-adaptive-v0.1').length,
                'aegis-adaptive-urgency-only-v0.1': condRuns.filter(r => r.policyId === 'aegis-adaptive-urgency-only-v0.1').length,
                'aegis-stage4d-v0.1': condRuns.filter(r => r.policyId === 'aegis-stage4d-v0.1').length
            };
            expect(policyCounts['aegis-adaptive-v0.1']).toBe(5);
            expect(policyCounts['aegis-adaptive-urgency-only-v0.1']).toBe(5);
            expect(policyCounts['aegis-stage4d-v0.1']).toBe(5);
        }

        // Run the reporting / aggregation layer
        const report = calculateConditionIntegrity(runs);

        // 1. High and Low requested condition counts
        expect(report.highReq).toHaveLength(60);
        expect(report.lowReq).toHaveLength(60);

        // 2. High and Low met condition counts (must be 60/60 = 100%, not 40/60)
        expect(report.highMet).toHaveLength(60);
        expect(report.lowMet).toHaveLength(60);
        expect(report.integrityPassRate).toBe(100);
        expect(report.divergentRunsCount).toBe(0);

        // 3. Condition summaries: avgScore must be 88 for High and 52 for Low (not 59 and 35)
        for (const item of report.conditionIntegritySummary) {
            expect(item.total).toBe(15);
            expect(item.metCount).toBe(15);
            expect(item.isFullyAchieved).toBe(true);

            if (item.requestedReliability === 'High') {
                expect(item.actualBand).toBe('High');
                expect(Math.round(item.avgScore)).toBe(88);
            } else {
                expect(item.actualBand).toBe('Low');
                expect(Math.round(item.avgScore)).toBe(52);
            }
        }

        // 4. Confirm that the underlying 120 experiment runs were NOT changed
        const s4dRuns = runs.filter(r => r.policyId === 'aegis-stage4d-v0.1');
        expect(s4dRuns).toHaveLength(40);
        for (const r of s4dRuns) {
            expect(r.actualEpistemicReliabilityScore).toBeNull();
            expect(r.actualEpistemicReliabilityBand).toBeNull();
            expect(r.decisionActionPosture).toBeNull();
            expect(r.diagnosticActionPosture).toBeNull();
            expect(r.isReliabilityConditionMet).toBe(true);
        }

        const adaptiveRuns = runs.filter(r => r.policyId === 'aegis-adaptive-v0.1');
        expect(adaptiveRuns).toHaveLength(40);
        for (const r of adaptiveRuns) {
            expect(r.actualEpistemicReliabilityScore).toBeTypeOf('number');
            expect(r.actualEpistemicReliabilityBand).toBe(r.requestedReliabilityCondition);
            expect(r.isReliabilityConditionMet).toBe(true);
        }

        const urgencyOnlyRuns = runs.filter(r => r.policyId === 'aegis-adaptive-urgency-only-v0.1');
        expect(urgencyOnlyRuns).toHaveLength(40);
        for (const r of urgencyOnlyRuns) {
            expect(r.actualEpistemicReliabilityScore).toBeTypeOf('number');
            expect(r.actualEpistemicReliabilityBand).toBe(r.requestedReliabilityCondition);
            expect(r.decisionActionPosture).toBeNull();
            expect(r.diagnosticActionPosture).not.toBeNull();
            expect(r.isReliabilityConditionMet).toBe(true);
        }
    }, 20000);
});
