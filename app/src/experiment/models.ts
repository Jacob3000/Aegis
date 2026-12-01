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
  evaluationId?: string;
  evaluationRun?: EvaluationRun;
  summary?: ExperimentSummary;
  error?: string;
}
