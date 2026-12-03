import { contentChecksum } from './canonical';
import type {
  DataDomain,
  DatasetManifest,
  DatasetManifestInput,
  DatasetRole,
  SplitStrategy,
} from './types';

const DATA_DOMAINS: readonly DataDomain[] = ['Operational', 'Simulation', 'Research'];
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

/**
 * DATA_STRATEGY §7: splits must group by asset or inspection/failure event, or
 * be temporal. Random row-level splits of correlated reads are leakage.
 */
export function validateSplitStrategy(split: SplitStrategy): SplitStrategy {
  if (split === null || typeof split !== 'object') {
    throw new Error('A leakage-safe split strategy is required (DATA_STRATEGY §7)');
  }
  const description = requireNonEmpty(split.description, 'split.description');
  switch (split.kind) {
    case 'asset':
      return {
        kind: 'asset',
        groupBy: requireNonEmpty(split.groupBy, 'split.groupBy'),
        description,
      };
    case 'grouped':
      return {
        kind: 'grouped',
        groupBy: requireNonEmpty(split.groupBy, 'split.groupBy'),
        description,
      };
    case 'temporal':
      if (
        typeof split.cutoff !== 'number' ||
        !Number.isFinite(split.cutoff) ||
        split.cutoff <= 0
      ) {
        throw new Error('split.cutoff must be a positive timestamp for a temporal split');
      }
      return { kind: 'temporal', cutoff: split.cutoff, description };
    default:
      throw new Error(
        'split.kind must be "asset", "grouped" or "temporal" — random row-level splits leak correlated observations (DATA_STRATEGY §7)'
      );
  }
}

function validateManifestInput(input: DatasetManifestInput): void {
  requireNonEmpty(input.name, 'name');
  requireNonEmpty(input.schemaVersion, 'schemaVersion');
  requireNonEmpty(input.labelDefinition, 'labelDefinition');
  requireNonEmpty(input.generationMethod, 'generationMethod');
  if (!DATASET_ROLES.includes(input.dataRole)) {
    throw new Error(`Unknown dataRole "${input.dataRole}"`);
  }
  if (!DATA_DOMAINS.includes(input.sourceDomain)) {
    throw new Error(`Unknown sourceDomain "${input.sourceDomain}"`);
  }
  if (input.sourceRecords.length === 0) {
    throw new Error('sourceRecords must not be empty (governed dataset required)');
  }
  if (input.sourceVersions.length === 0) {
    throw new Error('sourceVersions must not be empty — dataset lineage must be traceable');
  }
  if (input.featureSchema.length === 0) {
    throw new Error('featureSchema must not be empty');
  }
  if (!Number.isInteger(input.rowCount) || input.rowCount <= 0) {
    throw new Error('rowCount must be a positive integer');
  }
  if (
    typeof input.generatedAt !== 'number' ||
    !Number.isFinite(input.generatedAt) ||
    input.generatedAt <= 0
  ) {
    throw new Error('generatedAt must be a positive timestamp');
  }
  if (input.split) validateSplitStrategy(input.split);
}

/**
 * Build an immutable dataset manifest with a content checksum. The checksum
 * covers every field that defines the snapshot, so a changed label definition,
 * source version, row count or split produces a different manifest.
 */
export function buildDatasetManifest(input: DatasetManifestInput): DatasetManifest {
  validateManifestInput(input);
  const manifest: Omit<DatasetManifest, 'checksum'> = {
    sourceDomain: input.sourceDomain,
    sourceVersions: [...input.sourceVersions],
    featureSchema: [...input.featureSchema],
    rowCount: input.rowCount,
    generationMethod: input.generationMethod.trim(),
    generatedAt: input.generatedAt,
    ...(input.split ? { split: validateSplitStrategy(input.split) } : {}),
    ...(input.limitations && input.limitations.length > 0
      ? { limitations: [...input.limitations] }
      : {}),
  };
  return {
    ...manifest,
    checksum: contentChecksum({
      name: input.name.trim(),
      dataRole: input.dataRole,
      schemaVersion: input.schemaVersion.trim(),
      labelDefinition: input.labelDefinition.trim(),
      sourceRecords: [...input.sourceRecords],
      manifest,
    }),
  };
}

/**
 * Recompute the checksum of a stored manifest (used when a training run needs
 * to prove the exact dataset snapshot it consumed).
 */
export function verifyDatasetManifest(
  input: DatasetManifestInput & { manifest: DatasetManifest }
): boolean {
  return buildDatasetManifest(input).checksum === input.manifest.checksum;
}
