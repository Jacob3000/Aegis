import { SimulationEngine } from './src/simulation/engine';

async function runTests() {
  console.log('Running Stage 4A.1 Event Traceability Tests...');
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
      scenarioId: 'TEST-4A1', runId: 'RUN-TEST', seed: 12345, initialDegradation: 0.2, baseLoad: 75,
      k: 0.01, p: 2, noiseLevels: { vibration: 0, temperature: 0, speed: 0, load: 0, stress: 0, power: 0 }
    };

    const engine = new SimulationEngine(config);
    
    // Day 0
    engine.step();
    
    // Day 1: Monitor
    engine.applyIntervention({
      interventionId: 'I-000', decisionId: 'D-000', simulationDay: 1,
      interventionType: 'Monitor', targetAssetId: 'ast-1', requestedAt: '', status: 'Pending'
    });
    engine.step(); // Day 1 physics

    // Day 10: Inspect
    for(let i=2; i<=10; i++) engine.step(); // fast forward to day 10
    engine.applyIntervention({
      interventionId: 'I-001', decisionId: 'D-001', simulationDay: 10,
      interventionType: 'Information Gathering', targetAssetId: 'ast-1', requestedAt: '', status: 'Pending'
    });
    engine.step(); // Day 10 physics -> completion day 11

    // Day 14: Maintenance
    for(let i=11; i<=14; i++) engine.step(); // fast forward to day 14
    engine.applyIntervention({
      interventionId: 'I-002', decisionId: 'D-002', simulationDay: 14,
      interventionType: 'Physical Intervention', targetAssetId: 'ast-1', requestedAt: '', status: 'Pending'
    });
    engine.step(); // Day 14 physics -> completion day 16
    engine.step(); // Day 15
    engine.step(); // Day 16
    engine.step(); // Day 17

    const events = engine.getState().events;

    // Filter intervention events
    const monEvents = events.filter(e => e.interventionId === 'I-000');
    assert(monEvents.length > 0 && monEvents.every(e => e.decisionId === 'D-000' && e.eventType === 'Monitor'), 'TEST 1: Monitor event contains correct structural attributes');

    const inspSched = events.find(e => e.interventionId === 'I-001' && e.eventType === 'InspectionScheduled');
    const inspComp = events.find(e => e.interventionId === 'I-001' && e.eventType === 'InspectionCompleted');
    assert(!!inspSched && inspSched.decisionId === 'D-001' && inspSched.assetId === 'ast-1', 'TEST 2: Inspection scheduled event contains correct traceability');
    assert(!!inspComp && inspComp.decisionId === 'D-001' && inspComp.assetId === 'ast-1', 'TEST 3: Inspection completed event contains correct traceability');

    const maintSched = events.find(e => e.interventionId === 'I-002' && e.eventType === 'MaintenanceScheduled');
    const maintComp = events.find(e => e.interventionId === 'I-002' && e.eventType === 'MaintenanceCompleted');
    assert(!!maintSched && maintSched.decisionId === 'D-002' && maintSched.assetId === 'ast-1', 'TEST 4: Maintenance scheduled event contains correct traceability');
    assert(!!maintComp && maintComp.decisionId === 'D-002' && maintComp.assetId === 'ast-1', 'TEST 5: Maintenance completed event contains correct traceability');

    const invalidEvents = events.filter(e => e.interventionId && !e.eventId);
    assert(invalidEvents.length === 0, 'TEST 6: All intervention events have unique event IDs');

  } catch (error) {
    console.error('Test execution failed:', error);
    failed++;
  }

  console.log(`\nTests completed: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

runTests();
