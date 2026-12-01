// @ts-nocheck
import { DecisionEngine } from './src/decision/engine';
import { MissionModel, DecisionAlternative } from './src/domain/decision';
import { EstimatedAssetState, FutureStatePrediction } from './src/domain/models';

function createDummyState(): EstimatedAssetState {
  return {
    assetId: 'ast-1', condition: 'Early degradation', estimatedDegradation: 0.3,
    confidenceLevel: 'Moderate', evidenceAgreement: 'Moderate', informationGaps: ['No recent physical inspection'],
    evidenceReferences: [], timestamp: 'Day 40', trends: { primarySignals: [], supportingSignals: [], neutralSignals: [], conflictingSignals: [] },
    range: { lowerBound: 0.2, upperBound: 0.4 }, source: 'test', estimatorVersion: 'v1'
  };
}

function createDummyPrediction(): FutureStatePrediction {
  return {
    id: 'pred-1', assetId: 'ast-1', forecastOrigin: 'Day 40', predictionVersion: 'v1', timestamp: '2023-01-01',
    horizons: [
      { horizonDays: 7, forecastTarget: 'Day 47', centralEstimate: 0.35, range: { lowerBound: 0.25, upperBound: 0.45 }, predictedCondition: 'Moderate degradation', trajectory: 'Increasing', confidence: 'Moderate', uncertaintyDrivers: ['Data gap'], assumptions: [] }
    ],
    evidenceReferences: []
  };
}

const defaultAlts: DecisionAlternative[] = [
  { id: 'alt-monitor', name: 'Continue Monitoring', description: 'No action', actionType: 'Monitor', estimatedCost: 'Low', estimatedDowntime: 0, safetyImpact: 'Low', continuityImpact: 'Minimal Disruption', lifecycleImpact: 'None', informationImpact: 'Low', reversibility: 'High', timeRequirementDays: 0, prerequisites: [], predictedOutcomes: [], uncertainties: [], assumptions: [] },
  { id: 'alt-inspect', name: 'Schedule Inspection', description: 'Inspect physically', actionType: 'Information Gathering', estimatedCost: 'Moderate', estimatedDowntime: 8, safetyImpact: 'Moderate', continuityImpact: 'Moderate Disruption', lifecycleImpact: 'None', informationImpact: 'High', reversibility: 'High', timeRequirementDays: 2, prerequisites: [], predictedOutcomes: [], uncertainties: [], assumptions: [] },
  { id: 'alt-maint', name: 'Perform Maintenance', description: 'Fix it', actionType: 'Physical Intervention', estimatedCost: 'High', estimatedDowntime: 48, safetyImpact: 'High', continuityImpact: 'High Disruption', lifecycleImpact: 'Positive', informationImpact: 'Low', reversibility: 'Low', timeRequirementDays: 5, prerequisites: [], predictedOutcomes: [], uncertainties: [], assumptions: [] }
];

const engine = new DecisionEngine();

const missionA: MissionModel = { name: 'Mission A', description: '', objectives: { safety: { name: 'S', description: '', priority: 5 }, continuity: { name: 'C', description: '', priority: 2 }, cost: { name: 'Co', description: '', priority: 2 } } };
const missionB: MissionModel = { name: 'Mission B', description: '', objectives: { safety: { name: 'S', description: '', priority: 2 }, continuity: { name: 'C', description: '', priority: 5 }, cost: { name: 'Co', description: '', priority: 4 } } };

const resA = engine.analyzeSituation('d1', 'ast-1', 40, createDummyState(), createDummyPrediction(), missionA, [], 10, defaultAlts);
const resB = engine.analyzeSituation('d2', 'ast-1', 40, createDummyState(), createDummyPrediction(), missionB, [], 10, defaultAlts);

console.log("=== MISSION A RANKING ===");
resA.analysisResults.sort((a,b) => b.aggregateScore - a.aggregateScore).forEach(r => console.log(r.alternativeId, r.aggregateScore));

console.log("\n=== MISSION B RANKING ===");
resB.analysisResults.sort((a,b) => b.aggregateScore - a.aggregateScore).forEach(r => console.log(r.alternativeId, r.aggregateScore));

console.log("\n=== DECISION EXAMPLE (MISSION A) ===");
console.log(JSON.stringify(resA, null, 2));

