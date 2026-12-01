import { StateEstimator } from './src/estimation/estimator';
import { Evidence } from './src/domain/models';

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

let loadEvs: Evidence[] = [];
for (let d=1; d<=14; d++) {
  const load = 95;
  const D = 0.05;
  loadEvs.push(createEvidence(d, 'Vibration', '2.5'));
  loadEvs.push(createEvidence(d, 'Temperature', '74'));
  loadEvs.push(createEvidence(d, 'Speed', '15.0'));
  loadEvs.push(createEvidence(d, 'Load', '95'));
  loadEvs.push(createEvidence(d, 'Stress', '178.5'));
  loadEvs.push(createEvidence(d, 'Power', '1895'));
}

const state = estimator.estimateState('ast-sim-001', 14, loadEvs);
console.log(`Condition: ${state.condition}`);
console.log(`Degradation: ${state.estimatedDegradation}`);
console.log(`Signals: ${JSON.stringify(state.trends)}`);
