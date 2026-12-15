import { Scenario } from './models';
import { HumanAction } from './actions';
import { DecisionEngine } from '../decision/engine';
import {
  DecisionAlternative,
  DecisionRecord,
  DecisionSituation,
  DecisionStatus,
  MissionModel,
} from '../domain/decision';
import { PolicyInformationSnapshot } from '../domain/policy';
import { EstimatedAssetState, FutureStatePrediction } from '../domain/models';
import { calculateEpistemicReliability } from '../evaluation/epistemicReliability';
import { calculateResearchUrgency } from '../evaluation/decisionUrgency';
import { determineActionPosture, ActionPostureState } from '../evaluation/actionPosture';

export type ScenarioActionPosture =
  | 'observe'
  | 'investigate'
  | 'prepare'
  | 'act'
  | 'escalate';

export interface ScenarioAssessmentRecommendation {
  action: HumanAction;
  alternativeId: string | null;
  alternativeName: string | null;
  rationale: string;
  confidence: 'High' | 'Moderate' | 'Low' | 'Insufficient';
  aggregateScore: number | null;
  qualityLevel: string | null;
}

export interface ScenarioAssessmentPrediction {
  horizonDays: number;
  centralEstimate: number | 'Unknown';
  range: { lowerBound: number; upperBound: number } | null;
  confidence: string;
  trajectory: string;
}

/**
 * Operator-safe Aegis assessment. Contains no GroundTruth: it is derived from
 * estimated state, predictions, evidence provenance and the decision engine.
 */
export interface ScenarioAssessment {
  assessmentId: string;
  scenarioId: string;
  assetId: string;
  day: number;
  estimatedCondition: string;
  estimatedDegradation: number | null;
  range: { lowerBound: number; upperBound: number } | null;
  confidence: string;
  evidenceAgreement: string;
  evidenceIds: string[];
  evidenceGaps: string[];
  contradictions: string[];
  predictions: ScenarioAssessmentPrediction[];
  urgencyIndicator: number;
  urgencyBand: string;
  epistemicReliability: {
    level: string;
    score: number;
    informationGaps: string[];
  };
  actionPosture: ScenarioActionPosture;
  postureRationale: string;
  postureFocus: string;
  recommendation: ScenarioAssessmentRecommendation;
  informationGaps: string[];
  decisionWindowDays: number;
  versions: {
    decisionEngine: string;
    actionPosture: string;
    epistemicReliability: string;
  };
  provenance: 'simulated';
}

const DEFAULT_DECISION_WINDOW_DAYS = 7;

const DEFAULT_MISSION: MissionModel = {
  name: 'Safe Operations',
  description: 'Maintain safe operation while preserving operational continuity.',
  objectives: {
    safety: { name: 'Safety', description: '', priority: 5 },
    continuity: { name: 'Continuity', description: '', priority: 3 },
    cost: { name: 'Cost', description: '', priority: 2 },
  },
};

const ALTERNATIVE_SPECS: Array<{ humanAction: HumanAction; alternative: DecisionAlternative }> = [
  {
    humanAction: 'continue-operating',
    alternative: {
      id: 'alt-continue-operating',
      name: 'Continue Operating and Monitor',
      description: 'Take no physical action and continue observing the asset.',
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
      assumptions: [],
    },
  },
  {
    humanAction: 'inspect',
    alternative: {
      id: 'alt-inspect',
      name: 'Conduct Inspection',
      description: 'Gather targeted field evidence before committing to intervention.',
      actionType: 'Information Gathering',
      estimatedCost: 'Moderate',
      estimatedDowntime: 4,
      safetyImpact: 'Moderate',
      continuityImpact: 'Moderate Disruption',
      lifecycleImpact: 'None',
      informationImpact: 'High',
      reversibility: 'High',
      timeRequirementDays: 1,
      prerequisites: [],
      predictedOutcomes: [],
      uncertainties: [],
      assumptions: [],
    },
  },
  {
    humanAction: 'reduce-load',
    alternative: {
      id: 'alt-reduce-load',
      name: 'Reduce Operating Load',
      description: 'Curtail mechanical load to slow degradation while remaining operational.',
      actionType: 'Operational Adjustment',
      estimatedCost: 'Low',
      estimatedDowntime: 0,
      safetyImpact: 'High',
      continuityImpact: 'Moderate Disruption',
      lifecycleImpact: 'Positive',
      informationImpact: 'Low',
      reversibility: 'High',
      timeRequirementDays: 0,
      prerequisites: [],
      predictedOutcomes: [],
      uncertainties: [],
      assumptions: [],
    },
  },
  {
    humanAction: 'schedule-maintenance',
    alternative: {
      id: 'alt-schedule-maintenance',
      name: 'Schedule Maintenance',
      description: 'Plan and perform corrective maintenance within the decision window.',
      actionType: 'Physical Intervention',
      estimatedCost: 'High',
      estimatedDowntime: 24,
      safetyImpact: 'High',
      continuityImpact: 'High Disruption',
      lifecycleImpact: 'Positive',
      informationImpact: 'Low',
      reversibility: 'Low',
      timeRequirementDays: 3,
      prerequisites: [],
      predictedOutcomes: [],
      uncertainties: [],
      assumptions: [],
    },
  },
  {
    humanAction: 'repair-component',
    alternative: {
      id: 'alt-repair-component',
      name: 'Repair Component',
      description: 'Repair the affected component without full replacement.',
      actionType: 'Physical Intervention',
      estimatedCost: 'Moderate',
      estimatedDowntime: 16,
      safetyImpact: 'High',
      continuityImpact: 'Moderate Disruption',
      lifecycleImpact: 'Positive',
      informationImpact: 'Low',
      reversibility: 'Low',
      timeRequirementDays: 2,
      prerequisites: [],
      predictedOutcomes: [],
      uncertainties: [],
      assumptions: [],
    },
  },
  {
    humanAction: 'replace-component',
    alternative: {
      id: 'alt-replace-component',
      name: 'Replace Component',
      description: 'Replace the affected component and reset its condition state.',
      actionType: 'Physical Intervention',
      estimatedCost: 'Very High',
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
      assumptions: [],
    },
  },
  {
    humanAction: 'shut-down',
    alternative: {
      id: 'alt-shut-down',
      name: 'Shut Down Asset',
      description: 'Stop operation to eliminate load-driven degradation while offline.',
      actionType: 'Operational Shutdown',
      estimatedCost: 'High',
      estimatedDowntime: 48,
      safetyImpact: 'High',
      continuityImpact: 'High Disruption',
      lifecycleImpact: 'Neutral',
      informationImpact: 'Low',
      reversibility: 'Moderate',
      timeRequirementDays: 0,
      prerequisites: [],
      predictedOutcomes: [],
      uncertainties: [],
      assumptions: [],
    },
  },
  {
    humanAction: 'escalate',
    alternative: {
      id: 'alt-escalate',
      name: 'Escalate for Expert Assessment',
      description: 'Raise the decision to senior engineering authority for review.',
      actionType: 'Escalation',
      estimatedCost: 'Low',
      estimatedDowntime: 0,
      safetyImpact: 'Moderate',
      continuityImpact: 'Minimal Disruption',
      lifecycleImpact: 'None',
      informationImpact: 'Moderate',
      reversibility: 'High',
      timeRequirementDays: 1,
      prerequisites: [],
      predictedOutcomes: [],
      uncertainties: [],
      assumptions: [],
    },
  },
];

const HUMAN_ACTION_BY_ALTERNATIVE: Record<string, HumanAction> = Object.fromEntries(
  ALTERNATIVE_SPECS.map((spec) => [spec.alternative.id, spec.humanAction])
);

function toPosture(posture: ActionPostureState): ScenarioActionPosture {
  return posture.toLowerCase() as ScenarioActionPosture;
}

export function humanActionForAlternativeId(alternativeId: string): HumanAction | null {
  return HUMAN_ACTION_BY_ALTERNATIVE[alternativeId] ?? null;
}

export function alternativeIdForHumanAction(action: HumanAction): string | null {
  const spec = ALTERNATIVE_SPECS.find((candidate) => candidate.humanAction === action);
  return spec ? spec.alternative.id : null;
}

export interface BuildAssessmentInput {
  scenario: Scenario;
  day: number;
  currentState: EstimatedAssetState;
  prediction: FutureStatePrediction;
  evidenceIds?: string[];
  decisionWindowDays?: number;
}

export interface ScenarioDecisionContext {
  decisionSituation: DecisionSituation;
  alternatives: DecisionAlternative[];
  urgencyIndicator: number;
  urgencyBand: string;
  epistemic: ReturnType<typeof calculateEpistemicReliability>;
  posture: ReturnType<typeof determineActionPosture>;
  recommendedAction: HumanAction;
  decisionWindowDays: number;
}

export function buildScenarioDecisionContext(input: BuildAssessmentInput): ScenarioDecisionContext {
  const { scenario, day, currentState, prediction } = input;
  const decisionWindowDays =
    input.decisionWindowDays ?? scenario.decisionWindowDays ?? DEFAULT_DECISION_WINDOW_DAYS;

  const alternatives = ALTERNATIVE_SPECS.map((spec) => spec.alternative);
  const decisionEngine = new DecisionEngine();
  const decisionSituation: DecisionSituation = decisionEngine.analyzeSituation(
    `assessment-${scenario.scenarioId}-d${day}`,
    scenario.assetId,
    day,
    currentState,
    prediction,
    DEFAULT_MISSION,
    [],
    decisionWindowDays,
    alternatives
  );

  const snapshot: PolicyInformationSnapshot = {
    decisionId: decisionSituation.decisionId,
    simulationDay: day,
    scenarioId: scenario.scenarioId,
    assetId: scenario.assetId,
    decisionSituation,
  };

  const urgencyIndicator = calculateResearchUrgency(snapshot);
  const epistemic = calculateEpistemicReliability(snapshot);
  const posture = determineActionPosture(urgencyIndicator, epistemic, snapshot);
  const leadingId = decisionSituation.leadingAlternativeId ?? null;
  const recommendedAction: HumanAction =
    (leadingId && HUMAN_ACTION_BY_ALTERNATIVE[leadingId]) || 'continue-operating';

  return {
    decisionSituation,
    alternatives,
    urgencyIndicator,
    urgencyBand: posture.urgencyBand,
    epistemic,
    posture,
    recommendedAction,
    decisionWindowDays,
  };
}

/**
 * Builds an operator-safe Aegis assessment using the existing DecisionEngine,
 * epistemic reliability and action posture modules. GroundTruth is never read.
 */
export function buildScenarioAssessment(input: BuildAssessmentInput): ScenarioAssessment {
  const context = buildScenarioDecisionContext(input);
  const { scenario, day, currentState, prediction } = input;
  const {
    decisionSituation,
    alternatives,
    urgencyIndicator,
    urgencyBand,
    epistemic,
    posture,
    recommendedAction,
    decisionWindowDays,
  } = context;

  const leadingId = decisionSituation.leadingAlternativeId ?? null;
  const leadingAlternative = leadingId
    ? alternatives.find((alternative) => alternative.id === leadingId) ?? null
    : null;
  const leadingAnalysis = leadingId
    ? decisionSituation.analysisResults.find((analysis) => analysis.alternativeId === leadingId) ?? null
    : null;

  const confidence = epistemic.reliabilityLevel;

  const rationaleParts: string[] = [];
  if (leadingAlternative) {
    rationaleParts.push(
      `Decision engine leads with "${leadingAlternative.name}"${
        leadingAnalysis ? ` (${leadingAnalysis.qualityLevel}, score ${leadingAnalysis.aggregateScore})` : ''
      }.`
    );
  }
  rationaleParts.push(posture.postureJustification);

  const contradictions = new Set<string>();
  for (const signal of currentState.trends?.conflictingSignals ?? []) {
    contradictions.add(signal);
  }
  if (epistemic.evidenceAgreement === 'Conflicting') {
    contradictions.add('Cross-sensor evidence is conflicting.');
  }

  const evidenceGaps = Array.from(
    new Set([
      ...(decisionSituation.informationGaps ?? []),
      ...(currentState.informationGaps ?? []),
      ...(epistemic.informationGaps ?? []),
    ])
  );

  return {
    assessmentId: `assessment-${scenario.scenarioId}-d${day}`,
    scenarioId: scenario.scenarioId,
    assetId: scenario.assetId,
    day,
    estimatedCondition: currentState.condition,
    estimatedDegradation:
      typeof currentState.estimatedDegradation === 'number' ? currentState.estimatedDegradation : null,
    range: currentState.range,
    confidence: currentState.confidenceLevel,
    evidenceAgreement: currentState.evidenceAgreement,
    evidenceIds: (input.evidenceIds ?? currentState.evidenceReferences ?? []).slice(0, 100),
    evidenceGaps,
    contradictions: Array.from(contradictions),
    predictions: prediction.horizons.map((horizon) => ({
      horizonDays: horizon.horizonDays,
      centralEstimate: horizon.centralEstimate,
      range: horizon.range,
      confidence: horizon.confidence,
      trajectory: horizon.trajectory,
    })),
    urgencyIndicator,
    urgencyBand: posture.urgencyBand,
    epistemicReliability: {
      level: epistemic.reliabilityLevel,
      score: epistemic.reliabilityScore,
      informationGaps: epistemic.informationGaps,
    },
    actionPosture: toPosture(posture.posture),
    postureRationale: posture.postureJustification,
    postureFocus: posture.recommendedPostureFocus,
    recommendation: {
      action: recommendedAction,
      alternativeId: leadingId,
      alternativeName: leadingAlternative?.name ?? null,
      rationale: rationaleParts.join(' '),
      confidence,
      aggregateScore: leadingAnalysis?.aggregateScore ?? null,
      qualityLevel: leadingAnalysis?.qualityLevel ?? null,
    },
    informationGaps: evidenceGaps,
    decisionWindowDays,
    versions: {
      decisionEngine: decisionSituation.decisionEngineVersion,
      actionPosture: posture.actionPostureVersion,
      epistemicReliability: epistemic.epistemicReliabilityVersion,
    },
    provenance: 'simulated',
  };
}

export interface ScenarioDecisionRecordInput {
  recordId: string;
  timestamp: string;
  simulationDay: number;
  action: HumanAction;
  rationale: string;
  decisionMaker: string;
  decisionTime?: string;
  selectedAlternativeId?: string | null;
  decisionStatus?: DecisionStatus;
  notes?: string;
}

/**
 * Reconstructs the decision situation as it was at the decision day and pairs
 * it with the human selection for evaluation. GroundTruth is not read here.
 */
export function buildScenarioDecisionRecord(input: {
  scenario: Scenario;
  currentState: EstimatedAssetState;
  prediction: FutureStatePrediction;
  decision: ScenarioDecisionRecordInput;
}): DecisionRecord {
  const { scenario, currentState, prediction, decision } = input;
  const context = buildScenarioDecisionContext({
    scenario,
    day: decision.simulationDay,
    currentState,
    prediction,
  });

  const selectedAlternativeId =
    decision.selectedAlternativeId ?? alternativeIdForHumanAction(decision.action) ?? undefined;
  const leadingAlternativeId = context.decisionSituation.leadingAlternativeId;
  const decisionStatus = decision.decisionStatus ?? 'Decided';
  const decisionTime = decision.decisionTime ?? decision.timestamp;
  const differedFromAegis =
    selectedAlternativeId !== undefined &&
    leadingAlternativeId !== undefined &&
    selectedAlternativeId !== leadingAlternativeId;

  const humanDecision = {
    decisionId: decision.recordId,
    selectedAlternativeId,
    decisionMaker: decision.decisionMaker,
    decisionTime,
    reason: decision.rationale,
    differedFromAegis,
    decisionStatus,
    selectedAtSimulationDay: decision.simulationDay,
    notes: decision.notes,
  };

  return {
    recordId: decision.recordId,
    timestamp: decision.timestamp,
    simulationDay: decision.simulationDay,
    situationSnapshot: {
      ...context.decisionSituation,
      humanDecision: {
        selectedAlternativeId: selectedAlternativeId ?? '',
        decisionMaker: decision.decisionMaker,
        decisionTime,
        reason: decision.rationale,
        note: decision.notes,
        differedFromAegis,
      },
    },
    humanDecision,
    informationRequests: [],
  };
}
