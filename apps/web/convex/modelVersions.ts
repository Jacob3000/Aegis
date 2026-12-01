import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString } from './validation';

/**
 * Model versions are metadata records tied to a governed dataset version
 * (invariant §3.12). Approval/deployment transitions belong to the
 * governance workflow (Stage 5+); this module is create-only for now.
 */
export const create = mutation({
  args: {
    organisationId: v.id('organisations'),
    modelType: v.string(),
    target: v.string(),
    trainingDatasetVersionId: v.id('datasetVersions'),
    featureSchemaVersion: v.string(),
    trainingConfig: v.optional(v.any()),
    metrics: v.optional(v.any()),
    calibrationReport: v.optional(v.any()),
    approvalStatus: v.optional(v.union(v.literal('pending'), v.literal('approved'), v.literal('rejected'))),
    deploymentStatus: v.optional(
      v.union(v.literal('not_deployed'), v.literal('deployed'), v.literal('retired'))
    ),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireMembership(ctx, args.organisationId);
    requireNonEmptyString(args.modelType, 'modelType', 100);
    requireNonEmptyString(args.target, 'target', 200);
    requireNonEmptyString(args.featureSchemaVersion, 'featureSchemaVersion', 100);
    const dataset = await ctx.db.get(args.trainingDatasetVersionId);
    if (!dataset) throw new Error('Training dataset version not found');
    if (dataset.organisationId !== args.organisationId) {
      throw new Error('Training dataset version belongs to a different organisation');
    }
    const now = Date.now();
    const modelVersionId = await ctx.db.insert('modelVersions', {
      organisationId: args.organisationId,
      modelType: args.modelType,
      target: args.target,
      trainingDatasetVersionId: args.trainingDatasetVersionId,
      featureSchemaVersion: args.featureSchemaVersion,
      trainingConfig: args.trainingConfig,
      metrics: args.metrics,
      calibrationReport: args.calibrationReport,
      approvalStatus: args.approvalStatus ?? 'pending',
      deploymentStatus: args.deploymentStatus ?? 'not_deployed',
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, args.organisationId, userId, 'modelVersion.create', modelVersionId);
    return modelVersionId;
  },
});

export const listByOrg = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    return await ctx.db
      .query('modelVersions')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .collect();
  },
});

export const get = query({
  args: { modelVersionId: v.id('modelVersions') },
  handler: async (ctx, { modelVersionId }) => {
    const model = await ctx.db.get(modelVersionId);
    if (!model) return null;
    await requireMembership(ctx, model.organisationId);
    return model;
  },
});
