import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import type { MutationCtx } from './_generated/server';
import type { Id } from './_generated/dataModel';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireFiniteNumber, requireNonEmptyString } from './validation';
import { contentChecksum } from '../../../packages/core/src/learning/canonical';
import {
  compareToBaseline,
  computeReproducibilityHash,
  validateTrainingResults,
  validateTrainingRunConfig,
} from '../../../packages/core/src/learning/trainingRun';
import type {
  DatasetRole,
  SplitStrategy,
  TrainingResults,
  TrainingRunConfig,
} from '../../../packages/core/src/learning/types';

/**
 * Stage 6 offline training-run metadata (AI_ML_LEARNING_SPEC §5). A run is
 * reproducible from its recorded inputs and records baseline comparison,
 * subgroup metrics, calibration and artefact provenance. Completing a run
 * never promotes a model — promotion stays in the gated model lifecycle.
 */

const artefact = v.object({
  location: v.string(),
  checksum: v.string(),
  byteSize: v.optional(v.number()),
});

const baselineComparison = v.object({
  name: v.string(),
  metrics: v.any(),
});

function requireDatasetRole(
  dataset: { dataRole: DatasetRole; name: string } | null,
  expected: DatasetRole,
  field: string
): asserts dataset is { dataRole: DatasetRole; name: string } {
  if (!dataset) throw new Error(`${field} dataset version not found`);
  if (dataset.dataRole !== expected) {
    throw new Error(
      `${field} dataset "${dataset.name}" has role "${dataset.dataRole}" — expected "${expected}" (AEG-REQ-060)`
    );
  }
}

async function loadRun(ctx: MutationCtx, trainingRunId: Id<'trainingRuns'>) {
  const run = await ctx.db.get(trainingRunId);
  if (!run) throw new Error('Training run not found');
  const { userId } = await requireMembership(ctx, run.organisationId);
  return { run, userId };
}

export const create = mutation({
  args: {
    organisationId: v.id('organisations'),
    name: v.string(),
    modelType: v.string(),
    targetDefinition: v.string(),
    trainingDatasetVersionId: v.id('datasetVersions'),
    validationDatasetVersionId: v.optional(v.id('datasetVersions')),
    testDatasetVersionId: v.optional(v.id('datasetVersions')),
    featureSchemaVersion: v.string(),
    splitStrategy: v.any(),
    seed: v.number(),
    codeVersion: v.string(),
    hyperparameters: v.any(),
    libraryVersions: v.array(v.string()),
    limitations: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireMembership(ctx, args.organisationId);
    requireNonEmptyString(args.name, 'name', 200);
    requireNonEmptyString(args.modelType, 'modelType', 100);
    requireNonEmptyString(args.targetDefinition, 'targetDefinition', 2000);
    requireNonEmptyString(args.featureSchemaVersion, 'featureSchemaVersion', 100);
    requireNonEmptyString(args.codeVersion, 'codeVersion', 200);
    if (!Number.isInteger(args.seed) || args.seed < 0) {
      throw new Error('seed must be a non-negative integer');
    }

    const training = await ctx.db.get(args.trainingDatasetVersionId);
    if (!training) throw new Error('Training dataset version not found');
    if (training.organisationId !== args.organisationId) {
      throw new Error('Training dataset version belongs to a different organisation');
    }
    requireDatasetRole(training, 'training', 'training');

    const validation = args.validationDatasetVersionId
      ? await ctx.db.get(args.validationDatasetVersionId)
      : null;
    if (validation) {
      if (validation.organisationId !== args.organisationId) {
        throw new Error('Validation dataset version belongs to a different organisation');
      }
      requireDatasetRole(validation, 'validation', 'validation');
    }

    const test = args.testDatasetVersionId
      ? await ctx.db.get(args.testDatasetVersionId)
      : null;
    if (test) {
      if (test.organisationId !== args.organisationId) {
        throw new Error('Test dataset version belongs to a different organisation');
      }
      requireDatasetRole(test, 'test', 'test');
    }

    const ids = [
      args.trainingDatasetVersionId,
      args.validationDatasetVersionId,
      args.testDatasetVersionId,
    ].filter((id): id is Id<'datasetVersions'> => id !== undefined);
    if (new Set(ids).size !== ids.length) {
      throw new Error('Training, validation and test datasets must be distinct (DATA_STRATEGY §7)');
    }

    const checksumOf = (dataset: NonNullable<typeof training>) =>
      dataset.manifest?.checksum ??
      contentChecksum({
        datasetVersionId: dataset._id,
        schemaVersion: dataset.schemaVersion,
        labelDefinition: dataset.labelDefinition,
        sourceRecords: dataset.sourceRecords,
      });

    const datasets = [training, validation, test].filter(
      (d): d is NonNullable<typeof training> => d !== null
    );
    const config: TrainingRunConfig = {
      name: args.name.trim(),
      modelType: args.modelType.trim(),
      targetDefinition: args.targetDefinition.trim(),
      featureSchemaVersion: args.featureSchemaVersion.trim(),
      datasetChecksums: datasets.map(checksumOf),
      datasetRoles: datasets.map((d) => d.dataRole as DatasetRole),
      split: args.splitStrategy as SplitStrategy,
      seed: args.seed,
      codeVersion: args.codeVersion.trim(),
      hyperparameters: args.hyperparameters,
      libraryVersions: args.libraryVersions,
      limitations: args.limitations ?? [],
    };
    validateTrainingRunConfig(config);
    const reproducibilityHash = computeReproducibilityHash(config);

    const now = Date.now();
    const trainingRunId = await ctx.db.insert('trainingRuns', {
      organisationId: args.organisationId,
      name: config.name,
      modelType: config.modelType,
      targetDefinition: config.targetDefinition,
      trainingDatasetVersionId: args.trainingDatasetVersionId,
      validationDatasetVersionId: args.validationDatasetVersionId,
      testDatasetVersionId: args.testDatasetVersionId,
      datasetChecksums: config.datasetChecksums,
      featureSchemaVersion: config.featureSchemaVersion,
      splitStrategy: config.split,
      seed: config.seed,
      codeVersion: config.codeVersion,
      hyperparameters: config.hyperparameters,
      libraryVersions: config.libraryVersions,
      limitations: config.limitations,
      status: 'draft',
      reproducibilityHash,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, args.organisationId, userId, 'trainingRun.create', trainingRunId);
    return trainingRunId;
  },
});

export const complete = mutation({
  args: {
    trainingRunId: v.id('trainingRuns'),
    metrics: v.any(),
    baseline: baselineComparison,
    subgroupMetrics: v.any(),
    calibrationReport: v.any(),
    artefact,
    failureCases: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const { run, userId } = await loadRun(ctx, args.trainingRunId);
    if (run.status !== 'draft') {
      throw new Error(`Training run is already "${run.status}" — results are recorded once`);
    }
    const results: TrainingResults = {
      metrics: args.metrics,
      baseline: args.baseline,
      subgroupMetrics: args.subgroupMetrics,
      calibrationReport: args.calibrationReport,
      artefact: args.artefact,
      failureCases: args.failureCases,
    };
    validateTrainingResults(results);
    if (args.artefact.byteSize !== undefined) {
      requireFiniteNumber(args.artefact.byteSize, 'artefact.byteSize');
    }

    const completedAt = Date.now();
    await ctx.db.patch(args.trainingRunId, {
      metrics: results.metrics,
      baselineComparison: results.baseline,
      subgroupMetrics: results.subgroupMetrics,
      calibrationReport: results.calibrationReport,
      artefact: results.artefact,
      failureCases: results.failureCases,
      status: 'completed',
      completedAt,
    });
    await recordAudit(
      ctx,
      run.organisationId,
      userId,
      'trainingRun.complete',
      args.trainingRunId
    );
    return {
      trainingRunId: args.trainingRunId,
      completedAt,
      comparison: compareToBaseline(results),
    };
  },
});

export const fail = mutation({
  args: {
    trainingRunId: v.id('trainingRuns'),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const { run, userId } = await loadRun(ctx, args.trainingRunId);
    if (run.status !== 'draft') {
      throw new Error(`Training run is already "${run.status}"`);
    }
    requireNonEmptyString(args.reason, 'reason', 2000);
    await ctx.db.patch(args.trainingRunId, {
      status: 'failed',
      failureReason: args.reason.trim(),
      completedAt: Date.now(),
    });
    await recordAudit(
      ctx,
      run.organisationId,
      userId,
      'trainingRun.fail',
      args.trainingRunId
    );
    return args.trainingRunId;
  },
});

export const listByOrg = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    return await ctx.db
      .query('trainingRuns')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .collect();
  },
});

export const get = query({
  args: { trainingRunId: v.id('trainingRuns') },
  handler: async (ctx, { trainingRunId }) => {
    const run = await ctx.db.get(trainingRunId);
    if (!run) return null;
    await requireMembership(ctx, run.organisationId);
    return run;
  },
});
