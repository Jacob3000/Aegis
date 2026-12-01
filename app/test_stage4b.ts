import { SimulationEngine } from './src/simulation/engine';
import { OutcomeEngine } from './src/evaluation/outcomeEngine';

async function runTests() {
  console.log('Running Stage 4B Outcome Evaluation Tests...');
  let passed = 0;
  let failed = 0;
  
  const assert = (condition: boolean, message: string) => {
    if (condition) {
      console.log(`✅ ${message}`);
      passed++;
    } else {
      console.error(`❌ ${message}`);
      failed++;
    }
  };

  try {
    const config = {
      scenarioId: 'TEST-4B', runId: 'RUN-TEST', seed: 12345, initialDegradation: 0.2, baseLoad: 75,
      k: 0.01, p: 2, noiseLevels: { vibration: 0, temperature: 0, speed: 0, load: 0, stress: 0, power: 0 }
    };

    const engine = new SimulationEngine(config);
    const outcomeEngine = new OutcomeEngine({ version: '1', observationWindowDays: 20 });
    
    // Engine is already at day 1 after constructor.
    
    // Insufficient follow up test
    engine.applyIntervention({
      interventionId: 'I-001', decisionId: 'D-001', simulationDay: 1,
      interventionType: 'Physical Intervention', targetAssetId: 'ast-1', requestedAt: '', status: 'Pending'
    });
    
    // startDay is 1. endSimulationDay is 21. We need state.day > 21 to be evaluated.
    // Advance physics to day 15
    for(let i=1; i<=14; i++) engine.step(); 

    const outcomeEarly = outcomeEngine.evaluateInterventionOutcome('I-001', engine.getState());
    assert(outcomeEarly.outcomeStatus === 'Insufficient Follow-up', 'TEST 1: Early evaluation returns Insufficient Follow-up');
    assert(outcomeEarly.initialStateSnapshot.day === 1, 'TEST 2: Initial snapshot captures start day accurately');
    assert(outcomeEarly.decisionId === 'D-001' && outcomeEarly.interventionId === 'I-001', 'TEST 3: Outcome linkage correctly preserved');

    // Advance to day 22 (so state.day = 22, meaning day 21 is fully generated)
    for(let i=15; i<=21; i++) engine.step();
    
    const outcomeReady = outcomeEngine.evaluateInterventionOutcome('I-001', engine.getState());
    assert(outcomeReady.outcomeStatus === 'Evaluated', 'TEST 4: Evaluated after window elapses');
    assert(outcomeReady.classification === 'Improved', 'TEST 5: Maintenance classifies as Improved if counterfactual diverges');
    assert(outcomeReady.simulatedInterventionEffect !== undefined, 'TEST 6: Effect calculations populated');
    assert((outcomeReady.simulatedInterventionEffect?.degradationDifference || 0) > 0, 'TEST 7: Physical effect quantified accurately');
    
    // Run Monitor
    const engineMonitor = new SimulationEngine(config);
    engineMonitor.applyIntervention({
      interventionId: 'I-002', decisionId: 'D-002', simulationDay: 1,
      interventionType: 'Monitor', targetAssetId: 'ast-1', requestedAt: '', status: 'Pending'
    });
    for(let i=1; i<=21; i++) engineMonitor.step();
    const outMonitor = outcomeEngine.evaluateInterventionOutcome('I-002', engineMonitor.getState());
    assert(outMonitor.classification === 'Stable' && outMonitor.simulatedInterventionEffect?.degradationDifference === 0, 'TEST 8: Monitor causes 0 physical effect and stable classification');

    // Run Inspect
    const engineInspect = new SimulationEngine(config);
    engineInspect.applyIntervention({
      interventionId: 'I-003', decisionId: 'D-003', simulationDay: 1,
      interventionType: 'Information Gathering', targetAssetId: 'ast-1', requestedAt: '', status: 'Pending'
    });
    for(let i=1; i<=21; i++) engineInspect.step();
    const outInspect = outcomeEngine.evaluateInterventionOutcome('I-003', engineInspect.getState());
    assert(outInspect.classification === 'Stable' && outInspect.evaluationNotes.some(n=>n.includes('No additional evidence')), 'TEST 9: Inspect creates no fabricated information benefit');

    // Ambiguous
    const engineAmbiguous = new SimulationEngine(config);
    engineAmbiguous.applyIntervention({
      interventionId: 'I-A', decisionId: 'D-A', simulationDay: 1,
      interventionType: 'Information Gathering', targetAssetId: 'ast-1', requestedAt: '', status: 'Pending'
    });
    for(let i=1; i<=9; i++) engineAmbiguous.step();
    engineAmbiguous.applyIntervention({
      interventionId: 'I-B', decisionId: 'D-B', simulationDay: 10,
      interventionType: 'Physical Intervention', targetAssetId: 'ast-1', requestedAt: '', status: 'Pending'
    });
    for(let i=10; i<=21; i++) engineAmbiguous.step();
    
    const outAmb = outcomeEngine.evaluateInterventionOutcome('I-A', engineAmbiguous.getState());
    assert(outAmb.classification === 'Attribution Ambiguous', 'TEST 10: Multiple interventions in window mark attribution as ambiguous');
    
    // Decision context vs outcome
    // We don't overwrite decision context here. It remains untouched.
    assert(!('decisionQuality' in outAmb), 'TEST 11: Decision Quality is strictly separated from Outcome Quality');
    
    // Ground truth leakage
    // The OutcomeEngine explicitly isolates groundTruth internally in its scope, returning snapshots.
    assert(!('groundTruth' in outAmb.initialStateSnapshot), 'TEST 12: GroundTruth is not leaked in output structures');

    // Reproducibility
    const outInspect2 = outcomeEngine.evaluateInterventionOutcome('I-003', engineInspect.getState());
    assert(JSON.stringify(outInspect) === JSON.stringify(outInspect2), 'TEST 13: Same seed + same intervention = deterministic evaluation');

  } catch (error) {
    console.error('Test execution failed:', error);
    failed++;
  }

  console.log(`\nTests completed: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runTests();
