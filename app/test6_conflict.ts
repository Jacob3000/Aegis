import { StateEstimator } from './src/estimation/estimator';
import { Evidence } from './src/domain/models';

const estimator = new StateEstimator({ windowDays: 14 });

function createEvidence(day: number, source: string, value: string): Evidence {
  return { id: `ev-${day}-${source}`, assetId: 'ast-sim-001', type: 'Sensor', source, value, unit: '', timestamp: `Day ${day}`, quality: 'High', relevance: 'High', status: 'active', provenance: {} };
}

let confEvs: Evidence[] = [];
for (let d=1; d<=14; d++) {
  confEvs.push(createEvidence(d, 'Vibration', '8.0')); // HUGE conflict
  confEvs.push(createEvidence(d, 'Temperature', '60')); 
  confEvs.push(createEvidence(d, 'Speed', '15.0'));
  confEvs.push(createEvidence(d, 'Load', '75'));
  confEvs.push(createEvidence(d, 'Stress', '160')); 
  confEvs.push(createEvidence(d, 'Power', '1500')); 
}
const state = estimator.estimateState('ast-sim-001', 14, confEvs);
console.log(`Degradation: ${state.estimatedDegradation}`);
console.log(`Agreement: ${state.evidenceAgreement}`);
console.log(`Confidence: ${state.confidenceLevel}`);
