import { PREDEFINED_SCENARIOS } from './src/experiment/scenarioLibrary.ts';
import { ExperimentRunner } from './src/experiment/runner.ts';

const runner = new ExperimentRunner();
let c = 0;
for (const scenario of PREDEFINED_SCENARIOS) {
  for (let i = 0; i < 10; i++) {
    const seed = scenario.seed + i * 1000;
    const run = runner.runExperiment(scenario, seed);
    if (run.status !== 'Completed' || !run.evaluationRun) {
      console.log('Failed run:', run.scenarioId, run.error, run.status, !!run.evaluationRun);
    } else {
      c++;
    }
  }
}
console.log('Valid runs:', c);
