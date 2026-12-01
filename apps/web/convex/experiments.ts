import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString, requireFiniteNumber } from './validation';

/**
 * Experiments are write-once research configurations (invariant §3.3:
 * historical records are append-only or versioned). There is deliberately
 * no update/replace/delete export on this module.
 */
export const create = mutation({
  args: {
    organisationId: v.id('organisations'),
    name: v.string(),
    objective: v.string(),
    scenarioVersion: v.string(),
    seedSet: v.array(v.number()),
    policyVersions: v.array(v.string()),
    modelVersions: v.array(v.string()),
    configuration: v.any(),
    status: v.optional(
      v.union(
        v.literal('draft'),
        v.literal('ready'),
        v.literal('running'),
        v.literal('completed'),
        v.literal('archived')
      )
    ),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireMembership(ctx, args.organisationId);
    requireNonEmptyString(args.name, 'name', 200);
    requireNonEmptyString(args.objective, 'objective', 2000);
    requireNonEmptyString(args.scenarioVersion, 'scenarioVersion', 100);
    if (args.seedSet.length === 0) {
      throw new Error('seedSet must not be empty (experiments are defined by their seed set)');
    }
    for (const seed of args.seedSet) {
      requireFiniteNumber(seed, 'seed');
      if (!Number.isInteger(seed)) throw new Error('every seed must be an integer');
    }
    if (args.policyVersions.length === 0) {
      throw new Error('policyVersions must not be empty');
    }
    const now = Date.now();
    const experimentId = await ctx.db.insert('experiments', {
      organisationId: args.organisationId,
      name: args.name.trim(),
      objective: args.objective.trim(),
      scenarioVersion: args.scenarioVersion,
      seedSet: args.seedSet,
      policyVersions: args.policyVersions,
      modelVersions: args.modelVersions,
      configuration: args.configuration,
      status: args.status ?? 'draft',
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, args.organisationId, userId, 'experiment.create', experimentId);
    return experimentId;
  },
});

export const listByOrg = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    return await ctx.db
      .query('experiments')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .collect();
  },
});

export const get = query({
  args: { experimentId: v.id('experiments') },
  handler: async (ctx, { experimentId }) => {
    const experiment = await ctx.db.get(experimentId);
    if (!experiment) return null;
    await requireMembership(ctx, experiment.organisationId);
    return experiment;
  },
});
