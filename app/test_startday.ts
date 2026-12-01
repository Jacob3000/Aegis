import { SimulationEngine } from './src/simulation/engine';
import { OutcomeEngine } from './src/evaluation/outcomeEngine';

const config = {
  scenarioId: 'TEST-4B', runId: 'RUN-TEST', seed: 12345, initialDegradation: 0.2, baseLoad: 75,
  k: 0.01, p: 2, noiseLevels: { vibration: 0, temperature: 0, speed: 0, load: 0, stress: 0, power: 0 }
};

const engine = new SimulationEngine(config);
const outcomeEngine = new OutcomeEngine({ version: '1', observationWindowDays: 20 });
engine.step();
engine.applyIntervention({
  interventionId: 'I-001', decisionId: 'D-001', simulationDay: 1,
  interventionType: 'Physical Intervention', targetAssetId: 'ast-1', requestedAt: '', status: 'Pending'
});
console.log('day in state:', engine.getState().day);
console.log('intervention:', engine.getState().activeInterventions[0]);
