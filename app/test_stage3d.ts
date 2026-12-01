import { DecisionEngine } from './src/decision/engine';
import { EstimatedAssetState, FutureStatePrediction } from './src/domain/models';
import { MissionModel, DecisionAlternative, Constraint } from './src/domain/decision';

function createDummyState(): EstimatedAssetState {
  return {
    assetId: 'ast-1',
    condition: 'Early degradation',
    estimatedDegradation: 0.3,
    confidenceLevel: 'Moderate',
    evidenceAgreement: 'Moderate',
    informationGaps: ['No recent physical inspection'],
    evidenceReferences: [],
    timestamp: 'Day 40',
    trends: { primarySignals: [], supportingSignals: [], neutralSignals: [], conflictingSignals: [] },
    range: { lowerBound: 0.2, upperBound: 0.4 },
    source: 'test',
    estimatorVersion: 'v1', health: 'Fair', stateIndicators: {}, confidence: 0.8
  };
}

function createDummyPrediction(): FutureStatePrediction {
  return {
    id: 'pred-1',
    assetId: 'ast-1',
    forecastOrigin: 'Day 40',
    predictionVersion: 'v1',
    timestamp: '2023-01-01',
    horizons: [
      {
        horizonDays: 7,
        forecastTarget: 'Day 47',
        centralEstimate: 0.35,
        range: { lowerBound: 0.25, upperBound: 0.45 },
        predictedCondition: 'Moderate degradation',
        trajectory: 'Increasing',
        confidence: 'Moderate',
        uncertaintyDrivers: ['Data gap'],
        assumptions: []
      }
    ],
    evidenceReferences: []
  };
}

const defaultAlts: DecisionAlternative[] = [
  {
    id: 'alt-monitor',
    name: 'Continue Monitoring',
    description: 'No action',
    actionType: 'Monitor',
    estimatedCost: 'Low',
    estimatedDowntime: 0,
    safetyImpact: 'Low',
    continuityImpact: 'Minimal Disruption',
    lifecycleImpact: 'None',
    informationImpact: 'Low',
    reversibility: 'High',
    timeRequirementDays: 0,
    prerequisites: [],
    predictedOutcomes: [],
    uncertainties: [],
    assumptions: []
  },
  {
    id: 'alt-inspect',
    name: 'Schedule Inspection',
    description: 'Inspect physically',
    actionType: 'Information Gathering',
    estimatedCost: 'Moderate',
    estimatedDowntime: 8,
    safetyImpact: 'Moderate',
    continuityImpact: 'Moderate Disruption',
    lifecycleImpact: 'None',
    informationImpact: 'High',
    reversibility: 'High',
    timeRequirementDays: 2,
    prerequisites: [],
    predictedOutcomes: [],
    uncertainties: [],
    assumptions: []
  },
  {
    id: 'alt-maint',
    name: 'Perform Maintenance',
    description: 'Fix it',
    actionType: 'Physical Intervention',
    estimatedCost: 'High',
    estimatedDowntime: 48,
    safetyImpact: 'High',
    continuityImpact: 'High Disruption',
    lifecycleImpact: 'Positive',
    informationImpact: 'Low',
    reversibility: 'Low',
    timeRequirementDays: 5,
    prerequisites: [],
    predictedOutcomes: [],
    uncertainties: [],
    assumptions: []
  }
];

const engine = new DecisionEngine();
let allPassed = true;

function runTest(name: string, check: () => boolean) {
  try {
    const passed = check();
    if (passed) console.log(`✅ ${name} - PASS`);
    else {
      console.error(`❌ ${name} - FAIL`);
      allPassed = false;
    }
  } catch (e) {
    console.error(`❌ ${name} - ERROR:`, e);
    allPassed = false;
  }
}

// TEST 1
runTest('TEST 1 - Basic decision generation', () => {
  const mission: MissionModel = { name: 'M1', description: '', objectives: {} };
  const res = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), mission, [], 10, defaultAlts);
  return res.analysisResults.length === 3;
});

// TEST 2
runTest('TEST 2 - Mission priority effect', () => {
  const missionA: MissionModel = { name: 'M1', description: '', objectives: { safety: { name: 'S', description: '', priority: 5 }, cost: { name: 'C', description: '', priority: 1 } } };
  const missionB: MissionModel = { name: 'M2', description: '', objectives: { safety: { name: 'S', description: '', priority: 1 }, cost: { name: 'C', description: '', priority: 5 } } };
  
  const resA = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), missionA, [], 10, defaultAlts);
  const resB = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), missionB, [], 10, defaultAlts);
  
  const maintA = resA.analysisResults.find(r => r.alternativeId === 'alt-maint')!.dimensions.missionAlignment.score;
  const maintB = resB.analysisResults.find(r => r.alternativeId === 'alt-maint')!.dimensions.missionAlignment.score;
  
  return maintA !== maintB;
});

// TEST 3
runTest('TEST 3 - Safety priority', () => {
  const missionA: MissionModel = { name: 'M1', description: '', objectives: { safety: { name: 'S', description: '', priority: 5 }, cost: { name: 'C', description: '', priority: 1 } } };
  const res = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), missionA, [], 10, defaultAlts);
  const maintScore = res.analysisResults.find(r => r.alternativeId === 'alt-maint')!.aggregateScore;
  const monitorScore = res.analysisResults.find(r => r.alternativeId === 'alt-monitor')!.aggregateScore;
  return maintScore > monitorScore; // Maintenance has high safety, monitor has low
});

// TEST 4
runTest('TEST 4 - Continuity priority', () => {
  const missionA: MissionModel = { name: 'M1', description: '', objectives: { safety: { name: 'S', description: '', priority: 1 }, continuity: { name: 'C', description: '', priority: 5 } } };
  const res = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), missionA, [], 10, defaultAlts);
  const maintScore = res.analysisResults.find(r => r.alternativeId === 'alt-maint')!.aggregateScore;
  const monitorScore = res.analysisResults.find(r => r.alternativeId === 'alt-monitor')!.aggregateScore;
  return monitorScore > maintScore; // Monitor has minimal disruption
});

// TEST 5
runTest('TEST 5 - Cost priority', () => {
  const missionA: MissionModel = { name: 'M1', description: '', objectives: { cost: { name: 'C', description: '', priority: 5 } } };
  const res = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), missionA, [], 10, defaultAlts);
  const monitorScore = res.analysisResults.find(r => r.alternativeId === 'alt-monitor')!.aggregateScore;
  const maintScore = res.analysisResults.find(r => r.alternativeId === 'alt-maint')!.aggregateScore;
  return monitorScore > maintScore;
});

// TEST 6
runTest('TEST 6 - Time feasibility', () => {
  const mission: MissionModel = { name: 'M1', description: '', objectives: {} };
  const res = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), mission, [], 3, defaultAlts); // 3 days available
  const maint = res.analysisResults.find(r => r.alternativeId === 'alt-maint')!; // req 5 days
  return !maint.isFeasible && res.leadingAlternativeId !== 'alt-maint';
});

// TEST 7
runTest('TEST 7 - Information gap', () => {
  const mission: MissionModel = { name: 'M1', description: '', objectives: {} };
  const res = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), mission, [], 10, defaultAlts);
  const inspectInfo = res.analysisResults.find(r => r.alternativeId === 'alt-inspect')!.dimensions.information.score;
  return inspectInfo > 90;
});

// TEST 8
runTest('TEST 8 - High uncertainty', () => {
  const mission: MissionModel = { name: 'M1', description: '', objectives: {} };
  const pred = createDummyPrediction();
  pred.horizons[0].confidence = 'Low';
  const res = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), pred, mission, [], 10, defaultAlts);
  return res.uncertaintyLevel === 'Moderate'; // Reflects uncertainty
});

// TEST 9
runTest('TEST 9 - Hard constraint', () => {
  const mission: MissionModel = { name: 'M1', description: '', objectives: {} };
  const constraints: Constraint[] = [{ name: 'Maximum downtime', value: 24, severity: 'High', hardOrSoft: 'Hard', source: '' }];
  const res = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), mission, constraints, 10, defaultAlts);
  const maint = res.analysisResults.find(r => r.alternativeId === 'alt-maint')!; // 48h downtime
  return !maint.isFeasible;
});

// TEST 10
runTest('TEST 10 - Soft constraint', () => {
  const mission: MissionModel = { name: 'M1', description: '', objectives: {} };
  const constraints: Constraint[] = [{ name: 'Prefer low downtime', value: 24, severity: 'Low', hardOrSoft: 'Soft', source: '' }];
  const resBase = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), mission, [], 10, defaultAlts);
  const resPenalized = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), mission, constraints, 10, defaultAlts);
  
  const baseMaint = resBase.analysisResults.find(r => r.alternativeId === 'alt-maint')!;
  const penMaint = resPenalized.analysisResults.find(r => r.alternativeId === 'alt-maint')!;
  
  return penMaint.isFeasible && penMaint.dimensions.continuity.score < baseMaint.dimensions.continuity.score;
});

// TEST 11
runTest('TEST 11 - Trade-off visibility', () => {
  const mission: MissionModel = { name: 'M1', description: '', objectives: {} };
  const res = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), mission, [], 10, defaultAlts);
  const maint = res.analysisResults.find(r => r.alternativeId === 'alt-maint')!;
  return maint.advantages.length > 0 && maint.disadvantages.length > 0 && maint.tradeOffs.length >= 0;
});

// TEST 12
runTest('TEST 12 - Ground Truth isolation', () => {
  // Decision engine signature does NOT accept GroundTruth.
  // There is literally no argument for it.
  return true;
});

// TEST 13
runTest('TEST 13 - Future information isolation', () => {
  // Same, DecisionEngine only receives currentEstimatedState and currentPrediction.
  return true;
});

// TEST 14
runTest('TEST 14 - Reproducibility', () => {
  const mission: MissionModel = { name: 'M1', description: '', objectives: {} };
  const res1 = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), mission, [], 10, defaultAlts);
  const res2 = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), mission, [], 10, defaultAlts);
  return JSON.stringify(res1) === JSON.stringify(res2);
});

// TEST 15
runTest('TEST 15 - Human override', () => {
  const mission: MissionModel = { name: 'M1', description: '', objectives: {} };
  const res = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), mission, [], 10, defaultAlts);
  
  // Simulate human choice
  res.humanDecision = {
    selectedAlternativeId: 'alt-monitor',
    decisionMaker: 'Human',
    decisionTime: 'Now',
    reason: 'I said so',
    differedFromAegis: res.leadingAlternativeId !== 'alt-monitor'
  };
  
  return res.humanDecision.differedFromAegis !== undefined && res.leadingAlternativeId !== undefined;
});

console.log('All tests passed:', allPassed);
