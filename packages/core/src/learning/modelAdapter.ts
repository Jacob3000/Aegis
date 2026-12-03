export type HorizonUnit = 'hours' | 'days' | 'cycles';

export interface PredictionHorizon {
  value: number;
  unit: HorizonUnit;
}

export type PredictionDistribution =
  | { kind: 'point'; value: number }
  | { kind: 'distribution'; mean: number; stdDev: number };

export interface PredictionInterval {
  lower: number;
  upper: number;
  level: number;
}

export interface ModelDescriptor {
  modelId: string;
  version: string;
  modelType: string;
  target: string;
  supportedAssetTypes: string[];
  featureSchema: string[];
  featureSchemaVersion: string;
  horizon: PredictionHorizon;
  limitations: string[];
}

export type InferenceSource = 'registry' | 'local' | 'simulation';

export interface ModelLineage {
  trainingRunId?: string;
  trainingDatasetChecksum?: string;
  artefactChecksum?: string;
}

export interface InferenceProvenance extends ModelLineage {
  modelId: string;
  modelVersion: string;
  modelType: string;
  target: string;
  featureSchemaVersion: string;
  source: InferenceSource;
}

export interface InferenceRequest {
  assetId: string;
  assetType: string;
  target: string;
  features: Record<string, number>;
  requestedAt: number;
}

export interface ModelPrediction {
  assetId: string;
  target: string;
  horizon: PredictionHorizon;
  predicted: PredictionDistribution;
  interval?: PredictionInterval;
  provenance: InferenceProvenance;
  limitations: string[];
  inferredAt: number;
}

export interface ModelAdapter {
  describe(): ModelDescriptor;
  supports(assetType: string, target: string): boolean;
  predict(request: InferenceRequest): ModelPrediction;
}

const HORIZON_UNITS: readonly HorizonUnit[] = ['hours', 'days', 'cycles'];
const INFERENCE_SOURCES: readonly InferenceSource[] = ['registry', 'local', 'simulation'];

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

function requirePositive(value: number, name: string): number {
  const number = requireFinite(value, name);
  if (number <= 0) throw new Error(`${name} must be greater than zero`);
  return number;
}

function requireTimestamp(value: number, name: string): number {
  return requirePositive(value, name);
}

function requireStringList(values: string[], name: string, allowEmpty = false): string[] {
  if (!Array.isArray(values)) throw new Error(`${name} must be an array of strings`);
  const out = values.map((value, i) => requireNonEmpty(value, `${name}[${i}]`));
  if (!allowEmpty && out.length === 0) throw new Error(`${name} must not be empty`);
  if (new Set(out).size !== out.length) throw new Error(`${name} must not contain duplicates`);
  return out;
}

function validateHorizon(horizon: PredictionHorizon): PredictionHorizon {
  if (horizon === null || typeof horizon !== 'object') {
    throw new Error('horizon is required');
  }
  if (!HORIZON_UNITS.includes(horizon.unit)) {
    throw new Error(`horizon.unit must be one of ${HORIZON_UNITS.join(', ')}`);
  }
  return { value: requirePositive(horizon.value, 'horizon.value'), unit: horizon.unit };
}

function validateInterval(interval: PredictionInterval): PredictionInterval {
  if (interval === null || typeof interval !== 'object') {
    throw new Error('interval must be an object when provided');
  }
  const lower = requireFinite(interval.lower, 'interval.lower');
  const upper = requireFinite(interval.upper, 'interval.upper');
  const level = requireFinite(interval.level, 'interval.level');
  if (lower >= upper) throw new Error('interval.lower must be less than interval.upper');
  if (level <= 0 || level >= 1) throw new Error('interval.level must be between 0 and 1 exclusive');
  return { lower, upper, level };
}

function validateDistribution(distribution: PredictionDistribution): PredictionDistribution {
  if (distribution === null || typeof distribution !== 'object') {
    throw new Error('predicted distribution is required');
  }
  if (distribution.kind === 'point') {
    return { kind: 'point', value: requireFinite(distribution.value, 'predicted.value') };
  }
  if (distribution.kind === 'distribution') {
    return {
      kind: 'distribution',
      mean: requireFinite(distribution.mean, 'predicted.mean'),
      stdDev: requirePositive(distribution.stdDev, 'predicted.stdDev'),
    };
  }
  throw new Error('predicted.kind must be "point" or "distribution"');
}

export function validateModelDescriptor(descriptor: ModelDescriptor): ModelDescriptor {
  if (descriptor === null || typeof descriptor !== 'object') {
    throw new Error('Model descriptor is required');
  }
  return {
    modelId: requireNonEmpty(descriptor.modelId, 'modelId'),
    version: requireNonEmpty(descriptor.version, 'version'),
    modelType: requireNonEmpty(descriptor.modelType, 'modelType'),
    target: requireNonEmpty(descriptor.target, 'target'),
    supportedAssetTypes: requireStringList(
      descriptor.supportedAssetTypes,
      'supportedAssetTypes'
    ),
    featureSchema: requireStringList(descriptor.featureSchema, 'featureSchema'),
    featureSchemaVersion: requireNonEmpty(
      descriptor.featureSchemaVersion,
      'featureSchemaVersion'
    ),
    horizon: validateHorizon(descriptor.horizon),
    limitations: requireStringList(descriptor.limitations, 'limitations', true),
  };
}

export function validateInferenceRequest(
  request: InferenceRequest,
  descriptor: ModelDescriptor
): InferenceRequest {
  const normalized = validateModelDescriptor(descriptor);
  if (request === null || typeof request !== 'object') {
    throw new Error('Inference request is required');
  }
  const assetId = requireNonEmpty(request.assetId, 'request.assetId');
  const assetType = requireNonEmpty(request.assetType, 'request.assetType');
  const target = requireNonEmpty(request.target, 'request.target');
  const requestedAt = requireTimestamp(request.requestedAt, 'request.requestedAt');

  if (!normalized.supportedAssetTypes.includes(assetType)) {
    throw new Error(
      `Model "${normalized.modelId}" does not support asset type "${assetType}" (supported: ${normalized.supportedAssetTypes.join(', ')})`
    );
  }
  if (normalized.target !== target) {
    throw new Error(
      `Model "${normalized.modelId}" predicts "${normalized.target}", not "${target}"`
    );
  }
  if (request.features === null || typeof request.features !== 'object' || Array.isArray(request.features)) {
    throw new Error('request.features must be an object of numeric features');
  }
  const features: Record<string, number> = {};
  for (const feature of normalized.featureSchema) {
    if (!(feature in request.features)) {
      throw new Error(`request.features is missing required feature "${feature}"`);
    }
    features[feature] = requireFinite(request.features[feature], `request.features.${feature}`);
  }
  return { assetId, assetType, target, features, requestedAt };
}

function validateLineage(lineage: ModelLineage | undefined): ModelLineage {
  const out: ModelLineage = {};
  if (lineage?.trainingRunId !== undefined) {
    out.trainingRunId = requireNonEmpty(lineage.trainingRunId, 'lineage.trainingRunId');
  }
  if (lineage?.trainingDatasetChecksum !== undefined) {
    out.trainingDatasetChecksum = requireNonEmpty(
      lineage.trainingDatasetChecksum,
      'lineage.trainingDatasetChecksum'
    );
  }
  if (lineage?.artefactChecksum !== undefined) {
    out.artefactChecksum = requireNonEmpty(lineage.artefactChecksum, 'lineage.artefactChecksum');
  }
  return out;
}

export function validateModelPrediction(prediction: ModelPrediction): ModelPrediction {
  if (prediction === null || typeof prediction !== 'object') {
    throw new Error('Model prediction is required');
  }
  const horizon = validateHorizon(prediction.horizon);
  const predicted = validateDistribution(prediction.predicted);
  const interval = prediction.interval ? validateInterval(prediction.interval) : undefined;
  if (interval) {
    const reference = predicted.kind === 'point' ? predicted.value : predicted.mean;
    if (reference < interval.lower || reference > interval.upper) {
      throw new Error('Predicted value must fall inside the reported interval');
    }
  }
  const provenance = prediction.provenance;
  if (provenance === null || typeof provenance !== 'object') {
    throw new Error('prediction.provenance is required');
  }
  if (!INFERENCE_SOURCES.includes(provenance.source)) {
    throw new Error(`provenance.source must be one of ${INFERENCE_SOURCES.join(', ')}`);
  }
  const target = requireNonEmpty(prediction.target, 'prediction.target');
  if (provenance.target !== target) {
    throw new Error('provenance.target must match prediction.target');
  }
  return {
    assetId: requireNonEmpty(prediction.assetId, 'prediction.assetId'),
    target,
    horizon,
    predicted,
    ...(interval ? { interval } : {}),
    provenance: {
      modelId: requireNonEmpty(provenance.modelId, 'provenance.modelId'),
      modelVersion: requireNonEmpty(provenance.modelVersion, 'provenance.modelVersion'),
      modelType: requireNonEmpty(provenance.modelType, 'provenance.modelType'),
      target,
      featureSchemaVersion: requireNonEmpty(
        provenance.featureSchemaVersion,
        'provenance.featureSchemaVersion'
      ),
      source: provenance.source,
      ...validateLineage(provenance),
    },
    limitations: requireStringList(prediction.limitations, 'limitations', true),
    inferredAt: requireTimestamp(prediction.inferredAt, 'inferredAt'),
  };
}

export interface ModelPredictionInput {
  descriptor: ModelDescriptor;
  request: InferenceRequest;
  predicted: PredictionDistribution;
  interval?: PredictionInterval;
  source: InferenceSource;
  lineage?: ModelLineage;
  inferredAt: number;
}

export function buildModelPrediction(input: ModelPredictionInput): ModelPrediction {
  const descriptor = validateModelDescriptor(input.descriptor);
  const request = validateInferenceRequest(input.request, descriptor);
  return validateModelPrediction({
    assetId: request.assetId,
    target: descriptor.target,
    horizon: { ...descriptor.horizon },
    predicted: input.predicted,
    ...(input.interval ? { interval: input.interval } : {}),
    provenance: {
      modelId: descriptor.modelId,
      modelVersion: descriptor.version,
      modelType: descriptor.modelType,
      target: descriptor.target,
      featureSchemaVersion: descriptor.featureSchemaVersion,
      source: input.source,
      ...validateLineage(input.lineage),
    },
    limitations: [...descriptor.limitations],
    inferredAt: input.inferredAt,
  });
}

export interface LocalModelAdapterOptions {
  descriptor: ModelDescriptor;
  predict: (request: InferenceRequest) => {
    predicted: PredictionDistribution;
    interval?: PredictionInterval;
  };
  source?: InferenceSource;
  lineage?: ModelLineage;
  now?: () => number;
}

export function createLocalModelAdapter(options: LocalModelAdapterOptions): ModelAdapter {
  const descriptor = validateModelDescriptor(options.descriptor);
  const source = options.source ?? 'local';
  if (!INFERENCE_SOURCES.includes(source)) {
    throw new Error(`adapter source must be one of ${INFERENCE_SOURCES.join(', ')}`);
  }
  const now = options.now ?? Date.now;
  const lineage = options.lineage ? { ...options.lineage } : undefined;

  return {
    describe(): ModelDescriptor {
      return {
        ...descriptor,
        supportedAssetTypes: [...descriptor.supportedAssetTypes],
        featureSchema: [...descriptor.featureSchema],
        horizon: { ...descriptor.horizon },
        limitations: [...descriptor.limitations],
      };
    },
    supports(assetType: string, target: string): boolean {
      return (
        descriptor.supportedAssetTypes.includes(assetType.trim()) &&
        descriptor.target === target.trim()
      );
    },
    predict(request: InferenceRequest): ModelPrediction {
      const normalized = validateInferenceRequest(request, descriptor);
      const output = options.predict(normalized);
      return buildModelPrediction({
        descriptor,
        request: normalized,
        predicted: output.predicted,
        interval: output.interval,
        source,
        lineage,
        inferredAt: now(),
      });
    },
  };
}
