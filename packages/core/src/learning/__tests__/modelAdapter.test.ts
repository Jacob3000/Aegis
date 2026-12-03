import { describe, it, expect } from 'vitest';
import {
  buildModelPrediction,
  createLocalModelAdapter,
  validateInferenceRequest,
  validateModelDescriptor,
} from '../modelAdapter';
import type { InferenceRequest, ModelDescriptor } from '../modelAdapter';

const descriptor: ModelDescriptor = {
  modelId: 'bearing-degradation',
  version: 'ridge-v1',
  modelType: 'ridge_regressor',
  target: 'degradation_h14',
  supportedAssetTypes: ['wind_turbine'],
  featureSchema: ['degradation_now', 'load_factor', 'temperature'],
  featureSchemaVersion: 'features-v1',
  horizon: { value: 14, unit: 'days' },
  limitations: ['Trained on simulation data only.'],
};

const request: InferenceRequest = {
  assetId: 'turbine-1',
  assetType: 'wind_turbine',
  target: 'degradation_h14',
  features: { degradation_now: 0.42, load_factor: 0.8, temperature: 41.5 },
  requestedAt: 1_700_000_000_000,
};

const lineage = {
  trainingRunId: 'run-1',
  trainingDatasetChecksum: 'fnv1a32:deadbeef',
  artefactChecksum: 'fnv1a32:feedface',
};

function buildAdapter() {
  return createLocalModelAdapter({
    descriptor,
    source: 'registry',
    lineage,
    now: () => 1_700_000_100_000,
    predict: () => ({
      predicted: { kind: 'distribution', mean: 0.5, stdDev: 0.05 },
      interval: { lower: 0.4, upper: 0.6, level: 0.95 },
    }),
  });
}

describe('model adapter contract (Stage 7)', () => {
  it('validates and normalises a descriptor', () => {
    const normalized = validateModelDescriptor({
      ...descriptor,
      modelId: ' bearing-degradation ',
      horizon: { value: 14, unit: 'days' },
    });
    expect(normalized.modelId).toBe('bearing-degradation');
    expect(normalized.horizon).toEqual({ value: 14, unit: 'days' });
    expect(normalized.limitations).toHaveLength(1);
  });

  it('rejects malformed descriptors', () => {
    expect(() => validateModelDescriptor({ ...descriptor, modelId: ' ' })).toThrowError(
      /modelId must be a non-empty string/
    );
    expect(() =>
      validateModelDescriptor({ ...descriptor, featureSchema: [] })
    ).toThrowError(/featureSchema must not be empty/);
    expect(() =>
      validateModelDescriptor({ ...descriptor, supportedAssetTypes: ['wind_turbine', 'wind_turbine'] })
    ).toThrowError(/must not contain duplicates/);
    expect(() =>
      validateModelDescriptor({ ...descriptor, horizon: { value: 0, unit: 'days' } })
    ).toThrowError(/horizon.value must be greater than zero/);
    expect(() =>
      validateModelDescriptor({
        ...descriptor,
        horizon: { value: 14, unit: 'weeks' as unknown as 'days' },
      })
    ).toThrowError(/horizon.unit must be one of/);
  });

  it('declares supported asset types and targets', () => {
    const adapter = buildAdapter();
    expect(adapter.supports('wind_turbine', 'degradation_h14')).toBe(true);
    expect(adapter.supports(' wind_turbine ', ' degradation_h14 ')).toBe(true);
    expect(adapter.supports('pump', 'degradation_h14')).toBe(false);
    expect(adapter.supports('wind_turbine', 'other_target')).toBe(false);
  });

  it('returns predictions with full provenance, horizon and uncertainty', () => {
    const adapter = buildAdapter();
    const prediction = adapter.predict(request);

    expect(prediction).toMatchObject({
      assetId: 'turbine-1',
      target: 'degradation_h14',
      horizon: { value: 14, unit: 'days' },
      predicted: { kind: 'distribution', mean: 0.5, stdDev: 0.05 },
      interval: { lower: 0.4, upper: 0.6, level: 0.95 },
      limitations: ['Trained on simulation data only.'],
      inferredAt: 1_700_000_100_000,
      provenance: {
        modelId: 'bearing-degradation',
        modelVersion: 'ridge-v1',
        modelType: 'ridge_regressor',
        target: 'degradation_h14',
        featureSchemaVersion: 'features-v1',
        source: 'registry',
        ...lineage,
      },
    });
  });

  it('describe returns an isolated copy of the descriptor', () => {
    const adapter = buildAdapter();
    const first = adapter.describe();
    first.featureSchema.push('injected');
    first.horizon.value = 99;
    const second = adapter.describe();
    expect(second.featureSchema).toEqual(descriptor.featureSchema);
    expect(second.horizon.value).toBe(14);
  });

  it('rejects unsupported assets, wrong targets and missing features', () => {
    const adapter = buildAdapter();
    expect(() => adapter.predict({ ...request, assetType: 'pump' })).toThrowError(
      /does not support asset type "pump"/
    );
    expect(() => adapter.predict({ ...request, target: 'other_target' })).toThrowError(
      /predicts "degradation_h14", not "other_target"/
    );
    const { load_factor: _missing, ...features } = request.features;
    void _missing;
    expect(() => adapter.predict({ ...request, features })).toThrowError(
      /missing required feature "load_factor"/
    );
    expect(() =>
      adapter.predict({ ...request, features: { ...request.features, load_factor: Number.NaN } })
    ).toThrowError(/request.features.load_factor must be a finite number/);
  });

  it('validates the prediction output it emits', () => {
    const adapter = createLocalModelAdapter({
      descriptor,
      now: () => 1_700_000_100_000,
      predict: () => ({
        predicted: { kind: 'point', value: 0.7 },
        interval: { lower: 0.4, upper: 0.6, level: 0.95 },
      }),
    });
    expect(() => adapter.predict(request)).toThrowError(
      /Predicted value must fall inside the reported interval/
    );
  });

  it('rejects intervals that are inverted or outside the probability range', () => {
    const input = {
      descriptor,
      request,
      predicted: { kind: 'point' as const, value: 0.5 },
      source: 'local' as const,
      inferredAt: 1_700_000_100_000,
    };
    expect(() =>
      buildModelPrediction({ ...input, interval: { lower: 0.6, upper: 0.4, level: 0.95 } })
    ).toThrowError(/interval.lower must be less than interval.upper/);
    expect(() =>
      buildModelPrediction({ ...input, interval: { lower: 0.4, upper: 0.6, level: 1 } })
    ).toThrowError(/interval.level must be between 0 and 1 exclusive/);
  });

  it('requires a valid inference timestamp and source', () => {
    const input = {
      descriptor,
      request,
      predicted: { kind: 'point' as const, value: 0.5 },
      source: 'local' as const,
      inferredAt: 1_700_000_100_000,
    };
    expect(() => buildModelPrediction({ ...input, inferredAt: 0 })).toThrowError(
      /inferredAt must be greater than zero/
    );
    expect(() =>
      buildModelPrediction({ ...input, source: 'vendor' as unknown as 'local' })
    ).toThrowError(/provenance.source must be one of/);
  });

  it('exposes a standalone request validator', () => {
    expect(validateInferenceRequest(request, descriptor)).toMatchObject({
      assetId: 'turbine-1',
      assetType: 'wind_turbine',
      target: 'degradation_h14',
      requestedAt: 1_700_000_000_000,
    });
  });
});
