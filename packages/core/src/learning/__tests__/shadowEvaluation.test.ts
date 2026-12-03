import { describe, it, expect } from 'vitest';
import { buildModelPrediction } from '../modelAdapter';
import type { ModelDescriptor, ModelPrediction } from '../modelAdapter';
import {
  compareShadowOutcomes,
  evaluateShadowOutcome,
  summariseShadowOutcomes,
} from '../shadowEvaluation';
import type { ShadowObservation, ShadowPrediction } from '../shadowEvaluation';

const descriptor: ModelDescriptor = {
  modelId: 'bearing-degradation',
  version: 'ridge-v1',
  modelType: 'ridge_regressor',
  target: 'degradation_h14',
  supportedAssetTypes: ['wind_turbine'],
  featureSchema: ['degradation_now'],
  featureSchemaVersion: 'features-v1',
  horizon: { value: 14, unit: 'days' },
  limitations: ['Simulation only.'],
};

function prediction(
  modelVersion: string,
  value: number,
  options: { assetId?: string; inferredAt?: number; interval?: { lower: number; upper: number; level: number } } = {}
): ShadowPrediction {
  const input = {
    descriptor: { ...descriptor, version: modelVersion },
    request: {
      assetId: options.assetId ?? 'turbine-1',
      assetType: 'wind_turbine',
      target: 'degradation_h14',
      features: { degradation_now: 0.4 },
      requestedAt: 1_700_000_000_000,
    },
    predicted: { kind: 'point' as const, value },
    source: 'registry' as const,
    lineage: { trainingRunId: `run-${modelVersion}` },
    inferredAt: options.inferredAt ?? 1_700_000_000_000,
    ...(options.interval ? { interval: options.interval } : {}),
  };
  return { modelVersionId: modelVersion, prediction: buildModelPrediction(input) as ModelPrediction };
}

const observation: ShadowObservation = { value: 0.5, observedAt: 1_700_001_209_600_000 };

describe('shadow evaluation (Stage 7)', () => {
  it('computes error, coverage and lead time from a shadow prediction', () => {
    const outcome = evaluateShadowOutcome(
      prediction('candidate-v1', 0.6, { interval: { lower: 0.4, upper: 0.7, level: 0.95 } }),
      observation
    );
    expect(outcome).toMatchObject({
      modelVersionId: 'candidate-v1',
      assetId: 'turbine-1',
      target: 'degradation_h14',
      horizon: { value: 14, unit: 'days' },
      predictedValue: 0.6,
      observedValue: 0.5,
      intervalCovered: true,
      leadTime: 1_700_001_209_600_000 - 1_700_000_000_000,
      provenance: { modelVersion: 'candidate-v1', source: 'registry' },
      limitations: ['Simulation only.'],
    });
    expect(outcome.error).toBeCloseTo(0.1);
    expect(outcome.absoluteError).toBeCloseTo(0.1);
  });

  it('uses the distribution mean and reports interval misses', () => {
    const shadow = prediction('candidate-v1', 0);
    const distribution = {
      ...shadow,
      prediction: {
        ...shadow.prediction,
        predicted: { kind: 'distribution' as const, mean: 0.2, stdDev: 0.05 },
        interval: { lower: 0.1, upper: 0.3, level: 0.9 },
      },
    };
    const outcome = evaluateShadowOutcome(distribution, observation);
    expect(outcome.predictedValue).toBe(0.2);
    expect(outcome.intervalCovered).toBe(false);
  });

  it('rejects an observation that precedes the inference', () => {
    expect(() =>
      evaluateShadowOutcome(prediction('candidate-v1', 0.6), {
        value: 0.5,
        observedAt: 1_699_999_999_999,
      })
    ).toThrowError(/observation.observedAt cannot precede prediction.inferredAt/);
  });

  it('summarises MAE, RMSE, bias, coverage and worst case', () => {
    const outcomes = [
      evaluateShadowOutcome(
        prediction('candidate-v1', 0.6, { interval: { lower: 0.4, upper: 0.7, level: 0.95 } }),
        { value: 0.5, observedAt: 1_700_000_100_000 }
      ),
      evaluateShadowOutcome(prediction('candidate-v1', 0.2), {
        value: 0.4,
        observedAt: 1_700_000_200_000,
      }),
    ];
    const summary = summariseShadowOutcomes(outcomes);
    expect(summary.count).toBe(2);
    expect(summary.modelVersionIds).toEqual(['candidate-v1']);
    expect(summary.mae).toBeCloseTo(0.15);
    expect(summary.rmse).toBeCloseTo(Math.sqrt(0.025));
    expect(summary.bias).toBeCloseTo(-0.05);
    expect(summary.intervalCoverage).toBe(1);
    expect(summary.intervalCount).toBe(1);
    expect(summary.meanLeadTime).toBe(150_000);
    expect(summary.maxAbsoluteError).toBe(0.2);
    expect(summary.worst).toEqual({
      assetId: 'turbine-1',
      modelVersionId: 'candidate-v1',
      absoluteError: 0.2,
      observedAt: 1_700_000_200_000,
    });
  });

  it('reports no interval coverage when intervals are absent', () => {
    const summary = summariseShadowOutcomes([
      evaluateShadowOutcome(prediction('candidate-v1', 0.3), observation),
    ]);
    expect(summary.intervalCoverage).toBeNull();
    expect(summary.intervalCount).toBe(0);
  });

  it('compares candidate and incumbent on the same observations only', () => {
    const observedAt = 1_700_000_100_000;
    const candidate = [
      evaluateShadowOutcome(prediction('candidate-v1', 0.55), { value: 0.5, observedAt }),
      evaluateShadowOutcome(prediction('candidate-v1', 0.9, { assetId: 'turbine-2' }), {
        value: 0.4,
        observedAt,
      }),
    ];
    const incumbent = [
      evaluateShadowOutcome(prediction('incumbent-v1', 0.8), { value: 0.5, observedAt }),
    ];
    const comparison = compareShadowOutcomes(candidate, incumbent);
    expect(comparison).toMatchObject({
      count: 1,
      candidateBetter: 1,
      incumbentBetter: 0,
      ties: 0,
    });
    expect(comparison.candidateMae).toBeCloseTo(0.05);
    expect(comparison.incumbentMae).toBeCloseTo(0.3);
    expect(comparison.maeDelta).toBeCloseTo(-0.25);
    expect(comparison.rmseDelta).toBeCloseTo(0.05 - 0.3);
  });

  it('refuses comparisons without overlapping observations or with duplicates', () => {
    const observedAt = 1_700_000_100_000;
    expect(() =>
      compareShadowOutcomes(
        [evaluateShadowOutcome(prediction('candidate-v1', 0.5), { value: 0.5, observedAt })],
        [evaluateShadowOutcome(prediction('incumbent-v1', 0.5), { value: 0.5, observedAt: observedAt + 1 })]
      )
    ).toThrowError(/requires overlapping candidate and incumbent outcomes/);

    const duplicate = evaluateShadowOutcome(prediction('candidate-v1', 0.5), {
      value: 0.5,
      observedAt,
    });
    expect(() => compareShadowOutcomes([duplicate, duplicate], [])).toThrowError(
      /Duplicate shadow outcome/
    );
  });
});
