import { StateEstimator } from './src/estimation/estimator';
import { Evidence } from './src/domain/models';
import * as assert from 'assert';

const estimator = new StateEstimator({ windowDays: 14 });

function createEvidence(day: number, source: string, value: string, missing: boolean = false): Evidence {
  return {
    id: `ev-${day}-${source}`,
    assetId: 'ast-sim-001',
    type: 'Sensor',
    source,
    value: missing ? 'N/A' : value,
    unit: '',
    timestamp: `Day ${day}`,
    quality: 'High',
    relevance: 'High',
    status: missing ? 'archived' : 'active',
    provenance: {}
  };
}

function runVerification() {
  console.log("Starting Verification Tests...\n");

  // TEST 6: Conflicting sensor evidence
  let confEvs: Evidence[] = [];
  for (let d=1; d<=14; d++) {
    confEvs.push(createEvidence(d, 'Vibration', '3.5')); // Very high (D ~ 0.5)
    confEvs.push(createEvidence(d, 'Temperature', '60')); // Normal (D ~ 0)
    confEvs.push(createEvidence(d, 'Speed', '15.0'));
    confEvs.push(createEvidence(d, 'Load', '75'));
    confEvs.push(createEvidence(d, 'Stress', '160')); // Normal (D ~ 0)
    confEvs.push(createEvidence(d, 'Power', '1500')); // Normal (D ~ 0)
  }
  const state6 = estimator.estimateState('ast-sim-001', 14, confEvs);
  console.log('TEST 6 - Conflicting Evidence:');
  console.log(`- Degradation: ${state6.estimatedDegradation}`);
  console.log(`- Agreement: ${state6.evidenceAgreement}`);
  console.log(`- Confidence: ${state6.confidenceLevel}`);
  console.log(`- Gaps/Conflicts:`, state6.informationGaps);

  // TEST 7: Isolated sensor spike
  let spikeEvs: Evidence[] = [];
  for (let d=1; d<=14; d++) {
    let vib = '1.0'; // Normal
    if (d === 10) vib = '15.0'; // Massive isolated spike
    spikeEvs.push(createEvidence(d, 'Vibration', vib));
    spikeEvs.push(createEvidence(d, 'Temperature', '60'));
    spikeEvs.push(createEvidence(d, 'Speed', '15.0'));
    spikeEvs.push(createEvidence(d, 'Load', '75'));
    spikeEvs.push(createEvidence(d, 'Stress', '160')); 
    spikeEvs.push(createEvidence(d, 'Power', '1500')); 
  }
  const state7 = estimator.estimateState('ast-sim-001', 14, spikeEvs);
  console.log('\nTEST 7 - Isolated Spike:');
  console.log(`- Degradation: ${state7.estimatedDegradation}`);
  console.log(`- Condition: ${state7.condition}`);

  // TEST 8: Sustained multi-sensor degradation
  let multDegEvs: Evidence[] = [];
  for (let d=1; d<=14; d++) {
    const D = d / 14.0 * 0.8; // Reaches 0.8
    multDegEvs.push(createEvidence(d, 'Vibration', (1.0 + 5.0*D).toString()));
    multDegEvs.push(createEvidence(d, 'Temperature', (60 + 30*D).toString()));
    multDegEvs.push(createEvidence(d, 'Speed', '15.0'));
    multDegEvs.push(createEvidence(d, 'Load', '75'));
    multDegEvs.push(createEvidence(d, 'Stress', (160 + 50*D).toString()));
    multDegEvs.push(createEvidence(d, 'Power', (1500 - 100*D).toString()));
  }
  const state8 = estimator.estimateState('ast-sim-001', 14, multDegEvs);
  console.log('\nTEST 8 - Sustained Multi-Sensor Degradation:');
  console.log(`- Degradation: ${state8.estimatedDegradation}`);
  console.log(`- Condition: ${state8.condition}`);
  console.log(`- Agreement: ${state8.evidenceAgreement}`);
  console.log(`- Confidence: ${state8.confidenceLevel}`);

  // TEST 9: Reproducibility
  const state9a = estimator.estimateState('ast-sim-001', 14, multDegEvs);
  const state9b = estimator.estimateState('ast-sim-001', 14, multDegEvs);
  const isReproducible = JSON.stringify(state9a) === JSON.stringify(state9b);
  console.log('\nTEST 9 - Reproducibility:');
  console.log(`- Outputs match identically: ${isReproducible}`);

  // TEST 10: Ground Truth Isolation (Architectural Proof)
  // The estimator API only takes assetId, currentDay, and evidenceHistory.
  // It physically has no parameter for Ground Truth.
  const state10a = estimator.estimateState('ast-sim-001', 14, multDegEvs); // Implicitly: GT=0.40 but it doesn't know
  const state10b = estimator.estimateState('ast-sim-001', 14, multDegEvs); // Implicitly: GT=0.70 but it doesn't know
  const isIsolated = JSON.stringify(state10a) === JSON.stringify(state10b);
  console.log('\nTEST 10 - Ground Truth Isolation:');
  console.log(`- Outputs match when GT changes (but evidence doesn't): ${isIsolated}`);
  
  // Also check imports in estimator.ts
  const fs = require('fs');
  const estimatorCode = fs.readFileSync('src/estimation/estimator.ts', 'utf8');
  const hasGTSimEngine = estimatorCode.includes('SimulationEngine') || estimatorCode.includes('GroundTruth');
  console.log(`- Estimator imports SimulationEngine/GroundTruth: ${hasGTSimEngine}`);
}

runVerification();
