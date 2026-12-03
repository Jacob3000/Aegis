import { contentChecksum } from './canonical';
import { validateSplitStrategy } from './manifest';
import type {
  DatasetRole,
  TrainingResults,
  TrainingRunConfig,
  TrainingRunRecord,
} from './types';

const DATASET_ROLES: readonly DatasetRole[] = [
  'training',
  'validation',
  'test',
  'operational',
];

function requireNonEmpty(value: string, name: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }
  return value.trim();
}

function assertFiniteMetricRecord(record: unknown, name: string): Record<string, number> {
  if (record === null || typeof record !== 'object' || Array.isArray(record)) {
    throw new Error(`${name} must be an object of numeric metrics`);
  }
  const out: Record<string, number> = {};
  const entries = Object.entries(record as Record<string, unknown>);
  if (entries.length === 0) throw new Error(`${name} must contain at least one metric`);
  for (const [key, value] of entries) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`${name}.${key} must be a finite number`);
    }
    out[key] = value;
  }
  return out;
}

/**
 * AI_ML_LEARNING_SPEC §5: every run records dataset versions, target, feature
 * schema, split strategy, seed, code version, hyperparameters and library
 * versions. Operational data is never used for training (DATA_STRATEGY §7).
 */
export function validateTrainingRunConfig(config: TrainingRunConfig): void {
  requireNonEmpty(config.name, 'name');
  requireNonEmpty(config.modelType, 'modelType');
  requireNonEmpty(config.targetDefinition, 'targetDefinition');
  requireNonEmpty(config.featureSchemaVersion, 'featureSchemaVersion');
  requireNonEmpty(config.codeVersion, 'codeVersion');

  if (!Number.isInteger(config.seed) || config.seed < 0) {
    throw new Error('seed must be a non-negative integer for reproducibility');
  }
  if (config.hyperparameters === undefined || config.hyperparameters === null) {
    throw new Error('hyperparameters must be recorded, even when empty');
  }
  if (config.libraryVersions.length === 0) {
    throw new Error('libraryVersions must not be empty (reproducibility requires pinned versions)');
  }
  config.libraryVersions.forEach((entry) => requireNonEmpty(entry, 'libraryVersions entry'));
  config.limitations.forEach((entry) => requireNonEmpty(entry, 'limitations entry'));

  if (config.datasetChecksums.length === 0 || config.datasetChecksums.length !== config.datasetRoles.length) {
    throw new Error('Each dataset checksum must have exactly one declared data role');
  }
  config.datasetChecksums.forEach((checksum, i) =>
    requireNonEmpty(checksum, `datasetChecksums[${i}]`)
  );
  const seen = new Set<DatasetRole>();
  for (const role of config.datasetRoles) {
    if (!DATASET_ROLES.includes(role)) throw new Error(`Unknown dataset role "${role}"`);
    if (role === 'operational') {
      throw new Error(
        'Operational datasets cannot be used to train a model — a governed training dataset is required (DATA_STRATEGY §2)'
      );
    }
    if (seen.has(role)) {
      throw new Error(`Duplicate dataset role "${role}" — training, validation and test datasets must be distinct`);
    }
    seen.add(role);
  }
  if (!seen.has('training')) {
    throw new Error('A training dataset is required');
  }
  validateSplitStrategy(config.split);
}

/**
 * Stable signature over the inputs that determine a training outcome. Changing
 * data, split, seed, code, hyperparameters or library versions changes the
 * hash; recording an identical run again reproduces the same hash.
 */
export function computeReproducibilityHash(config: TrainingRunConfig): string {
  validateTrainingRunConfig(config);
  return contentChecksum({
    modelType: config.modelType.trim(),
    targetDefinition: config.targetDefinition.trim(),
    featureSchemaVersion: config.featureSchemaVersion.trim(),
    datasetChecksums: [...config.datasetChecksums],
    datasetRoles: [...config.datasetRoles],
    split: config.split,
    seed: config.seed,
    codeVersion: config.codeVersion.trim(),
    hyperparameters: config.hyperparameters,
    libraryVersions: [...config.libraryVersions],
  });
}

/**
 * Stage 6 acceptance: baseline comparison, calibration and subgroup reporting
 * are mandatory parts of a completed run — a bare accuracy number is not
 * enough to support a promotion decision (EVALUATION §2/§5).
 */
export function validateTrainingResults(results: TrainingResults): void {
  const metrics = assertFiniteMetricRecord(results.metrics, 'metrics');
  const baseline = assertFiniteMetricRecord(results.baseline.metrics, 'baseline.metrics');
  requireNonEmpty(results.baseline.name, 'baseline.name');

  const shared = Object.keys(metrics).filter((key) => key in baseline);
  if (shared.length === 0) {
    throw new Error('Candidate metrics must overlap the baseline metrics for a comparable baseline');
  }

  if (
    results.subgroupMetrics === null ||
    typeof results.subgroupMetrics !== 'object' ||
    Object.keys(results.subgroupMetrics).length === 0
  ) {
    throw new Error('subgroupMetrics must report at least one subgroup (EVALUATION §2)');
  }
  for (const [group, record] of Object.entries(results.subgroupMetrics)) {
    requireNonEmpty(group, 'subgroup name');
    assertFiniteMetricRecord(record, `subgroupMetrics.${group}`);
  }

  if (results.calibrationReport === undefined || results.calibrationReport === null) {
    throw new Error('calibrationReport is required before results are considered complete');
  }

  requireNonEmpty(results.artefact.location, 'artefact.location');
  requireNonEmpty(results.artefact.checksum, 'artefact.checksum');
  if (
    results.artefact.byteSize !== undefined &&
    (!Number.isInteger(results.artefact.byteSize) || results.artefact.byteSize <= 0)
  ) {
    throw new Error('artefact.byteSize must be a positive integer when provided');
  }
  (results.failureCases ?? []).forEach((entry) => requireNonEmpty(entry, 'failureCases entry'));
}

export function buildTrainingRunRecord(
  config: TrainingRunConfig,
  results: TrainingResults,
  completedAt: number
): TrainingRunRecord {
  validateTrainingRunConfig(config);
  validateTrainingResults(results);
  if (!Number.isFinite(completedAt) || completedAt <= 0) {
    throw new Error('completedAt must be a positive timestamp');
  }
  return {
    ...config,
    reproducibilityHash: computeReproducibilityHash(config),
    results,
    completedAt,
  };
}

export interface BaselineMetricDelta {
  metric: string;
  baseline: number;
  candidate: number;
  delta: number;
  direction: 'improved' | 'worse' | 'unchanged';
}

/**
 * Lower-is-better for error metrics; report the raw delta and whether the
 * candidate improved so reviewers do not have to recompute it.
 */
export function compareToBaseline(results: TrainingResults): BaselineMetricDelta[] {
  const out: BaselineMetricDelta[] = [];
  for (const [metric, candidate] of Object.entries(results.metrics)) {
    if (!(metric in results.baseline.metrics)) continue;
    const baseline = results.baseline.metrics[metric];
    const delta = candidate - baseline;
    out.push({
      metric,
      baseline,
      candidate,
      delta,
      direction: delta === 0 ? 'unchanged' : delta < 0 ? 'improved' : 'worse',
    });
  }
  return out;
}
