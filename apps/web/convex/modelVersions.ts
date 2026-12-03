import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString, requireFiniteNumber } from './validation';
import type { MutationCtx } from './_generated/server';
import type { Id } from './_generated/dataModel';

/**
 * Model versions are metadata records tied to a governed dataset version
 * (invariant §3.12). Promotion is a gated, audited lifecycle:
 * evaluate (evaluation gates) → approve (explicit human approval) → deploy
 * (explicit rollout; retiring the previous deployment of the same
 * modelType+target happens inside the same audited action, never silently).
 * Rollback re-deploys a prior approved version explicitly (AEG-REQ-062).
 */

const gateInput = v.object({
  name: v.string(),
  comparator: v.union(v.literal('gte'), v.literal('lte')),
  threshold: v.number(),
  actual: v.number(),
});

async function loadModel(ctx: MutationCtx, modelVersionId: Id<'modelVersions'>) {
  const model = await ctx.db.get(modelVersionId);
  if (!model) throw new Error('Model version not found');
  const { userId, role } = await requireMembership(ctx, model.organisationId);
  return { model, userId, role };
}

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
    driftReport: v.optional(v.any()),
    failureCases: v.optional(v.array(v.string())),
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
    // AEG-ACC-036/039: every model starts unevaluated and unapproved —
    // create can never bypass the evaluation → approval → deploy gates.
    if (args.approvalStatus !== undefined && args.approvalStatus !== 'pending') {
      throw new Error('A model version must start with approvalStatus "pending" (AEG-ACC-036)');
    }
    if (args.deploymentStatus !== undefined && args.deploymentStatus !== 'not_deployed') {
      throw new Error('A model version must start with deploymentStatus "not_deployed" (AEG-ACC-039)');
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
      driftReport: args.driftReport,
      failureCases: args.failureCases,
      evaluationStatus: 'not_evaluated',
      approvalStatus: args.approvalStatus ?? 'pending',
      deploymentStatus: args.deploymentStatus ?? 'not_deployed',
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, args.organisationId, userId, 'modelVersion.create', modelVersionId);
    return modelVersionId;
  },
});

/**
 * AEG-REQ-058: record evaluation gates, drift and failure cases. Every gate
 * is evaluated server-side; the model's evaluationStatus is the conjunction
 * of all gates (AEG-ACC-036 input).
 */
export const evaluate = mutation({
  args: {
    modelVersionId: v.id('modelVersions'),
    gates: v.array(gateInput),
    driftReport: v.optional(v.any()),
    failureCases: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const { model, userId } = await loadModel(ctx, args.modelVersionId);
    if (args.gates.length === 0) {
      throw new Error('At least one evaluation gate is required (AEG-ACC-036)');
    }
    const gates = args.gates.map((g) => {
      requireNonEmptyString(g.name, 'gate name', 200);
      requireFiniteNumber(g.threshold, `gate "${g.name}" threshold`);
      requireFiniteNumber(g.actual, `gate "${g.name}" actual`);
      const passed = g.comparator === 'gte' ? g.actual >= g.threshold : g.actual <= g.threshold;
      return { ...g, passed };
    });
    const allPassed = gates.every((g) => g.passed);
    await ctx.db.patch(args.modelVersionId, {
      evaluationStatus: allPassed ? 'passed' : 'failed',
      evaluationGates: gates,
      evaluatedAt: Date.now(),
      ...(args.driftReport !== undefined ? { driftReport: args.driftReport } : {}),
      ...(args.failureCases !== undefined ? { failureCases: args.failureCases } : {}),
    });
    await recordAudit(
      ctx,
      model.organisationId,
      userId,
      allPassed ? 'modelVersion.evaluate.passed' : 'modelVersion.evaluate.failed',
      args.modelVersionId
    );
    return { evaluationStatus: allPassed ? ('passed' as const) : ('failed' as const), gates };
  },
});

/**
 * AEG-REQ-061: approval is an explicit human decision. Approval refuses to
 * proceed unless evaluation gates have passed (AEG-ACC-036); rejection is
 * always allowed. One decision per model — pending → approved|rejected.
 */
export const approve = mutation({
  args: {
    modelVersionId: v.id('modelVersions'),
    decision: v.union(v.literal('approved'), v.literal('rejected')),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { model, userId } = await loadModel(ctx, args.modelVersionId);
    if (model.approvalStatus !== 'pending') {
      throw new Error('Approval decision already recorded — decisions are one-shot (AEG-REQ-061)');
    }
    if (args.decision === 'approved' && model.evaluationStatus !== 'passed') {
      throw new Error(
        `Cannot approve: evaluation status is "${model.evaluationStatus}" — evaluation gates must pass first (AEG-ACC-036)`
      );
    }
    if (args.note !== undefined) requireNonEmptyString(args.note, 'note', 2000);
    await ctx.db.patch(args.modelVersionId, {
      approvalStatus: args.decision,
      approvalDecidedAt: Date.now(),
      approvalDecidedBy: userId,
    });
    await recordAudit(
      ctx,
      model.organisationId,
      userId,
      `modelVersion.approval.${args.decision}`,
      args.modelVersionId
    );
    return args.modelVersionId;
  },
});

/**
 * AEG-REQ-061/ACC-039: deployment is an explicit, audited action — no
 * silent online update can occur because status only moves through this
 * mutation. Requires approval AND passing evaluation (AEG-ACC-036).
 * Deploying supersedes the currently deployed version of the same
 * modelType+target, which is retired inside the same audited action.
 */
export const deploy = mutation({
  args: { modelVersionId: v.id('modelVersions') },
  handler: async (ctx, args) => {
    const { model, userId } = await loadModel(ctx, args.modelVersionId);
    if (model.deploymentStatus === 'deployed') {
      throw new Error('Model version is already deployed');
    }
    if (model.approvalStatus !== 'approved') {
      throw new Error(
        `Cannot deploy: approval status is "${model.approvalStatus}" — explicit approval required (AEG-REQ-061)`
      );
    }
    if (model.evaluationStatus !== 'passed') {
      throw new Error(
        `Cannot deploy: evaluation status is "${model.evaluationStatus}" — evaluation gates must pass (AEG-ACC-036)`
      );
    }
    const now = Date.now();
    // Supersede the incumbent deployment of the same model family.
    const incumbent = await ctx.db
      .query('modelVersions')
      .withIndex('by_org', (q) => q.eq('organisationId', model.organisationId))
      .collect();
    for (const other of incumbent) {
      if (
        other._id !== model._id &&
        other.deploymentStatus === 'deployed' &&
        other.modelType === model.modelType &&
        other.target === model.target
      ) {
        await ctx.db.patch(other._id, {
          deploymentStatus: 'retired',
          retiredAt: now,
          retiredBy: userId,
        });
        await recordAudit(
          ctx,
          model.organisationId,
          userId,
          'modelVersion.deploy.superseded',
          other._id
        );
      }
    }
    await ctx.db.patch(args.modelVersionId, {
      deploymentStatus: 'deployed',
      deployedAt: now,
      deployedBy: userId,
      retiredAt: undefined,
      retiredBy: undefined,
    });
    await recordAudit(ctx, model.organisationId, userId, 'modelVersion.deploy', args.modelVersionId);
    return args.modelVersionId;
  },
});

/**
 * AEG-REQ-062: explicit rollback — retire the incumbent and re-deploy an
 * earlier approved version of the same modelType+target. Both sides of the
 * swap are audited; the lineage is recorded on the re-deployed version.
 */
export const rollback = mutation({
  args: {
    modelVersionId: v.id('modelVersions'),
    toVersionId: v.id('modelVersions'),
  },
  handler: async (ctx, args) => {
    const { model, userId } = await loadModel(ctx, args.modelVersionId);
    if (model.deploymentStatus !== 'deployed') {
      throw new Error('Rollback source must be the currently deployed version');
    }
    if (args.toVersionId === args.modelVersionId) {
      throw new Error('Rollback target must differ from the deployed version');
    }
    const target = await ctx.db.get(args.toVersionId);
    if (!target) throw new Error('Rollback target model version not found');
    if (target.organisationId !== model.organisationId) {
      throw new Error('Rollback target belongs to a different organisation');
    }
    if (target.modelType !== model.modelType || target.target !== model.target) {
      throw new Error('Rollback target must be the same modelType and target');
    }
    if (target.approvalStatus !== 'approved') {
      throw new Error(
        `Rollback target approval status is "${target.approvalStatus}" — only approved versions can be deployed (AEG-REQ-061)`
      );
    }
    if (target.evaluationStatus !== 'passed') {
      throw new Error(
        `Rollback target evaluation status is "${target.evaluationStatus}" — evaluation gates must pass (AEG-ACC-036)`
      );
    }
    const now = Date.now();
    await ctx.db.patch(args.modelVersionId, {
      deploymentStatus: 'retired',
      retiredAt: now,
      retiredBy: userId,
    });
    await ctx.db.patch(args.toVersionId, {
      deploymentStatus: 'deployed',
      deployedAt: now,
      deployedBy: userId,
      retiredAt: undefined,
      retiredBy: undefined,
      rollbackOfModelVersionId: args.modelVersionId,
    });
    await recordAudit(ctx, model.organisationId, userId, 'modelVersion.rollback.retired', args.modelVersionId);
    await recordAudit(ctx, model.organisationId, userId, 'modelVersion.rollback.deployed', args.toVersionId);
    return args.toVersionId;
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

/**
 * Learning Centre (AEG-REQ-057/060): models with their training dataset,
 * feedback counts and lifecycle stats, plus datasets grouped by role.
 */
export const centre = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    const models = await ctx.db
      .query('modelVersions')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .collect();
    const datasets = await ctx.db
      .query('datasetVersions')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .collect();
    const feedback = await ctx.db
      .query('modelFeedback')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();
    const qualityReviews = await ctx.db
      .query('datasetQualityReviews')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();
    const labelReviews = await ctx.db
      .query('labelReviews')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();
    const trainingRuns = await ctx.db
      .query('trainingRuns')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();

    const datasetById = new Map(datasets.map((d) => [d._id, d]));
    const feedbackByModel = new Map<string, number>();
    for (const f of feedback) {
      feedbackByModel.set(f.modelVersionId, (feedbackByModel.get(f.modelVersionId) ?? 0) + 1);
    }

    const latestQuality = new Map<string, { status: 'pass' | 'warn' | 'fail'; at: number }>();
    for (const review of qualityReviews) {
      const current = latestQuality.get(review.datasetVersionId);
      if (!current || review.reviewedAt >= current.at) {
        latestQuality.set(review.datasetVersionId, {
          status: review.status,
          at: review.reviewedAt,
        });
      }
    }
    const pendingLabels = new Map<string, number>();
    for (const review of labelReviews) {
      if (review.status === 'pending') {
        pendingLabels.set(
          review.datasetVersionId,
          (pendingLabels.get(review.datasetVersionId) ?? 0) + 1
        );
      }
    }
    const runsByDataset = new Map<string, { total: number; completed: number }>();
    for (const run of trainingRuns) {
      const entry = runsByDataset.get(run.trainingDatasetVersionId) ?? {
        total: 0,
        completed: 0,
      };
      entry.total += 1;
      if (run.status === 'completed') entry.completed += 1;
      runsByDataset.set(run.trainingDatasetVersionId, entry);
    }

    const rows = models.map((m) => ({
      ...m,
      trainingDatasetName: datasetById.get(m.trainingDatasetVersionId)?.name ?? 'unknown dataset',
      trainingDatasetRole: datasetById.get(m.trainingDatasetVersionId)?.dataRole ?? null,
      feedbackCount: feedbackByModel.get(m._id) ?? 0,
    }));

    const datasetRows = datasets.map((d) => ({
      ...d,
      latestQualityStatus: latestQuality.get(d._id)?.status ?? null,
      pendingLabelReviews: pendingLabels.get(d._id) ?? 0,
      trainingRuns: runsByDataset.get(d._id)?.total ?? 0,
      completedTrainingRuns: runsByDataset.get(d._id)?.completed ?? 0,
    }));

    const stats = {
      models: models.length,
      pendingApproval: models.filter((m) => m.approvalStatus === 'pending').length,
      approved: models.filter((m) => m.approvalStatus === 'approved').length,
      deployed: models.filter((m) => m.deploymentStatus === 'deployed').length,
      evaluationPassed: models.filter((m) => m.evaluationStatus === 'passed').length,
      datasets: datasets.length,
      datasetsByRole: {
        training: datasets.filter((d) => d.dataRole === 'training').length,
        validation: datasets.filter((d) => d.dataRole === 'validation').length,
        test: datasets.filter((d) => d.dataRole === 'test').length,
        operational: datasets.filter((d) => d.dataRole === 'operational').length,
      },
      feedback: feedback.length,
      feedbackOpen: feedback.filter((f) => f.disposition === undefined).length,
      trainingRuns: trainingRuns.length,
      trainingRunsCompleted: trainingRuns.filter((r) => r.status === 'completed').length,
      trainingRunsDraft: trainingRuns.filter((r) => r.status === 'draft').length,
      datasetsQualityPassed: datasetRows.filter((d) => d.latestQualityStatus === 'pass').length,
      datasetsQualityFailed: datasetRows.filter((d) => d.latestQualityStatus === 'fail').length,
      labelReviewsPending: labelReviews.filter((r) => r.status === 'pending').length,
    };

    return { models: rows, datasets: datasetRows, stats };
  },
});
