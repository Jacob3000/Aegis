import { describe, it, expect } from 'vitest';
import { buildDatasetManifest, validateSplitStrategy, verifyDatasetManifest } from '../manifest';
import { canonicalStringify, contentChecksum } from '../canonical';
import {
  bias,
  calibrationReport,
  intervalCoverage,
  mae,
  regressionReport,
  rmse,
  subgroupMetrics,
} from '../metrics';
import {
  evaluateBaseline,
  fitLinearTrend,
  fitPersistence,
  predictBaseline,
} from '../baseline';
import {
  buildTrainingRunRecord,
  compareToBaseline,
  computeReproducibilityHash,
  validateTrainingResults,
} from '../trainingRun';
import type { TrainingResults, TrainingRunConfig } from '../types';

const manifestInput = {
  name: 'Bearing degradation labelled set',
  dataRole: 'training' as const,
  schemaVersion: 'dataset-schema-v1',
  labelDefinition: 'Degradation stage at end of window: Healthy|Early|Moderate|Severe|Critical',
  sourceRecords: ['obs-1', 'obs-2', 'obs-3'],
  sourceDomain: 'Simulation' as const,
  sourceVersions: ['simulation-v0.1', 'estimator-v0.3'],
  featureSchema: ['vibration', 'temperature', 'load'],
  rowCount: 3,
  generationMethod: 'export-simulation-window',
  generatedAt: 1_700_000_000_000,
  split: {
    kind: 'temporal' as const,
    cutoff: 1_699_000_000_000,
    description: 'Train before cutoff, test after',
  },
};

const runConfig: TrainingRunConfig = {
  name: 'baseline-degradation-v1',
  modelType: 'linear_trend_regressor',
  targetDefinition: 'Degradation at 14-day horizon',
  featureSchemaVersion: 'features-v1',
  datasetChecksums: ['fnv1a32:aaaaaaaa', 'fnv1a32:bbbbbbbb'],
  datasetRoles: ['training', 'test'],
  split: { kind: 'asset', groupBy: 'assetId', description: 'Hold out every third asset' },
  seed: 7,
  codeVersion: 'commit-abc123',
  hyperparameters: { windowDays: 30 },
  libraryVersions: ['aegis-core@0.0.1'],
  limitations: ['Simulation-only data'],
};

const results: TrainingResults = {
  metrics: { mae: 0.04, rmse: 0.06 },
  baseline: { name: 'persistence', metrics: { mae: 0.08, rmse: 0.1 } },
  subgroupMetrics: {
    'asset-type:turbine': { n: 2, mae: 0.04, rmse: 0.06, bias: 0.01 },
  },
  calibrationReport: { brierScore: 0.12 },
  artefact: { location: 's3://aegis/models/v1', checksum: 'sha256:deadbeef' },
  failureCases: ['Under-predicts rapid degradation after day 40'],
};

describe('learning canonicalisation and manifests', () => {
  it('canonicalises object key order so checksums are stable', () => {
    expect(canonicalStringify({ b: 1, a: { d: 2, c: 3 } })).toBe(
      canonicalStringify({ a: { c: 3, d: 2 }, b: 1 })
    );
    expect(contentChecksum({ a: 1, b: 2 })).toBe(contentChecksum({ b: 2, a: 1 }));
    expect(contentChecksum({ a: 1 })).not.toBe(contentChecksum({ a: 2 }));
  });

  it('builds a manifest with a checksum that changes when the snapshot changes', () => {
    const first = buildDatasetManifest(manifestInput);
    const second = buildDatasetManifest({ ...manifestInput });
    expect(first.checksum).toBe(second.checksum);
    expect(first.checksum).toMatch(/^fnv1a32:[0-9a-f]{8}$/);

    const relabelled = buildDatasetManifest({
      ...manifestInput,
      labelDefinition: 'Different labels',
    });
    expect(relabelled.checksum).not.toBe(first.checksum);

    expect(
      verifyDatasetManifest({ ...manifestInput, manifest: first })
    ).toBe(true);
  });

  it('rejects incomplete manifests and random row-level splits', () => {
    expect(() => buildDatasetManifest({ ...manifestInput, sourceRecords: [] })).toThrow(
      /sourceRecords must not be empty/
    );
    expect(() => buildDatasetManifest({ ...manifestInput, sourceVersions: [] })).toThrow(
      /sourceVersions must not be empty/
    );
    expect(() => buildDatasetManifest({ ...manifestInput, featureSchema: [] })).toThrow(
      /featureSchema must not be empty/
    );
    expect(() => buildDatasetManifest({ ...manifestInput, rowCount: 0 })).toThrow(
      /rowCount must be a positive integer/
    );
    expect(() =>
      validateSplitStrategy({ kind: 'random', description: 'row-level' } as never)
    ).toThrow(/random row-level splits leak/);
    expect(() =>
      validateSplitStrategy({ kind: 'asset', groupBy: ' ', description: 'x' })
    ).toThrow(/groupBy must be a non-empty string/);
    expect(() =>
      validateSplitStrategy({ kind: 'temporal', cutoff: 0, description: 'x' })
    ).toThrow(/cutoff must be a positive timestamp/);
  });
});

describe('learning evaluation metrics', () => {
  const points = [
    { actual: 1, predicted: 1.5 },
    { actual: 2, predicted: 1.5 },
  ];

  it('computes error metrics deterministically', () => {
    expect(mae(points)).toBe(0.5);
    expect(rmse(points)).toBeCloseTo(Math.sqrt(0.25), 10);
    expect(bias(points)).toBe(0);
    expect(intervalCoverage([
      { actual: 1, lower: 0.5, upper: 1.5 },
      { actual: 2, lower: 0.5, upper: 1.5 },
    ])).toBe(0.5);
  });

  it('reports per-subgroup metrics rather than only pooled results', () => {
    const report = subgroupMetrics([
      { actual: 1, predicted: 1, group: 'turbine' },
      { actual: 2, predicted: 4, group: 'turbine' },
      { actual: 5, predicted: 5, group: 'pump' },
    ]);
    expect(report.turbine.n).toBe(2);
    expect(report.turbine.mae).toBe(1);
    expect(report.pump.mae).toBe(0);
  });

  it('produces calibration bins, brier score and ECE', () => {
    const report = calibrationReport(
      [
        { predictedProbability: 0.05, observed: 0 },
        { predictedProbability: 0.95, observed: 1 },
      ],
      10
    );
    expect(report.bins).toHaveLength(2);
    expect(report.brierScore).toBeCloseTo(0.0025, 10);
    expect(report.expectedCalibrationError).toBeCloseTo(0.05, 10);
  });

  it('builds a full regression report', () => {
    const report = regressionReport([
      { actual: 1, predicted: 1, group: 'a' },
      { actual: 2, predicted: 3, group: 'a' },
    ]);
    expect(report.n).toBe(2);
    expect(report.mae).toBe(0.5);
    expect(report.subgroups.a.mae).toBe(0.5);
  });
});

describe('baseline prediction models', () => {
  const series = [
    { x: 1, y: 1 },
    { x: 2, y: 2 },
    { x: 3, y: 3 },
    { x: 4, y: 4 },
  ];

  it('fits persistence from the last training point', () => {
    const model = fitPersistence(series.slice(0, 3));
    expect(model.lastY).toBe(3);
    expect(predictBaseline(model, 99)).toBe(3);
  });

  it('fits a deterministic linear trend', () => {
    const model = fitLinearTrend(series.slice(0, 3));
    expect(model.slope).toBeCloseTo(1, 10);
    expect(model.intercept).toBeCloseTo(0, 10);
    expect(predictBaseline(model, 10)).toBeCloseTo(10, 10);
  });

  it('evaluates on a holdout without fitting on it', () => {
    const { predictions, model } = evaluateBaseline('linear_trend', series, 2);
    expect(model.trainingPoints).toBe(2);
    expect(predictions).toEqual([
      { actual: 3, predicted: 3 },
      { actual: 4, predicted: 4 },
    ]);
  });

  it('refuses a holdout that leaves no evaluation points', () => {
    expect(() => evaluateBaseline('persistence', series, 4)).toThrow(
      /must leave at least one holdout point/
    );
  });
});

describe('training-run reproducibility and completion gates', () => {
  it('produces the same hash for equivalent configs and a different hash for a new seed', () => {
    const first = computeReproducibilityHash(runConfig);
    const reordered = computeReproducibilityHash({
      ...runConfig,
      libraryVersions: [...runConfig.libraryVersions],
    });
    expect(first).toBe(reordered);
    expect(computeReproducibilityHash({ ...runConfig, seed: 8 })).not.toBe(first);
    expect(computeReproducibilityHash({ ...runConfig, codeVersion: 'commit-def456' })).not.toBe(
      first
    );
  });

  it('rejects operational datasets, duplicate roles and random splits', () => {
    expect(() =>
      computeReproducibilityHash({
        ...runConfig,
        datasetRoles: ['training', 'operational'],
      })
    ).toThrow(/Operational datasets cannot be used to train/);
    expect(() =>
      computeReproducibilityHash({
        ...runConfig,
        datasetRoles: ['training', 'training'],
      })
    ).toThrow(/Duplicate dataset role/);
    expect(() =>
      computeReproducibilityHash({
        ...runConfig,
        split: { kind: 'random', description: 'row-level' } as never,
      })
    ).toThrow(/random row-level splits leak/);
    expect(() =>
      computeReproducibilityHash({
        ...runConfig,
        datasetRoles: ['test'],
        datasetChecksums: ['fnv1a32:cccccccc'],
      })
    ).toThrow(/training dataset is required/i);
  });

  it('requires baseline comparison, subgroup reporting and calibration', () => {
    expect(() =>
      validateTrainingResults({
        ...results,
        baseline: { name: 'persistence', metrics: { accuracy: 0.5 } },
      })
    ).toThrow(/must overlap the baseline metrics/);
    expect(() =>
      validateTrainingResults({ ...results, subgroupMetrics: {} })
    ).toThrow(/at least one subgroup/);
    expect(() =>
      validateTrainingResults({ ...results, calibrationReport: undefined as never })
    ).toThrow(/calibrationReport is required/);
    expect(() =>
      validateTrainingResults({
        ...results,
        artefact: { location: '', checksum: '' },
      })
    ).toThrow(/artefact.location must be a non-empty string/);
  });

  it('builds a completed record and compares candidate against baseline', () => {
    const record = buildTrainingRunRecord(runConfig, results, 1_700_000_100_000);
    expect(record.reproducibilityHash).toMatch(/^fnv1a32:[0-9a-f]{8}$/);
    expect(record.results.metrics.mae).toBe(0.04);

    const comparison = compareToBaseline(results);
    expect(comparison.map((c) => c.metric)).toEqual(['mae', 'rmse']);
    expect(comparison.every((c) => c.direction === 'improved')).toBe(true);
    expect(comparison[0].delta).toBeCloseTo(-0.04, 10);
    expect(comparison[1].delta).toBeCloseTo(-0.04, 10);
  });
});
