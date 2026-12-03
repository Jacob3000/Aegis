import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString } from './validation';
import { buildDatasetManifest } from '../../../packages/core/src/learning/manifest';
import type { SplitStrategy } from '../../../packages/core/src/learning/types';

/**
 * Dataset versions are immutable snapshots (invariant §3.12: training data
 * has an explicit label definition and dataset version). There is
 * deliberately no update/replace/delete export on this module.
 */
export const create = mutation({
  args: {
    organisationId: v.id('organisations'),
    name: v.string(),
    sourceRecords: v.array(v.string()),
    schemaVersion: v.string(),
    labelDefinition: v.string(),
    // AEG-REQ-060: every dataset declares which role it plays.
    dataRole: v.union(
      v.literal('training'),
      v.literal('validation'),
      v.literal('test'),
      v.literal('operational')
    ),
    inclusionCriteria: v.optional(v.string()),
    exclusionCriteria: v.optional(v.string()),
    split: v.optional(v.any()),
    qualityReport: v.optional(v.any()),
    // Stage 6 manifest (DATA_STRATEGY §4/§7): when supplied, the server
    // validates it and computes the content checksum itself.
    manifest: v.optional(
      v.object({
        sourceDomain: v.union(
          v.literal('Operational'),
          v.literal('Simulation'),
          v.literal('Research')
        ),
        sourceVersions: v.array(v.string()),
        featureSchema: v.array(v.string()),
        rowCount: v.number(),
        generationMethod: v.string(),
        // The offline Python pipeline pins generatedAt so its manifest
        // checksum matches the server-computed checksum exactly.
        generatedAt: v.optional(v.number()),
        splitStrategy: v.optional(v.any()),
        limitations: v.optional(v.array(v.string())),
      })
    ),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireMembership(ctx, args.organisationId);
    requireNonEmptyString(args.name, 'name', 200);
    requireNonEmptyString(args.schemaVersion, 'schemaVersion', 100);
    requireNonEmptyString(args.labelDefinition, 'labelDefinition', 2000);
    if (args.sourceRecords.length === 0) {
      throw new Error('sourceRecords must not be empty (invariant §3.12: dataset is built from governed records)');
    }
    const now = Date.now();
    const manifest = args.manifest
      ? buildDatasetManifest({
          name: args.name,
          dataRole: args.dataRole,
          schemaVersion: args.schemaVersion,
          labelDefinition: args.labelDefinition,
          sourceRecords: args.sourceRecords,
          sourceDomain: args.manifest.sourceDomain,
          sourceVersions: args.manifest.sourceVersions,
          featureSchema: args.manifest.featureSchema,
          rowCount: args.manifest.rowCount,
          generationMethod: args.manifest.generationMethod,
          generatedAt: args.manifest.generatedAt ?? now,
          split: args.manifest.splitStrategy as SplitStrategy | undefined,
          limitations: args.manifest.limitations,
        })
      : undefined;
    const datasetVersionId = await ctx.db.insert('datasetVersions', {
      organisationId: args.organisationId,
      name: args.name.trim(),
      sourceRecords: args.sourceRecords,
      schemaVersion: args.schemaVersion,
      labelDefinition: args.labelDefinition,
      dataRole: args.dataRole,
      inclusionCriteria: args.inclusionCriteria,
      exclusionCriteria: args.exclusionCriteria,
      split: args.split,
      qualityReport: args.qualityReport,
      manifest,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, args.organisationId, userId, 'datasetVersion.create', datasetVersionId);
    return datasetVersionId;
  },
});

export const listByOrg = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    return await ctx.db
      .query('datasetVersions')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .collect();
  },
});

export const get = query({
  args: { datasetVersionId: v.id('datasetVersions') },
  handler: async (ctx, { datasetVersionId }) => {
    const dataset = await ctx.db.get(datasetVersionId);
    if (!dataset) return null;
    await requireMembership(ctx, dataset.organisationId);
    return dataset;
  },
});
