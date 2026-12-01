import { ExperimentRun } from '../experiment/models';
import { EvaluationRun, PredictionMetrics } from '../domain/evaluation';

export interface CharacterisationFinding {
  type: 'Observation' | 'Interpretation' | 'Hypothesis' | 'Limitation';
  description: string;
}

export interface FailureCase {
  failureCaseId: string;
  experimentRunId: string;
  scenarioId: string;
  simulationDay: number;
  category: 'Estimation' | 'Prediction' | 'Uncertainty' | 'Decision' | 'System';
  severity: 'High' | 'Moderate' | 'Low';
  description: string;
  suspectedCause: string;
  modelVersions: {
    estimatorVersion: string;
    predictionVersion: string;
    evaluatorVersion: string;
  };
}

export interface ScenarioCharacterisation {
  scenarioId: string;
  scenarioName: string;
  runCount: number;
  seeds: number[];
  
  estimationMetrics: {
    mae: number;
    bias: number;
    maxError: number;
    medianError?: number;
    classificationAccuracy: number;
  };
  
  predictionMetricsByConfidence: {
    [confidence: string]: PredictionMetrics;
  };
  
  degradationResponseLatency: {
    threshold: number;
    averageDelay: number | null;
    falsePositiveCount: number;
    missedDetectionCount: number;
  }[];
  
  predictionMetricsByHorizon: {
    [horizon: number]: PredictionMetrics;
  };
  
  decisionMetrics: {
    totalDecisions: number;
    agreementCount: number;
    divergenceCount: number;
    unnecessaryChangesCount: number;
    infoRequestCount: number;
    deferredCount: number;
    decisionStabilityScore: number;
  };
  
  failureCases: FailureCase[];
}

export interface BaselineCharacterisation {
  characterisationId: string;
  characterisationVersion: string;
  createdAt: string;
  experimentRunIds: string[];
  
  scenarioSummaries: ScenarioCharacterisation[];
  
  overallMetrics: {
    totalRuns: number;
    overallEstimationMAE: number;
    overallPredictionMAE: number;
  };
  
  findings: CharacterisationFinding[];
  failureCases: FailureCase[];
  
  modelVersions: {
    estimatorVersion: string;
    predictionVersion: string;
    decisionEngineVersion: string;
    evaluationEngineVersion: string;
  };
}
