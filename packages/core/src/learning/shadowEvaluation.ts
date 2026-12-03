import { bias, mae, rmse } from './metrics';
import { validateModelPrediction } from './modelAdapter';
import type { ModelPrediction, PredictionHorizon } from './modelAdapter';

export interface ShadowPrediction {
  modelVersionId: string;
  prediction: ModelPrediction;
}

export interface ShadowObservation {
  value: number;
  observedAt: number;
}

export interface ShadowOutcome {
  modelVersionId: string;
  assetId: string;
  target: string;
  horizon: PredictionHorizon;
  predictedValue: number;
  observedValue: number;
  error: number;
  absoluteError: number;
  intervalCovered: boolean | null;
  leadTime: number;
  inferredAt: number;
  observedAt: number;
  provenance: ModelPrediction['provenance'];
  limitations: string[];
}

export interface ShadowSummary {
  count: number;
  modelVersionIds: string[];
  mae: number;
  rmse: number;
  bias: number;
  intervalCoverage: number | null;
  intervalCount: number;
  meanLeadTime: number;
  maxAbsoluteError: number;
  worst: {
    assetId: string;
    modelVersionId: string;
    absoluteError: number;
    observedAt: number;
  } | null;
}

export interface ShadowComparison {
  count: number;
  candidateMae: number;
  incumbentMae: number;
  maeDelta: number;
  candidateRmse: number;
  incumbentRmse: number;
  rmseDelta: number;
  candidateBetter: number;
  incumbentBetter: number;
  ties: number;
}

function requireNonEmpty(value: string, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }
  return value.trim();
}

function requireFinite(value: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${name} must be a finite number`);
  }
  return value;
}

function requireTimestamp(value: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive timestamp`);
  }
  return value;
}

function centralPrediction(prediction: ModelPrediction): number {
  return prediction.predicted.kind === 'point'
    ? prediction.predicted.value
    : prediction.predicted.mean;
}

export function evaluateShadowOutcome(
  input: ShadowPrediction,
  observation: ShadowObservation
): ShadowOutcome {
  if (input === null || typeof input !== 'object') {
    throw new Error('Shadow prediction is required');
  }
  const modelVersionId = requireNonEmpty(input.modelVersionId, 'modelVersionId');
  const prediction = validateModelPrediction(input.prediction);
  if (observation === null || typeof observation !== 'object') {
    throw new Error('Shadow observation is required');
  }
  const observedValue = requireFinite(observation.value, 'observation.value');
  const observedAt = requireTimestamp(observation.observedAt, 'observation.observedAt');
  if (observedAt < prediction.inferredAt) {
    throw new Error('observation.observedAt cannot precede prediction.inferredAt');
  }
  const predictedValue = centralPrediction(prediction);
  const error = predictedValue - observedValue;
  const interval = prediction.interval;
  return {
    modelVersionId,
    assetId: prediction.assetId,
    target: prediction.target,
    horizon: { ...prediction.horizon },
    predictedValue,
    observedValue,
    error,
    absoluteError: Math.abs(error),
    intervalCovered: interval
      ? observedValue >= interval.lower && observedValue <= interval.upper
      : null,
    leadTime: observedAt - prediction.inferredAt,
    inferredAt: prediction.inferredAt,
    observedAt,
    provenance: { ...prediction.provenance },
    limitations: [...prediction.limitations],
  };
}

export function summariseShadowOutcomes(outcomes: ShadowOutcome[]): ShadowSummary {
  if (!Array.isArray(outcomes) || outcomes.length === 0) {
    throw new Error('Shadow summary requires at least one outcome');
  }
  for (const outcome of outcomes) {
    requireNonEmpty(outcome.modelVersionId, 'outcome.modelVersionId');
    requireFinite(outcome.predictedValue, 'outcome.predictedValue');
    requireFinite(outcome.observedValue, 'outcome.observedValue');
  }
  const points = outcomes.map((outcome) => ({
    actual: outcome.observedValue,
    predicted: outcome.predictedValue,
  }));
  const withIntervals = outcomes.filter((outcome) => outcome.intervalCovered !== null);
  const covered = withIntervals.filter((outcome) => outcome.intervalCovered === true).length;
  let worst: ShadowSummary['worst'] = null;
  for (const outcome of outcomes) {
    if (!worst || outcome.absoluteError > worst.absoluteError) {
      worst = {
        assetId: outcome.assetId,
        modelVersionId: outcome.modelVersionId,
        absoluteError: outcome.absoluteError,
        observedAt: outcome.observedAt,
      };
    }
  }
  return {
    count: outcomes.length,
    modelVersionIds: [...new Set(outcomes.map((outcome) => outcome.modelVersionId))],
    mae: mae(points),
    rmse: rmse(points),
    bias: bias(points),
    intervalCoverage: withIntervals.length === 0 ? null : covered / withIntervals.length,
    intervalCount: withIntervals.length,
    meanLeadTime:
      outcomes.reduce((sum, outcome) => sum + outcome.leadTime, 0) / outcomes.length,
    maxAbsoluteError: worst?.absoluteError ?? 0,
    worst,
  };
}

function outcomeKey(outcome: ShadowOutcome): string {
  return [
    outcome.assetId,
    outcome.target,
    outcome.horizon.value,
    outcome.horizon.unit,
    outcome.observedAt,
  ].join('|');
}

function indexOutcomes(outcomes: ShadowOutcome[]): Map<string, ShadowOutcome> {
  const index = new Map<string, ShadowOutcome>();
  for (const outcome of outcomes) {
    const key = outcomeKey(outcome);
    if (index.has(key)) {
      throw new Error(`Duplicate shadow outcome for key "${key}"`);
    }
    index.set(key, outcome);
  }
  return index;
}

export function compareShadowOutcomes(
  candidate: ShadowOutcome[],
  incumbent: ShadowOutcome[]
): ShadowComparison {
  const candidateIndex = indexOutcomes(candidate);
  const incumbentIndex = indexOutcomes(incumbent);
  const keys = [...candidateIndex.keys()].filter((key) => incumbentIndex.has(key));
  if (keys.length === 0) {
    throw new Error('Shadow comparison requires overlapping candidate and incumbent outcomes');
  }
  const candidatePoints = keys.map((key) => {
    const outcome = candidateIndex.get(key) as ShadowOutcome;
    return { actual: outcome.observedValue, predicted: outcome.predictedValue };
  });
  const incumbentPoints = keys.map((key) => {
    const outcome = incumbentIndex.get(key) as ShadowOutcome;
    return { actual: outcome.observedValue, predicted: outcome.predictedValue };
  });
  let candidateBetter = 0;
  let incumbentBetter = 0;
  let ties = 0;
  for (const key of keys) {
    const candidateError = (candidateIndex.get(key) as ShadowOutcome).absoluteError;
    const incumbentError = (incumbentIndex.get(key) as ShadowOutcome).absoluteError;
    if (candidateError < incumbentError) candidateBetter += 1;
    else if (candidateError > incumbentError) incumbentBetter += 1;
    else ties += 1;
  }
  const candidateMae = mae(candidatePoints);
  const incumbentMae = mae(incumbentPoints);
  const candidateRmse = rmse(candidatePoints);
  const incumbentRmse = rmse(incumbentPoints);
  return {
    count: keys.length,
    candidateMae,
    incumbentMae,
    maeDelta: candidateMae - incumbentMae,
    candidateRmse,
    incumbentRmse,
    rmseDelta: candidateRmse - incumbentRmse,
    candidateBetter,
    incumbentBetter,
    ties,
  };
}
