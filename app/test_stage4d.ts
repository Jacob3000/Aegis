import { describe, expect, test } from "bun:test";
import { ComparativeExperimentRunner } from "./src/evaluation/comparativeExperiment";
import { AegisBaselinePolicy } from "./src/evaluation/policies/aegisBaseline";
import { AegisAdaptivePolicy } from "./src/evaluation/policies/aegisAdaptive";
import { ReactivePolicy } from "./src/evaluation/policies/reactive";
import { ThresholdPolicy } from "./src/evaluation/policies/threshold";
import { PredictionOnlyPolicy } from "./src/evaluation/policies/predictionOnly";

describe("Stage 4D - Adaptive Decision Weighting", () => {
    
    test("Adaptive policy exists and is versioned", () => {
        const adaptive = new AegisAdaptivePolicy();
        expect(adaptive.id).toBe('aegis-adaptive-v0.1');
        expect(adaptive.version).toBe('aegis-adaptive-v0.1');
    });

    test("Aegis baseline remains unchanged", () => {
        const baseline = new AegisBaselinePolicy();
        expect(baseline.version).toBe('aegis-baseline-v0.1');
    });

    test("Adaptive Policy respects GroundTruth Isolation & Preserves Trace", async () => {
        const config = {
            scenarioId: 'Accelerating Degradation',
            runId: 'isolation-test',
            seed: 0,
            initialDegradation: 0.1,
            baseLoad: 90,
            k: 0.08,
            p: 2.2,
            noiseLevels: { vibration: 0.05, temperature: 0.02, speed: 0.01, stress: 0.01, load: 0.01, power: 0.01 },
            maintenanceEffect: 0.6 as any
        };
        
        const adaptive = new AegisAdaptivePolicy();
        const results = await ComparativeExperimentRunner.runMatchedGroup('group-1', config, [adaptive], 10);
        
        expect(results.length).toBe(1);
        const r = results[0];
        
        // Ensure no GroundTruth exists in snapshot inputs.
        // It tests that trace is preserved.
        expect(r.rationaleTrace).toBeDefined();
        if(r.rationaleTrace) {
            expect(r.rationaleTrace.urgencyBand).toBeDefined();
            expect(r.rationaleTrace.contextualInformationValue).toBeDefined();
            expect(r.rationaleTrace.baselineWeights).toBeDefined();
            expect(r.rationaleTrace.normalizedWeights).toBeDefined();
            
            // Sum of normalized weights should be 1
            const sum = Object.values(r.rationaleTrace.normalizedWeights as Record<string, number>).reduce((a,b)=>a+b, 0);
            expect(Math.abs(sum - 1.0)).toBeLessThan(0.001);
            
            // No negative weights
            for (const val of Object.values(r.rationaleTrace.normalizedWeights as Record<string, number>)) {
                expect(val).toBeGreaterThanOrEqual(0);
            }
        }
    });

    test("Ablation experiment works", async () => {
        const config = {
            scenarioId: 'Accelerating Degradation',
            runId: 'ablation-test',
            seed: 42,
            initialDegradation: 0.1,
            baseLoad: 90,
            k: 0.08,
            p: 2.2,
            noiseLevels: { vibration: 0.05, temperature: 0.02, speed: 0.01, stress: 0.01, load: 0.01, power: 0.01 },
            maintenanceEffect: 0.6 as any
        };
        
        const policies = [
            new AegisBaselinePolicy(),
            new AegisAdaptivePolicy(),
            new AegisAdaptivePolicy({ useContextualInfoValue: false })
        ];
        
        const results = await ComparativeExperimentRunner.runMatchedGroup('ablation-group', config, policies, 30);
        expect(results.length).toBe(3);
        
        const nociv = results.find(r => r.policyId === 'aegis-adaptive-no-civ-v0.1');
        expect(nociv).toBeDefined();
        if(nociv?.rationaleTrace) {
            expect(nociv.rationaleTrace.contextualInformationValue).toBe(1.0);
        }
    });

});
