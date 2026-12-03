import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString } from './validation';
import type { MutationCtx } from './_generated/server';
import type { Id } from './_generated/dataModel';

/**
 * Expert feedback on model versions (AEG-REQ-059) with provenance — the
 * authenticated expert and their membership role are captured on every
 * entry, and a rationale is mandatory. AEG-ACC-038: isGroundTruth is
 * pinned to false by schema — feedback is advisory evidence and can never
 * be stored as ground truth; disposition (accepted/rejected) records a
 * reviewer's judgement without promoting the entry to a label.
 */

async function loadModel(ctx: MutationCtx, modelVersionId: Id<'modelVersions'>) {
  const model = await ctx.db.get(modelVersionId);
  if (!model) throw new Error('Model version not found');
  const { userId, role } = await requireMembership(ctx, model.organisationId);
  return { model, userId, role };
}

export const create = mutation({
  args: {
    modelVersionId: v.id('modelVersions'),
    predictionId: v.optional(v.id('predictions')),
    category: v.union(
      v.literal('disagreement'),
      v.literal('context'),
      v.literal('label_correction'),
      v.literal('other')
    ),
    rationale: v.string(),
  },
  handler: async (ctx, args) => {
    const { model, userId, role } = await loadModel(ctx, args.modelVersionId);
    if (args.rationale.trim().length < 10) {
      throw new Error('rationale must be at least 10 characters (AEG-REQ-059)');
    }
    if (args.predictionId) {
      const prediction = await ctx.db.get(args.predictionId);
      if (!prediction) throw new Error('Prediction not found');
      if (prediction.organisationId !== model.organisationId) {
        throw new Error('Prediction belongs to a different organisation');
      }
    }
    const now = Date.now();
    const feedbackId = await ctx.db.insert('modelFeedback', {
      organisationId: model.organisationId,
      modelVersionId: args.modelVersionId,
      predictionId: args.predictionId,
      expertId: userId,
      expertRole: role,
      category: args.category,
      rationale: args.rationale.trim(),
      isGroundTruth: false,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, model.organisationId, userId, 'modelFeedback.create', feedbackId);
    return feedbackId;
  },
});

/**
 * Reviewer disposition for a feedback entry — accepted or rejected. This is
 * a judgement record only: AEG-ACC-038 means acceptance never converts the
 * entry into ground truth (isGroundTruth stays pinned to false).
 */
export const dispose = mutation({
  args: {
    feedbackId: v.id('modelFeedback'),
    status: v.union(v.literal('accepted'), v.literal('rejected')),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const feedback = await ctx.db.get(args.feedbackId);
    if (!feedback) throw new Error('Feedback not found');
    const { userId } = await requireMembership(ctx, feedback.organisationId);
    if (feedback.disposition !== undefined) {
      throw new Error('Feedback already has a disposition — dispositions are one-shot');
    }
    if (args.note !== undefined) requireNonEmptyString(args.note, 'note', 2000);
    await ctx.db.patch(args.feedbackId, {
      disposition: {
        status: args.status,
        by: userId,
        at: Date.now(),
        ...(args.note !== undefined ? { note: args.note } : {}),
      },
    });
    await recordAudit(
      ctx,
      feedback.organisationId,
      userId,
      `modelFeedback.dispose.${args.status}`,
      args.feedbackId
    );
    return args.feedbackId;
  },
});

export const listByModel = query({
  args: { modelVersionId: v.id('modelVersions') },
  handler: async (ctx, { modelVersionId }) => {
    const model = await ctx.db.get(modelVersionId);
    if (!model) throw new Error('Model version not found');
    await requireMembership(ctx, model.organisationId);
    return await ctx.db
      .query('modelFeedback')
      .withIndex('by_model', (q) => q.eq('modelVersionId', modelVersionId))
      .order('desc')
      .collect();
  },
});

export const get = query({
  args: { feedbackId: v.id('modelFeedback') },
  handler: async (ctx, { feedbackId }) => {
    const feedback = await ctx.db.get(feedbackId);
    if (!feedback) return null;
    await requireMembership(ctx, feedback.organisationId);
    return feedback;
  },
});
