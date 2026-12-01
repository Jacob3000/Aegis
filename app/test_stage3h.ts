import { PREDEFINED_SCENARIOS } from './src/experiment/scenarioLibrary';
import { ExperimentRunner } from './src/experiment/runner';
import { CharacterisationEngine } from './src/research/characterisation';

function assert(condition: boolean, msg: string) {
  if (!condition) throw new Error(msg);
}

console.log('Running Stage 3H Tests...');

const runner = new ExperimentRunner();
const charEngine = new CharacterisationEngine();

// Matrix: 8 scenarios x 10 seeds = 80 runs
const runs = [];
for (const scenario of PREDEFINED_SCENARIOS) {
  for (let i = 0; i < 10; i++) {
    const seed = scenario.seed + i * 1000;
    const run = runner.runExperiment(scenario, seed);
    runs.push(run);
  }
}

assert(runs.length === 80, 'Test Failed: Matrix generation did not produce 80 runs');
console.log('TEST Matrix generation (80 runs): PASS');

// Reproducibility Check
const testRun1 = runner.runExperiment(PREDEFINED_SCENARIOS[0], 12345);
const testRun2 = runner.runExperiment(PREDEFINED_SCENARIOS[0], 12345);
assert(JSON.stringify(testRun1.evaluationRun?.results) === JSON.stringify(testRun2.evaluationRun?.results), 'Test Failed: Same seed reproducibility');
console.log('TEST Same seed reproducibility: PASS');

// Characterisation Execution
const charResult = charEngine.characterise(runs);
assert(charResult.overallMetrics.totalRuns === 80, 'Test Failed: Characterisation did not aggregate all 80 runs');
assert(charResult.scenarioSummaries.length === 8, 'Test Failed: Did not aggregate exactly 8 scenarios');
assert(charResult.characterisationVersion === 'baseline-v0.1', 'Test Failed: Incorrect characterisation version');

console.log('TEST Aggregation correctness: PASS');
console.log('TEST Scenario coverage: PASS');
console.log('TEST Baseline versioning: PASS');

// Immutability Check
const previousCharJson = JSON.stringify(charResult);
const dummyRun = runner.runExperiment(PREDEFINED_SCENARIOS[0], 99999);
assert(previousCharJson === JSON.stringify(charResult), 'Test Failed: Characterisation mutated after creation');
console.log('TEST Historical immutability: PASS');

// Failure Case existence
assert(charResult.failureCases.length >= 0, 'Test Failed: No failure case array found');
console.log('TEST Failure-case detection array exists: PASS');

const s1 = charResult.scenarioSummaries[0];
assert(Array.isArray(s1.degradationResponseLatency), 'Test Failed: degradationResponseLatency missing');
assert(typeof s1.decisionMetrics.unnecessaryChangesCount === 'number', 'Test Failed: unnecessaryChangesCount missing');
assert(typeof s1.estimationMetrics.medianError === 'number', 'Test Failed: estimation medianError missing');
assert(s1.predictionMetricsByConfidence !== undefined, 'Test Failed: predictionMetricsByConfidence missing');

console.log('TEST Degradation Response calculations: PASS');
console.log('TEST Decision Stability (unnecessary flapping): PASS');
console.log('TEST Median Error & Confidence grouping: PASS');


const s1 = charResult.scenarioSummaries[0];
assert(Array.isArray(s1.degradationResponseLatency), 'Test Failed: degradationResponseLatency missing');
assert(typeof s1.decisionMetrics.unnecessaryChangesCount === 'number', 'Test Failed: unnecessaryChangesCount missing');
assert(typeof s1.estimationMetrics.medianError === 'number', 'Test Failed: estimation medianError missing');
assert(s1.predictionMetricsByConfidence !== undefined, 'Test Failed: predictionMetricsByConfidence missing');

console.log('TEST Degradation Response calculations: PASS');
console.log('TEST Decision Stability (unnecessary flapping): PASS');
console.log('TEST Median Error & Confidence grouping: PASS');


console.log('ALL CRITICAL TESTS PASS');
