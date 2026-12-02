import { internalMutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';

/**
 * Internal status transitions for experiments, driven by the run action.
 * Status only moves forward (ready → running → completed) or to archived —
 * there is still no general-purpose update export on the experiments module.
 */
export const setStatus = internalMutation({
  args: {
    experimentId: v.id('experiments'),
    status: v.union(
      v.literal('draft'),
      v.literal('ready'),
      v.literal('running'),
      v.literal('completed'),
      v.literal('archived')
    ),
    auditAction: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const experiment = await ctx.db.get(args.experimentId);
    if (!experiment) throw new Error('Experiment not found');
    const { userId } = await requireMembership(ctx, experiment.organisationId);
    await ctx.db.patch(args.experimentId, { status: args.status });
    if (args.auditAction !== undefined) {
      await recordAudit(
        ctx,
        experiment.organisationId,
        userId,
        args.auditAction,
        args.experimentId
      );
    }
  },
});
