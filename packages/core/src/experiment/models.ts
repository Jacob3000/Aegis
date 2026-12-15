import { SimulationConfig } from '../simulation/models';
import { EstimatedAssetState, FutureStatePrediction } from '../domain/models';
import { DecisionRecord } from '../domain/decision';
import { EvaluationRun } from '../domain/evaluation';

export type ScenarioStatus = 'Draft' | 'Ready' | 'Running' | 'Completed' | 'Failed';

export interface Scenario {
  scenarioId: string;
  name: string;
  description: string;
  assetId: string;
  durationDays: number;
  seed: number;
  scenarioVersion: string;
  createdAt: string;
  status: ScenarioStatus;
  configuration: SimulationConfig;
  type: string;
  /** Available intervention period in simulated days (Scenario Lab §3.1). */
  decisionWindowDays?: number;
}

export type ExperimentStatus = 'Running' | 'Completed' | 'Failed';

export interface ExperimentSummary {
  finalEstimatedCondition?: string;
  finalGroundTruthCondition?: string;
  finalEstimatedDegradation?: number;
  finalGroundTruthDegradation?: number;
  numberOfPredictions: number;
  numberOfDecisions: number;
  numberOfHumanDecisions: number;
  evaluationStatus: 'Pending' | 'Completed' | 'Failed';
}

export interface ExperimentRun {
  experimentId: string;
  scenarioId: string;
  scenarioVersion: string;
  seed: number;
  assetId: string;
  startedAt: string;
  completedAt?: string;
  simulationStartDay: number;
  simulationEndDay: number;
  status: ExperimentStatus;
  configurationSnapshot: SimulationConfig;
  // Safe for operators: derived exclusively from estimator output and
  // observable simulated evidence. Ground truth never appears here.
  operatorTimeline?: Array<{
    day: number;
    estimatedCondition: string;
    estimatedDegradation: number | null;
    confidence: string;
    evidenceCount: number;
  }>;
  evaluationId?: string;
  evaluationRun?: EvaluationRun;
  summary?: ExperimentSummary;
  error?: string;
}
