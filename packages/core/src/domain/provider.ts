import { Mission, Asset, AssetState, Decision, Evidence, Prediction, FutureStatePrediction, Recommendation, Outcome, EngineerFeedback, EpistemicState, ReasoningState } from './models';
import { DecisionRecord, InformationRequest, DecisionSituation } from './decision';
import { GroundTruth } from '../simulation/models';
import { EvaluationRun } from './evaluation';
import { Intervention } from './intervention';

export interface DataProvider {
  getMissions(): Promise<Mission[]>;
  getMission(id: string): Promise<Mission | null>;
  
  getAssets(): Promise<Asset[]>;
  getAsset(id: string): Promise<Asset | null>;
  
  getAssetStates(assetId: string): Promise<AssetState[]>;
  getLatestAssetState(assetId: string): Promise<AssetState | null>;
  
  getDecisions(): Promise<Decision[]>;
  getDecision(id: string): Promise<Decision | null>;
  
  getEvidence(assetId: string): Promise<Evidence[]>;
  getPredictions(assetId: string): Promise<Prediction[]>;
  getFutureStatePredictions?(assetId: string): Promise<FutureStatePrediction[]>;
  getDecisionSituation?(assetId: string): Promise<DecisionSituation | null>;
  saveDecisionRecord?(record: DecisionRecord): Promise<void>;
  getDecisionRecords?(assetId: string): Promise<DecisionRecord[]>;
  saveInformationRequest?(request: InformationRequest): Promise<void>;
  saveIntervention?(intervention: Intervention): Promise<void>;
  getInterventions?(assetId: string): Promise<Intervention[]>;
  getRecommendations(decisionId: string): Promise<Recommendation[]>;
  
  getOutcomes(decisionId: string): Promise<Outcome[]>;
  getFeedback(decisionId: string): Promise<EngineerFeedback[]>;
  
  getEpistemicState(decisionId: string): Promise<EpistemicState | null>;
  getReasoningState(decisionId: string): Promise<ReasoningState | null>;
  
  submitFeedback?(feedback: EngineerFeedback): Promise<void>;
  getGroundTruthHistory?(assetId: string): Promise<GroundTruth[]>;
  getEvaluationHistory?(assetId: string): Promise<EvaluationRun[]>;
  saveEvaluationRun?(run: EvaluationRun): Promise<void>;
}
