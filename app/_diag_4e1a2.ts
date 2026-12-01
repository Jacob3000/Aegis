import { SimulationEngine } from './src/simulation/engine';
import { SimulationDataProvider } from './src/simulation/provider';
import { defaultSimulationConfig, SimulationConfig } from './src/simulation/models';
import { StateEstimator } from './src/estimation/estimator';

const baseConfig: SimulationConfig = {
  ...defaultSimulationConfig,
  conflictingEvidence: true,
  closedLoopInspection: true,
  inspectionQuality: 'Conflicting',
  sensorAvailability: {
    dropoutProbability: 0.8,
    prolongedDropoutDay: 1,
    prolongedDropoutDuration: 10,
    targetSensors: ['Vibration', 'Temperature', 'Stress', 'Power']
  }
};

const sensors = ['Vibration', 'Temperature', 'Speed', 'Load', 'Stress', 'Power'] as const;

async function main() {
  for (let seed = 1; seed <= 12; seed++) {
    const engine = new SimulationEngine({ ...baseConfig, seed });
    const provider = new SimulationDataProvider(engine);
    engine.step();
    await provider.saveIntervention({
      interventionId: `int-s-${seed}`,
      decisionId: `dec-s-${seed}`,
      simulationDay: 1,
      interventionType: 'Information Gathering',
      targetAssetId: 'ast-sim-001',
      requestedAt: 'Day 1',
      status: 'Pending',
      sourceAlternativeId: 'alt-inspect'
    });
    engine.step();
    engine.step();
    const insp = engine.getState().inspectionResults?.[0];
    const evidence = await provider.getEvidence('ast-sim-001');
    const estimator = new StateEstimator({ windowDays: 14 });
    const day = engine.getState().day - 1;
    for (const currentDay of [2, day]) {
      const state = estimator.estimateState('ast-sim-001', currentDay, evidence);
      const width = state.range ? state.range.upperBound - state.range.lowerBound : 0;
      const prov = sensors.map(s => s[0] + ':' + (state.channelProvenance?.[s] || '?')).join(' ');
      const failed: string[] = [];
      const verifications = insp!.sensorVerifications;
      for (const s of sensors) {
        const v = verifications.find(x => x.sensorType === s);
        const verificationFailed = !v || !v.verifiedWorking;
        const flaggedFaulty = v?.faultyOrDrifted === true;
        const histObs = evidence.filter(e => {
          if (e.type === 'Inspection' || e.source !== s) return false;
          const m = e.timestamp.match(/Day (\d+)/);
          if (!m) return false;
          const d = parseInt(m[1], 10);
          return d <= currentDay && e.status === 'active' && e.value !== 'N/A' && !isNaN(parseFloat(e.value));
        });
        if (verificationFailed && !flaggedFaulty && histObs.length > 0 && state.channelProvenance?.[s] === 'Unavailable') {
          failed.push(`${s}(${histObs.length})`);
        }
      }
      console.log(
        `seed ${seed} day ${currentDay} resolved=${insp!.anomalyConfirmation.contradictionResolved} agree=${state.evidenceAgreement} conf=${state.confidenceLevel} width=${width.toFixed(4)} sources=${state.independentSourceCount} est=${state.estimatedDegradation} erased=${failed.join(',') || '-'} ${prov}`
      );
    }
  }
}

main();
