import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonEmptyString, requirePositiveTimestamp, requireFiniteNumber } from './validation';

/**
 * Experiment runs are immutable execution records (invariant §3.3). There is
 * deliberately no update/replace/delete export on this module: results,
 * metrics and integrityStatus are written once with the run.
 */
export const create = mutation({
  args: {
    experimentId: v.id('experiments'),
    seed: v.number(),
    scenario: v.any(),
    policyVersion: v.string(),
    modelVersion: v.optional(v.string()),
    configurationHash: v.string(),
    metrics: v.optional(v.any()),
    results: v.optional(v.any()),
    integrityStatus: v.union(v.literal('pending'), v.literal('verified'), v.literal('failed')),
    completedAt: v.number(),
  },
  handler: async (ctx, args) => {
    const experiment = await ctx.db.get(args.experimentId);
    if (!experiment) throw new Error('Experiment not found');
    const { userId } = await requireMembership(ctx, experiment.organisationId);
    // AEG-ACC-034: archived experiments accept no further runs.
    if (experiment.status === 'archived') {
      throw new Error('Archived experiments are immutable — no further runs (AEG-ACC-034)');
    }
    requireFiniteNumber(args.seed, 'seed');
    if (!Number.isInteger(args.seed)) throw new Error('seed must be an integer');
    if (!experiment.seedSet.includes(args.seed)) {
      throw new Error('seed must belong to the experiment seedSet');
    }
    requireNonEmptyString(args.policyVersion, 'policyVersion', 100);
    // AEG-REQ-054/ACC-033: runs must come from the experiment's configured
    // policy set so comparisons stay under equivalent conditions.
    if (!experiment.policyVersions.includes(args.policyVersion)) {
      throw new Error(
        'policyVersion must be one of the experiment policyVersions (AEG-REQ-054)'
      );
    }
    const existing = await ctx.db
      .query('experimentRuns')
      .withIndex('by_experiment', (q) => q.eq('experimentId', args.experimentId))
      .collect();
    if (existing.some((r) => r.seed === args.seed && r.policyVersion === args.policyVersion)) {
      throw new Error(
        'a run for this seed and policy already exists — runs are immutable, create a new experiment to re-run (AEG-REQ-053)'
      );
    }
    requireNonEmptyString(args.configurationHash, 'configurationHash', 200);
    requirePositiveTimestamp(args.completedAt, 'completedAt');
    const now = Date.now();
    const runId = await ctx.db.insert('experimentRuns', {
      organisationId: experiment.organisationId,
      experimentId: args.experimentId,
      seed: args.seed,
      scenario: args.scenario,
      policyVersion: args.policyVersion,
      modelVersion: args.modelVersion,
      configurationHash: args.configurationHash,
      metrics: args.metrics,
      results: args.results,
      integrityStatus: args.integrityStatus,
      completedAt: args.completedAt,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, experiment.organisationId, userId, 'experimentRun.create', runId);
    return runId;
  },
});

export const listByExperiment = query({
  args: { experimentId: v.id('experiments') },
  handler: async (ctx, { experimentId }) => {
    const experiment = await ctx.db.get(experimentId);
    if (!experiment) throw new Error('Experiment not found');
    await requireMembership(ctx, experiment.organisationId);
    return await ctx.db
      .query('experimentRuns')
      .withIndex('by_experiment', (q) => q.eq('experimentId', experimentId))
      .order('asc')
      .collect();
  },
});

export const get = query({
  args: { runId: v.id('experimentRuns') },
  handler: async (ctx, { runId }) => {
    const run = await ctx.db.get(runId);
    if (!run) return null;
    await requireMembership(ctx, run.organisationId);
    return run;
  },
});
