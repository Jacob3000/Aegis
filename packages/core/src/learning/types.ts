/**
 * Stage 6 learning-foundation types (DATA_STRATEGY §2/§4/§7,
 * AI_ML_LEARNING_SPEC §5). These are deterministic, infrastructure-free
 * contracts shared by the Convex data layer and the offline training
 * pipeline.
 */

export type DatasetRole = 'training' | 'validation' | 'test' | 'operational';

export type DataDomain = 'Operational' | 'Simulation' | 'Research';

export type QualityCheckKind =
  | 'schema'
  | 'missingness'
  | 'duplicates'
  | 'unit_range'
  | 'leakage'
  | 'label';

export type QualityCheckStatus = 'pass' | 'warn' | 'fail';

export type LabelReviewStatus = 'pending' | 'confirmed' | 'rejected';

export interface QualityCheck {
  kind: QualityCheckKind;
  status: QualityCheckStatus;
  detail: string;
}

export interface QualityReview {
  checks: QualityCheck[];
  status: QualityCheckStatus;
}

/**
 * Leakage-safe split strategies (DATA_STRATEGY §7). A random row-level split
 * is deliberately not representable: correlated observations from the same
 * asset or inspection event would leak across train and test.
 */
export type SplitStrategy =
  | { kind: 'asset'; groupBy: string; description: string }
  | { kind: 'temporal'; cutoff: number; description: string }
  | { kind: 'grouped'; groupBy: string; description: string };

export interface DatasetManifestInput {
  name: string;
  dataRole: DatasetRole;
  schemaVersion: string;
  labelDefinition: string;
  sourceRecords: string[];
  sourceDomain: DataDomain;
  sourceVersions: string[];
  featureSchema: string[];
  rowCount: number;
  generationMethod: string;
  generatedAt: number;
  split?: SplitStrategy;
  limitations?: string[];
}

export interface DatasetManifest {
  sourceDomain: DataDomain;
  sourceVersions: string[];
  featureSchema: string[];
  rowCount: number;
  generationMethod: string;
  generatedAt: number;
  checksum: string;
  split?: SplitStrategy;
  limitations?: string[];
}

export interface TrainingRunConfig {
  name: string;
  modelType: string;
  targetDefinition: string;
  featureSchemaVersion: string;
  datasetChecksums: string[];
  datasetRoles: DatasetRole[];
  split: SplitStrategy;
  seed: number;
  codeVersion: string;
  hyperparameters: unknown;
  libraryVersions: string[];
  limitations: string[];
}

export interface BaselineComparison {
  name: string;
  metrics: Record<string, number>;
}

export interface TrainingResults {
  metrics: Record<string, number>;
  baseline: BaselineComparison;
  subgroupMetrics: Record<string, Record<string, number>>;
  calibrationReport: unknown;
  artefact: {
    location: string;
    checksum: string;
    byteSize?: number;
  };
  failureCases?: string[];
}

export interface TrainingRunRecord extends TrainingRunConfig {
  reproducibilityHash: string;
  results: TrainingResults;
  completedAt: number;
}

export interface RegressionPoint {
  actual: number;
  predicted: number;
  group?: string;
}

export interface CalibrationPoint {
  predictedProbability: number;
  observed: 0 | 1;
}

export interface CalibrationBin {
  lower: number;
  upper: number;
  count: number;
  meanPredicted: number;
  observedRate: number;
}

export interface CalibrationReport {
  bins: CalibrationBin[];
  brierScore: number;
  expectedCalibrationError: number;
}
