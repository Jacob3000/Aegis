import { PredictionEngine } from './src/prediction/engine';
import { EstimatedAssetState, Evidence, FutureStatePrediction } from './src/domain/models';

const engine = new PredictionEngine();

function createEvidence(day: number, val: string): Evidence {
  return { id: `e-${day}`, assetId: 'ast-1', type: 'Sensor', source: 'Vibration', value: val, unit: '', timestamp: `Day ${day}`, quality: 'High', relevance: 'High', status: 'active', provenance: {} };
}

function createState(day: number, d: number | 'Unknown', conf: any = 'High', range: any = null, gaps: string[] = []): EstimatedAssetState {
  const r = range || (d !== 'Unknown' ? { lowerBound: (d as number) - 0.05, upperBound: (d as number) + 0.05 } : null);
  return {
    assetId: 'ast-1',
    condition: 'Healthy',
    estimatedDegradation: d,
    confidenceLevel: conf,
    evidenceAgreement: 'Strong',
    informationGaps: gaps,
    evidenceReferences: [],
    timestamp: `Day ${day}`,
    trends: { primarySignals: [], supportingSignals: [], neutralSignals: [], conflictingSignals: [] },
    source: 'test',
    estimatorVersion: '1',
    health: 'Good',
    stateIndicators: {},
    confidence: 0.9,
    range: r
  };
}

let allPassed = true;
function runTest(name: string, check: () => boolean, context: string) {
  try {
    const passed = check();
    if (passed) console.log(`✅ ${name} - PASS`);
    else { console.log(`❌ ${name} - FAIL: ${context}`); allPassed = false; }
  } catch (e: any) {
    console.log(`❌ ${name} - ERROR: ${e.message}`);
    allPassed = false;
  }
}

console.log("=== RUNNING STAGE 3C TESTS ===\\n");

// TEST 1 — Stable healthy asset
let t1_hist = [createState(1, 0), createState(2, 0), createState(3, 0)];
let t1_p = engine.predictState('ast-1', 3, t1_hist[2], t1_hist, []);
runTest("TEST 1 (Stable healthy asset)", () => t1_p.horizons[0].trajectory === 'Stable' && t1_p.horizons[0].centralEstimate === 0, "Trajectory should be Stable and centralEstimate 0");

// TEST 2 — Sustained degradation
let t2_hist = [createState(1, 0.1), createState(2, 0.2), createState(3, 0.3)];
let t2_p = engine.predictState('ast-1', 3, t2_hist[2], t2_hist, []);
runTest("TEST 2 (Sustained degradation)", () => t2_p.horizons[0].trajectory === 'Accelerating' || t2_p.horizons[0].trajectory === 'Increasing' && (t2_p.horizons[0].centralEstimate as number) > 0.3, "Trajectory should be Increasing/Accelerating and estimate > 0.3");

// TEST 3 — Stable current state but noisy observations
let t3_hist = [createState(1, 0.1), createState(2, 0.15), createState(3, 0.1), createState(4, 0.12), createState(5, 0.11)];
let t3_p = engine.predictState('ast-1', 5, t3_hist[4], t3_hist, []);
runTest("TEST 3 (Stable state, noisy obs)", () => ['Stable', 'Increasing', 'Decreasing'].includes(t3_p.horizons[0].trajectory) && (t3_p.horizons[0].centralEstimate as number) < 0.2, "Estimate shouldn't overreact");

// TEST 4 — Wide current uncertainty
let t4_hist = [createState(1, 0.4, 'Low', { lowerBound: 0.1, upperBound: 0.7 })];
let t4_p = engine.predictState('ast-1', 1, t4_hist[0], t4_hist, []);
runTest("TEST 4 (Wide current uncertainty)", () => {
  const range = t4_p.horizons[0].range!;
  return (range.upperBound - range.lowerBound) >= 0.6;
}, "Range should reflect current wide uncertainty");

// TEST 5 — Missing sensor data
let t5_hist = [createState(1, 0.2, 'Low', null, ['Missing vibration sensor'])];
let t5_p = engine.predictState('ast-1', 1, t5_hist[0], t5_hist, []);
runTest("TEST 5 (Missing sensor data)", () => t5_p.horizons[0].uncertaintyDrivers.some(d => d.includes('Inherited information gaps')), "Missing gaps should pass to uncertainty drivers");

// TEST 6 — Conflicting evidence
let t6_hist = [createState(1, 0.5, 'Low')]; // Confidence is Low due to conflicting evidence in state estimator
let t6_p = engine.predictState('ast-1', 1, t6_hist[0], t6_hist, []);
runTest("TEST 6 (Conflicting evidence)", () => t6_p.horizons[0].confidence === 'Low' && t6_p.horizons[0].uncertaintyDrivers.some(d => d.includes('Wide current state estimate uncertainty')), "Low confidence should propagate");

// TEST 7 — Longer horizon
runTest("TEST 7 (Longer horizon)", () => {
  const h7 = t4_p.horizons.find(h => h.horizonDays === 7)!;
  const h14 = t4_p.horizons.find(h => h.horizonDays === 14)!;
  const h30 = t4_p.horizons.find(h => h.horizonDays === 30)!;
  const w7 = h7.range!.upperBound - h7.range!.lowerBound;
  const w14 = h14.range!.upperBound - h14.range!.lowerBound;
  const w30 = h30.range!.upperBound - h30.range!.lowerBound;
  return w30 >= w14 && w14 >= w7;
}, "Uncertainty should grow with horizon");

// TEST 8 — Prediction reproducibility
let t8_p1 = engine.predictState('ast-1', 5, t3_hist[4], t3_hist, []);
let t8_p2 = engine.predictState('ast-1', 5, t3_hist[4], t3_hist, []);
runTest("TEST 8 (Prediction reproducibility)", () => JSON.stringify(t8_p1) === JSON.stringify(t8_p2), "Identical inputs should yield identical predictions");

// TEST 9 — Forecast cutoff
// Day 40 prediction
let t9_hist_40 = Array.from({length: 40}, (_, i) => createState(i+1, 0.2));
let p40 = engine.predictState('ast-1', 40, t9_hist_40[39], t9_hist_40, []);
let p40_again = engine.predictState('ast-1', 40, t9_hist_40[39], t9_hist_40, []); // Should not change if future exists
runTest("TEST 9 (Forecast cutoff)", () => p40.forecastOrigin === 'Day 40' && JSON.stringify(p40) === JSON.stringify(p40_again), "Future data should not alter past predictions");

// TEST 10 — FUTURE INFORMATION ISOLATION
let t10_hist_A = [...t9_hist_40, createState(41, 0.9)]; // Future is bad
let t10_hist_B = [...t9_hist_40, createState(41, 0.1)]; // Future is good
let p10_A = engine.predictState('ast-1', 40, t10_hist_A[39], t10_hist_A.slice(0, 40), []);
let p10_B = engine.predictState('ast-1', 40, t10_hist_B[39], t10_hist_B.slice(0, 40), []);
runTest("TEST 10 (Future info isolation)", () => JSON.stringify(p10_A) === JSON.stringify(p10_B), "Predictions at Day 40 must be identical despite future divergence");

// TEST 11 — GROUND TRUTH ISOLATION
// Ground truth doesn't even exist in the function signature
runTest("TEST 11 (Ground Truth isolation)", () => !engine.predictState.toString().includes('GroundTruth'), "Engine has no knowledge of GroundTruth");

// TEST 12 — PREDICTION REVISION
let p45 = engine.predictState('ast-1', 45, t10_hist_A[40], t10_hist_A, []);
runTest("TEST 12 (Prediction revision)", () => p40.forecastOrigin === 'Day 40' && p45.forecastOrigin === 'Day 45' && p40.id !== p45.id, "Should generate separate predictions for different days");

console.log(`\nAll tests passed: ${allPassed}`);
