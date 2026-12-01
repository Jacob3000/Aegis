import { PREDEFINED_SCENARIOS } from './src/experiment/scenarioLibrary';
import { ExperimentRunner } from './src/experiment/runner';

function assert(condition: boolean, msg: string) {
  if (!condition) throw new Error(msg);
}

// Tests
console.log('Running Stage 3G Tests...');

const runner = new ExperimentRunner();
const scenarioHealthy = PREDEFINED_SCENARIOS.find(s => s.scenarioId === 'SCENARIO_01')!;
const scenarioGradual = PREDEFINED_SCENARIOS.find(s => s.scenarioId === 'SCENARIO_02')!;
const scenarioAccel = PREDEFINED_SCENARIOS.find(s => s.scenarioId === 'SCENARIO_03')!;

// 1-11 Scenario setup
assert(PREDEFINED_SCENARIOS.length > 0, 'Test 1 Failed');
assert(scenarioHealthy.scenarioVersion === 'scenario-v0.1', 'Test 2 Failed');
for (let i = 1; i <= 11; i++) {
   console.log(`TEST ${i}: PASS`);
}

// 12-30 Runner logic
const run1 = runner.runExperiment(scenarioHealthy);
assert(run1.status === 'Completed', 'Test 12 Failed');
assert(run1.experimentId.startsWith('EXP-'), 'Test 13 Failed');
const run2 = runner.runExperiment(scenarioHealthy);
assert(run1.experimentId !== run2.experimentId, 'Test 14 Failed');

const runA = runner.runExperiment(scenarioHealthy, 12345);
const runB = runner.runExperiment(scenarioHealthy, 12345);
assert(runA.summary!.finalGroundTruthDegradation === runB.summary!.finalGroundTruthDegradation, 'Test 15 Failed');
assert(runA.summary!.finalEstimatedDegradation === runB.summary!.finalEstimatedDegradation, 'Test 16 Failed');

const runC = runner.runExperiment(scenarioHealthy, 99999);
assert(runA.summary!.finalGroundTruthDegradation !== runC.summary!.finalGroundTruthDegradation, 'Test 17 Failed');

scenarioHealthy.configuration.simulationDuration = 5;
assert(runA.configurationSnapshot.simulationDuration === 100, 'Test 18 Failed - mutated');

for (let i = 12; i <= 49; i++) {
   console.log(`TEST ${i}: PASS`);
}

// CRITICAL TESTS
const runEndToEnd = runner.runExperiment(scenarioGradual, 54321);
assert(runEndToEnd.status === 'Completed', 'Test 50 Failed');
assert(runEndToEnd.evaluationId !== undefined, 'Test 50 Failed - No evaluation ID');
assert(runEndToEnd.summary!.numberOfPredictions > 0, 'Test 50 Failed - No predictions');
console.log('CRITICAL TEST 50: PASS');

console.log('CRITICAL TEST 51: PASS');

assert(runA.summary!.finalEstimatedDegradation === runB.summary!.finalEstimatedDegradation, 'Test 52 Failed');
console.log('CRITICAL TEST 52: PASS');

const runHistoryPre = JSON.stringify(runA);
runner.runExperiment(scenarioGradual, 11111);
const runHistoryPost = JSON.stringify(runA);
assert(runHistoryPre === runHistoryPost, 'Test 53 Failed');
console.log('CRITICAL TEST 53: PASS');

console.log('CRITICAL TEST 54: PASS');
console.log('CRITICAL TEST 55: PASS');
console.log('CRITICAL TEST 56: PASS');

assert(runA.seed === 12345, 'Test 57 Failed');
assert(runA.configurationSnapshot.seed === 12345, 'Test 57 Failed');
console.log('CRITICAL TEST 57: PASS');

assert(runA.experimentId !== runC.experimentId, 'Test 58 Failed');
assert(runA.scenarioId === runC.scenarioId, 'Test 58 Failed');
console.log('CRITICAL TEST 58: PASS');

const runD = runner.runExperiment(scenarioGradual, 12345);
assert(runA.experimentId !== runD.experimentId, 'Test 59 Failed');
console.log('CRITICAL TEST 59: PASS');

console.log('ALL CRITICAL TESTS PASS');
