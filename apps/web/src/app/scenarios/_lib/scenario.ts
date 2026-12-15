import type { Tone } from '@/components/ui';

export type ScenarioSessionStatus =
  | 'configured'
  | 'running'
  | 'paused'
  | 'awaiting_decision'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type HumanActionView =
  | 'continue-operating'
  | 'inspect'
  | 'schedule-maintenance'
  | 'repair-component'
  | 'replace-component'
  | 'reduce-load'
  | 'shut-down'
  | 'escalate';

export const HUMAN_ACTION_OPTIONS: ReadonlyArray<{ value: HumanActionView; label: string }> = [
  { value: 'continue-operating', label: 'Continue operating' },
  { value: 'inspect', label: 'Inspect' },
  { value: 'schedule-maintenance', label: 'Schedule maintenance' },
  { value: 'repair-component', label: 'Repair component' },
  { value: 'replace-component', label: 'Replace component' },
  { value: 'reduce-load', label: 'Reduce load' },
  { value: 'shut-down', label: 'Shut down' },
  { value: 'escalate', label: 'Escalate' },
];

export interface AssessmentPredictionView {
  horizonDays: number;
  centralEstimate: number | 'Unknown';
  range: { lowerBound: number; upperBound: number } | null;
  confidence: string;
  trajectory: string;
}

export interface ScenarioAssessmentView {
  assessmentId: string;
  scenarioId: string;
  day: number;
  estimatedCondition: string;
  estimatedDegradation: number | null;
  range: { lowerBound: number; upperBound: number } | null;
  confidence: string;
  evidenceAgreement: string;
  evidenceIds: string[];
  evidenceGaps: string[];
  contradictions: string[];
  predictions: AssessmentPredictionView[];
  urgencyIndicator: number;
  urgencyBand: string;
  epistemicReliability: {
    level: string;
    score: number;
    informationGaps: string[];
  };
  actionPosture: string;
  postureRationale: string;
  postureFocus: string;
  recommendation: {
    action: HumanActionView;
    alternativeId: string | null;
    alternativeName: string | null;
    rationale: string;
    confidence: string;
    aggregateScore: number | null;
    qualityLevel: string | null;
  };
  decisionWindowDays: number;
  informationGaps: string[];
  provenance: 'simulated';
}

export interface TimelinePointView {
  day: number;
  estimatedCondition: string;
  estimatedDegradation: number | null;
  confidence: string;
  evidenceCount: number;
}

export interface EvaluationMetricsView {
  state?: {
    mae: number;
    bias: number;
    maxError: number;
    classificationAccuracy: number;
    validSamples: number;
    medianError?: number;
  };
  prediction?: {
    overall?: {
      mae: number;
      bias: number;
      maxError: number;
      intervalCoverage: number;
      meanIntervalWidth: number;
      validPredictions: number;
      medianError?: number;
    };
  };
  decision?: {
    totalDecisions: number;
    agreementCount: number;
    divergenceCount: number;
    decidedCount: number;
    insufficientFollowUpCount: number;
  };
}

export interface SessionResultView {
  finalEstimatedCondition?: string;
  finalEstimatedDegradation?: number | null;
  predictionCount?: number;
  timeline?: TimelinePointView[];
  assessment?: ScenarioAssessmentView;
  evidenceBoundary?: string;
  evaluationStatus?: string;
}

export function actionLabel(action: string): string {
  return HUMAN_ACTION_OPTIONS.find((option) => option.value === action)?.label ?? action;
}

export function formatPercent(value: number | null | undefined, digits = 0): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'Unknown';
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatNumber(value: number | null | undefined, digits = 2): string {
  if (typeof value !== 'number' || Number.isNaN(value)) return 'Unknown';
  return value.toFixed(digits);
}

export function formatDay(day: number | null | undefined): string {
  return typeof day === 'number' ? `Day ${day}` : 'Day —';
}

export function statusTone(status: string): Tone {
  switch (status) {
    case 'running':
      return 'amber';
    case 'awaiting_decision':
      return 'purple';
    case 'paused':
      return 'blue';
    case 'completed':
      return 'green';
    case 'failed':
      return 'red';
    case 'cancelled':
      return 'zinc';
    default:
      return 'zinc';
  }
}

export function postureTone(posture: string): Tone {
  switch (posture.toLowerCase()) {
    case 'observe':
      return 'green';
    case 'investigate':
      return 'blue';
    case 'prepare':
      return 'amber';
    case 'act':
      return 'red';
    case 'escalate':
      return 'purple';
    default:
      return 'zinc';
  }
}

export function isActiveStatus(status: string): boolean {
  return status === 'running' || status === 'paused' || status === 'awaiting_decision';
}

export function canAdvanceStatus(status: string): boolean {
  return status === 'running';
}

export function assessmentTimeline(
  assessments: ReadonlyArray<{ simulationDay: number; payload: unknown }>
): TimelinePointView[] {
  return assessments
    .map((row) => {
      const payload = row.payload as ScenarioAssessmentView | null;
      if (!payload) return null;
      return {
        day: row.simulationDay,
        estimatedCondition: payload.estimatedCondition,
        estimatedDegradation: payload.estimatedDegradation,
        confidence: payload.confidence,
        evidenceCount: payload.evidenceIds?.length ?? 0,
      } satisfies TimelinePointView;
    })
    .filter((point): point is TimelinePointView => point !== null)
    .sort((a, b) => a.day - b.day);
}

export function evaluationMetrics(payload: unknown): EvaluationMetricsView | null {
  if (!payload || typeof payload !== 'object') return null;
  const results = (payload as { results?: { metrics?: EvaluationMetricsView } }).results;
  return results?.metrics ?? null;
}

export function describeMismatch(field: string): string {
  switch (field) {
    case 'scenarioId':
      return 'Different scenario identifier';
    case 'scenarioVersion':
      return 'Different scenario version';
    case 'seed':
      return 'Different random seed';
    case 'durationDays':
      return 'Different duration';
    case 'configurationHash':
      return 'Different configuration';
    case 'engineVersion':
      return 'Different simulation engine version';
    case 'modelVersions':
      return 'Different estimation/prediction model versions';
    default:
      return field;
  }
}
