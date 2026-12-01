import { describe, expect, test, beforeAll } from "bun:test";
import { ComparativeExperimentRunner } from "./src/evaluation/comparativeExperiment";
import { AegisBaselinePolicy } from "./src/evaluation/policies/aegisBaseline";
import { ReactivePolicy } from "./src/evaluation/policies/reactive";
import { ThresholdPolicy } from "./src/evaluation/policies/threshold";
import { PredictionOnlyPolicy } from "./src/evaluation/policies/predictionOnly";

describe("Stage 4C.1 - Multi-Seed Comparative Sweep", () => {
    
    test("Acceleration Sweep Reproducibility", async () => {
        const pValues = [1.5, 2.2];
        const seeds = [1, 2];
        
        const config = {
            scenarioId: 'Accelerating Degradation',
            runId: 'sweep-test',
            seed: 0,
            initialDegradation: 0.1,
            baseLoad: 90,
            k: 0.08,
            p: 2.2, // Will be overridden
            noiseLevels: { vibration: 0.05, temperature: 0.02, speed: 0.01, stress: 0.01, load: 0.01, power: 0.01 },
            maintenanceEffect: 0.6 as any
        };
        
        const policies = [
            new AegisBaselinePolicy(),
            new ReactivePolicy(),
            new ThresholdPolicy(),
            new PredictionOnlyPolicy()
        ];
        
        const results = await ComparativeExperimentRunner.runAccelerationSweep('sweep-group', config, pValues, seeds, policies, 60);
        
        expect(results.length).toBe(pValues.length * seeds.length * policies.length);
        
        const firstAegis = results.find(r => r.policyId === 'aegis-baseline');
        expect(firstAegis).toBeDefined();
        if(firstAegis) {
            expect(firstAegis.actionDistribution).toBeDefined();
            expect(firstAegis.decisionUrgencyIndicator).toBeDefined();
            expect(firstAegis.rationaleTrace).toBeDefined();
        }
    });
    
    test("High-load Control Experiment", async () => {
        const config = {
            scenarioId: 'High Load Without Significant Degradation',
            runId: 'high-load-test',
            seed: 101,
            initialDegradation: 0.1,
            baseLoad: 120, // High load
            k: 0.005, // low degradation
            p: 1.0,
            noiseLevels: { vibration: 0.02, temperature: 0.02, speed: 0.01, stress: 0.01, load: 0.01, power: 0.01 },
            maintenanceEffect: 0.6 as any
        };
        
        const policies = [
            new AegisBaselinePolicy(),
            new ThresholdPolicy()
        ];
        
        const results = await ComparativeExperimentRunner.runMultiSeedGroup('high-load-group', config, [101, 102], policies, 60);
        expect(results.length).toBe(4);
    });
    
    test("Sensor-Dropout Control Experiment", async () => {
        const config = {
            scenarioId: 'Sensor Dropout',
            runId: 'dropout-test',
            seed: 201,
            initialDegradation: 0.2,
            baseLoad: 80,
            k: 0.02,
            p: 1.2,
            noiseLevels: { vibration: 0.1, temperature: 0.1, speed: 0.1, stress: 0.1, load: 0.1, power: 0.1 }, // high noise
            sensorRates: { vibration: 0.5, temperature: 0.5, speed: 0.5, stress: 0.5, load: 0.5, power: 0.5 }, // 50% dropout
            maintenanceEffect: 0.6 as any
        };
        
        const policies = [
            new AegisBaselinePolicy(),
            new ThresholdPolicy()
        ];
        
        const results = await ComparativeExperimentRunner.runMultiSeedGroup('dropout-group', config, [201, 202], policies, 60);
        expect(results.length).toBe(4);
    });
});
