import { EstimatedAssetState, FutureStatePrediction } from './models';

export interface Objective {
  name: string;
  description: string;
  priority: 1 | 2 | 3 | 4 | 5; // 1: Low, 5: Critical
}

export interface MissionModel {
  name: string;
  description: string;
  objectives: Record<string, Objective>; // e.g. { "safety": { name: "Safety", priority: 5 } }
}

export interface Constraint {
  name: string;
  value: number | string;
  unit?: string;
  severity: string;
  hardOrSoft: 'Hard' | 'Soft';
  source: string;
}

export interface DecisionAlternative {
  id: string;
  name: string;
  description: string;
  actionType: string; // e.g., 'Physical Intervention', 'Information Gathering', 'Monitor'
  estimatedCost: 'Low' | 'Moderate' | 'High' | 'Very High' | 'Unknown';
  estimatedDowntime: number; // in hours or days
  safetyImpact: string;
  continuityImpact: string;
  lifecycleImpact: string;
  informationImpact: string;
  reversibility: 'High' | 'Moderate' | 'Low' | 'Unknown';
  timeRequirementDays: number;
  prerequisites: string[];
  predictedOutcomes: string[];
  uncertainties: string[];
  assumptions: string[];
}

export interface DecisionQualityDimension {
  name: string;
  score: number; // 0-100
  weight: number; // 0-1 (sums to 1 across dimensions generally, but flexible)
  explanation: string;
}

export interface DecisionAnalysis {
  alternativeId: string;
  isFeasible: boolean;
  infeasibilityReason?: string;
  dimensions: Record<string, DecisionQualityDimension>;
  aggregateScore: number;
  qualityLevel: 'Excellent' | 'Strong' | 'Acceptable' | 'Weak' | 'Poor' | 'Infeasible';
  advantages: string[];
  disadvantages: string[];
  tradeOffs: string[];
  informationDependencies: string[];
  uncertainties: string[];
}

export interface DecisionSituation {
  decisionId: string;
  assetId: string;
  simulationDay: number;
  currentEstimatedState: EstimatedAssetState;
  currentPrediction: FutureStatePrediction;
  mission: MissionModel;
  constraints: Constraint[];
  timeAvailableDays: number;
  urgency: 'Low' | 'Moderate' | 'High' | 'Critical';
  informationGaps: string[];
  uncertaintyLevel: string;
  decisionQualityConfiguration: any; // Weights, etc.
  source: string;
  availableAlternatives: DecisionAlternative[];
  analysisResults: DecisionAnalysis[];
  leadingAlternativeId?: string;
  humanDecision?: {
    selectedAlternativeId: string;
    decisionMaker: string;
    decisionTime: string;
    reason: string;
    note?: string;
    differedFromAegis: boolean;
  };
  decisionEngineVersion: string;
}


export type DecisionStatus = 'Open' | 'Decided' | 'Deferred' | 'Information Requested' | 'Cancelled' | 'Expired';

export interface HumanDecision {
  decisionId: string;
  selectedAlternativeId?: string;
  decisionMaker: string;
  decisionTime: string;
  reason: string;
  differedFromAegis: boolean;
  decisionStatus: DecisionStatus;
  selectedAtSimulationDay: number;
  notes?: string;
}

export interface InformationRequest {
  requestId: string;
  decisionId: string;
  requestedInformation: string;
  reason: string;
  requestedBy: string;
  createdAt: string;
  simulationDay: number;
  status: 'Requested' | 'Available' | 'Cancelled';
}

export interface DecisionRecord {
  recordId: string;
  timestamp: string;
  simulationDay: number;
  situationSnapshot: DecisionSituation;
  humanDecision: HumanDecision;
  informationRequests: InformationRequest[];
}
