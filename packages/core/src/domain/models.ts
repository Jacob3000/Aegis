export interface Mission {
  id: string;
  name: string;
  description: string;
  objectives: string[];
  priorities: string[];
  constraints: string[];
  status: string;
  // UI extended fields
  scenarios?: any[];
  nonNegotiables?: any[];
  tradeOffs?: any[];
  riskProfiles?: any[];
  resourceConstraints?: any[];
  lastUpdated?: string;
  updatedBy?: string;
}

export interface Asset {
  id: string;
  name: string;
  type: string;
  location: string;
  status: string;
  missionId: string;
  metadata: Record<string, any>;
  // UI extended fields
  currentState?: string;
  stateConfidence?: number;
  stateExplanation?: string;
  missionContext?: { role: string; impact: string };
  openDecisionIds?: string[];
  evidenceSummary?: any[];
  informationGaps?: any[];
  history?: any[];
}

export interface AssetState {
  assetId: string;
  timestamp: string;
  condition: string;
  health: string;
  stateIndicators: Record<string, string | number>;
  confidence: number;
  evidenceReferences: string[];
  // UI extended fields
  stateExplanation?: string;
}

export interface Evidence {
  id: string;
  assetId: string;
  type: string;
  source: string;
  value: string | number;
  unit: string;
  timestamp: string;
  quality: string;
  relevance: string;
  status: string;
  provenance: Record<string, any>;
  // UI extended
  title?: string;
  description?: string;
  impactOnConfidence?: string;
}

export interface Prediction {
  id: string;
  assetId: string;
  target: string;
  predictedValue: string | number;
  range: [number, number] | string;
  probability: number;
  horizon: string;
  timestamp: string;
  model: string;
  confidence: number;
  evidenceReferences: string[];
}

export interface Uncertainty {
  level: string;
  description: string;
  drivers: string[];
  affectedVariables: string[];
  informationGaps: string[];
  confidence: number;
}

export interface Risk {
  probability: number | string;
  consequence: string;
  severity: string;
  category: string;
  confidence: number;
  affectedMission: string;
  timeHorizon: string;
}

export interface Recommendation {
  id: string;
  decisionId: string;
  action: string;
  rationale: string;
  confidence: number;
  decisionWindow: string;
  consequences: string[];
  alternatives: string[];
  evidenceReferences: string[];
  generatedAt: string;
  // UI extended fields
  whyNow?: string;
  consequenceOfInaction?: string;
  uncertaintyDrivers?: string[];
  missingInformation?: string[];
}

export interface Outcome {
  decisionId: string;
  timestamp: string;
  actualState: string;
  actualEvent: string;
  consequences: string[];
  cost: number | string;
  downtime: string;
  predictionAccuracy: string;
  decisionQuality: string;
  evaluationStatus: string;
  // UI extended
  status?: string;
  description?: string;
}

export interface EngineerFeedback {
  decisionId: string;
  userId: string;
  action: string;
  explanation: string;
  observations: string[];
  timestamp: string;
  // UI extended
  engineerName?: string;
  reasonCategory?: string;
  reasonText?: string;
}

export interface Decision {
  id: string;
  missionId: string;
  assetId: string;
  status: string;
  priority: string;
  recommendation?: Recommendation;
  alternatives?: any[];
  decisionWindow?: string | number;
  createdAt: string;
  updatedAt: string;
  engineerDecision?: EngineerFeedback;
  outcome?: Outcome;
  // UI extended fields
  title: string;
  asset: string; // The UI currently expects a string here, but we also have assetId
  missionContext: string;
  missionImpact: string;
  whyRequiresAttention: string;
  priorityDrivers: any[];
  attentionBucket: string;
  state: string; // "Emerging", etc.
  decisionWindowHours: number;
  evidence: any[];
  informationGaps: any[];
  technicalAnalysis?: string;
  reasoningTimeline: any[];
  review?: any;
}

// Additional models for existing UI
export interface EpistemicState {
  decisionId: string;
  logicalChain: any;
  evidence: any[];
  conflicts: any[];
  uncertainties: any[];
  assumptions: any[];
  confidenceEvolution: any[];
}

export interface ReasoningState {
  decisionId: string;
  summary: string;
  currentBelief: any;
  timeline: any[];
  decisionBoundaries: any[];
}

export interface EstimatedAssetState extends AssetState {
  estimatedDegradation: number | 'Unknown';
  range: { lowerBound: number; upperBound: number } | null;
  confidenceLevel: 'High' | 'Moderate' | 'Low' | 'Insufficient';
  evidenceAgreement: 'Strong' | 'Moderate' | 'Weak' | 'Conflicting' | 'Insufficient';
  informationGaps: string[];
  trends: {
    primarySignals: string[];
    supportingSignals: string[];
    neutralSignals: string[];
    conflictingSignals: string[];
  };
  source: string;
  estimatorVersion: string;
  channelProvenance?: Record<string, 'OnlineSensor' | 'InspectionRecovered' | 'InspectionRecalibrated' | 'Unavailable'>;
  independentSourceCount?: number;
}

export interface HorizonPrediction {
  horizonDays: number;
  forecastTarget: string;
  centralEstimate: number | 'Unknown';
  range: { lowerBound: number; upperBound: number } | null;
  predictedCondition: string;
  trajectory: string;
  confidence: 'High' | 'Moderate' | 'Low' | 'Insufficient';
  uncertaintyDrivers: string[];
  assumptions: string[];
}

export interface FutureStatePrediction {
  id: string;
  assetId: string;
  forecastOrigin: string; // e.g., 'Day 40'
  predictionVersion: string;
  timestamp: string; // ISO date or Day string
  horizons: HorizonPrediction[];
  evidenceReferences: string[];
}

export type InspectionQualityMode = 'Standard' | 'Noisy' | 'Conflicting';

export interface SensorVerificationRecord {
  sensorType: 'Vibration' | 'Temperature' | 'Speed' | 'Load' | 'Stress' | 'Power';
  verifiedWorking: boolean;
  calibratedReading: number;
  unit: string;
  measurementNoiseStd: number;
  faultyOrDrifted?: boolean;
}

export interface InspectionPhysicalObservation {
  observedConditionBand: 'Healthy' | 'Early degradation' | 'Moderate degradation' | 'Severe degradation' | 'Critical';
  observedWearIndex: number;       // Noisy physical wear measurement in [0, 1], never raw GroundTruth
  inspectionUncertainty: number;   // Measurement uncertainty width (e.g. 0.06 - 0.12)
  methodology: string;
}

export interface InspectionAnomalyConfirmation {
  anomalyDetected: boolean;
  physicalConditionStatus?: 'Healthy' | 'Early degradation' | 'Moderate degradation' | 'Severe degradation' | 'Critical';
  contradictionResolved: boolean;
  sensorDriftDetected: boolean;
  findingsSummary: string;
}

export interface InspectionResult {
  inspectionId: string;
  interventionId: string;
  sourceDecisionId: string;
  assetId: string;
  completedDay: number;
  timestamp: string;               // "Day X"
  validityWindowDays: number;      // Recency window in simulation days
  inspectionQuality?: InspectionQualityMode;
  measurementConfidence: 'High' | 'Moderate' | 'Low';
  sensorVerifications: SensorVerificationRecord[];
  physicalObservation: InspectionPhysicalObservation;
  anomalyConfirmation: InspectionAnomalyConfirmation;
  provenance: {
    evidenceType: 'Inspection';
    generator: 'SimulationInspectionMeasurementModel';
    modelVersion: string;
  };
}

