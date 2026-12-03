import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import type { MutationCtx } from './_generated/server';
import type { Id } from './_generated/dataModel';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireConfidence01, requireNonEmptyString } from './validation';

/**
 * Stage 6 data-quality and label review (DATA_STRATEGY §4/§6). Reviews are
 * append-only evidence: a quality review records what was checked and by whom;
 * a label review proposes a change and a separate explicit decision confirms
 * or rejects it. Nothing here mutates dataset records or auto-accepts labels.
 */

const checkStatus = v.union(v.literal('pass'), v.literal('warn'), v.literal('fail'));

const qualityCheck = v.object({
  kind: v.union(
    v.literal('schema'),
    v.literal('missingness'),
    v.literal('duplicates'),
    v.literal('unit_range'),
    v.literal('leakage'),
    v.literal('label')
  ),
  status: checkStatus,
  detail: v.string(),
});

async function loadDataset(
  ctx: MutationCtx,
  datasetVersionId: Id<'datasetVersions'>
) {
  const dataset = await ctx.db.get(datasetVersionId);
  if (!dataset) throw new Error('Dataset version not found');
  const { userId } = await requireMembership(ctx, dataset.organisationId);
  return { dataset, userId };
}

export const createQualityReview = mutation({
  args: {
    datasetVersionId: v.id('datasetVersions'),
    checks: v.array(qualityCheck),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { dataset, userId } = await loadDataset(ctx, args.datasetVersionId);
    if (args.checks.length === 0) {
      throw new Error('A quality review must record at least one check');
    }
    for (const check of args.checks) {
      requireNonEmptyString(check.detail, `check "${check.kind}" detail`, 2000);
    }
    if (args.notes !== undefined) requireNonEmptyString(args.notes, 'notes', 2000);

    const status = args.checks.some((c) => c.status === 'fail')
      ? ('fail' as const)
      : args.checks.some((c) => c.status === 'warn')
        ? ('warn' as const)
        : ('pass' as const);
    const now = Date.now();
    const reviewId = await ctx.db.insert('datasetQualityReviews', {
      organisationId: dataset.organisationId,
      datasetVersionId: args.datasetVersionId,
      checks: args.checks,
      status,
      notes: args.notes,
      reviewerId: userId,
      reviewedAt: now,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(
      ctx,
      dataset.organisationId,
      userId,
      `datasetQualityReview.create.${status}`,
      reviewId
    );
    return reviewId;
  },
});

export const listQualityReviews = query({
  args: { datasetVersionId: v.id('datasetVersions') },
  handler: async (ctx, { datasetVersionId }) => {
    const dataset = await ctx.db.get(datasetVersionId);
    if (!dataset) return [];
    await requireMembership(ctx, dataset.organisationId);
    return await ctx.db
      .query('datasetQualityReviews')
      .withIndex('by_dataset', (q) => q.eq('datasetVersionId', datasetVersionId))
      .order('desc')
      .collect();
  },
});

export const createLabelReview = mutation({
  args: {
    datasetVersionId: v.id('datasetVersions'),
    recordRef: v.string(),
    previousLabel: v.optional(v.string()),
    proposedLabel: v.string(),
    confidence: v.number(),
    rationale: v.string(),
  },
  handler: async (ctx, args) => {
    const { dataset, userId } = await loadDataset(ctx, args.datasetVersionId);
    requireNonEmptyString(args.recordRef, 'recordRef', 200);
    requireNonEmptyString(args.proposedLabel, 'proposedLabel', 200);
    if (args.previousLabel !== undefined) {
      requireNonEmptyString(args.previousLabel, 'previousLabel', 200);
    }
    requireNonEmptyString(args.rationale, 'rationale', 2000);
    if (args.rationale.trim().length < 10) {
      throw new Error('rationale must be at least 10 characters');
    }
    requireConfidence01(args.confidence, 'confidence');

    const now = Date.now();
    const reviewId = await ctx.db.insert('labelReviews', {
      organisationId: dataset.organisationId,
      datasetVersionId: args.datasetVersionId,
      recordRef: args.recordRef.trim(),
      previousLabel: args.previousLabel,
      proposedLabel: args.proposedLabel.trim(),
      status: 'pending',
      confidence: args.confidence,
      rationale: args.rationale.trim(),
      reviewerId: userId,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, dataset.organisationId, userId, 'labelReview.create', reviewId);
    return reviewId;
  },
});

/**
 * One-shot explicit decision. Confirming a label review still does not write
 * the label into the dataset snapshot — datasets are immutable; a confirmed
 * label feeds the next dataset version.
 */
export const decideLabelReview = mutation({
  args: {
    labelReviewId: v.id('labelReviews'),
    decision: v.union(v.literal('confirmed'), v.literal('rejected')),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const review = await ctx.db.get(args.labelReviewId);
    if (!review) throw new Error('Label review not found');
    const { userId } = await requireMembership(ctx, review.organisationId);
    if (review.status !== 'pending') {
      throw new Error('Label review decision already recorded — decisions are one-shot');
    }
    if (args.note !== undefined) requireNonEmptyString(args.note, 'note', 2000);
    await ctx.db.patch(args.labelReviewId, {
      status: args.decision,
      decisionNote: args.note,
      decidedAt: Date.now(),
      decidedBy: userId,
    });
    await recordAudit(
      ctx,
      review.organisationId,
      userId,
      `labelReview.${args.decision}`,
      args.labelReviewId
    );
    return args.labelReviewId;
  },
});

export const listLabelReviews = query({
  args: { datasetVersionId: v.id('datasetVersions') },
  handler: async (ctx, { datasetVersionId }) => {
    const dataset = await ctx.db.get(datasetVersionId);
    if (!dataset) return [];
    await requireMembership(ctx, dataset.organisationId);
    return await ctx.db
      .query('labelReviews')
      .withIndex('by_dataset', (q) => q.eq('datasetVersionId', datasetVersionId))
      .order('desc')
      .collect();
  },
});
