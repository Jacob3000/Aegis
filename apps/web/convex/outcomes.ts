import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import type { Id } from './_generated/dataModel';
import { requireAssetAccess, requireDecisionAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import {
  requireNonEmptyString,
  requirePositiveTimestamp,
  requireNonNegative,
} from './validation';

export const create = mutation({
  args: {
    assetId: v.id('assets'),
    decisionId: v.id('decisions'),
    interventionId: v.optional(v.id('interventions')),
    observationWindowStart: v.number(),
    observationWindowEnd: v.number(),
    observedCondition: v.string(),
    failureEvents: v.optional(v.array(v.string())),
    maintenanceEvents: v.optional(v.array(v.string())),
    cost: v.optional(v.number()),
    downtimeDays: v.optional(v.number()),
    evaluationMethod: v.string(),
    outcomeQuality: v.union(v.literal('high'), v.literal('medium'), v.literal('low')),
    consequenceMode: v.optional(v.union(v.literal('simulated'), v.literal('actual'))),
    // AEG-REQ-048 / AEG-ACC-030: counterfactual comparison. isEstimate is
    // pinned to true by the schema — a counterfactual can never be stored
    // as an observed fact.
    counterfactual: v.optional(
      v.object({
        label: v.string(),
        estimatedOutcome: v.string(),
        method: v.string(),
        isEstimate: v.literal(true),
      })
    ),
    // AEG-REQ-050: evaluation limitations travel with the method.
    limitations: v.optional(v.array(v.string())),
    // AEG-REQ-049: prediction accuracy assessed separately from outcome
    // quality and decision quality.
    predictionComparison: v.optional(
      v.object({
        predictionSummary: v.string(),
        observedSummary: v.string(),
        accuracy: v.union(
          v.literal('better-than-predicted'),
          v.literal('as-predicted'),
          v.literal('worse-than-predicted'),
          v.literal('not-assessable')
        ),
        notes: v.optional(v.string()),
      })
    ),
    recordedAt: v.number(),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    const { decision } = await requireDecisionAccess(ctx, args.decisionId);
    if (decision.assetId !== args.assetId) {
      throw new Error('Decision belongs to a different asset');
    }
    requireNonEmptyString(args.observedCondition, 'observedCondition', 200);
    requireNonEmptyString(args.evaluationMethod, 'evaluationMethod', 200);
    requirePositiveTimestamp(args.observationWindowStart, 'observationWindowStart');
    requirePositiveTimestamp(args.observationWindowEnd, 'observationWindowEnd');
    if (args.observationWindowEnd < args.observationWindowStart) {
      throw new Error('observationWindowEnd must not be earlier than observationWindowStart');
    }
    requirePositiveTimestamp(args.recordedAt, 'recordedAt');
    if (args.cost !== undefined) requireNonNegative(args.cost, 'cost');
    if (args.downtimeDays !== undefined) requireNonNegative(args.downtimeDays, 'downtimeDays');
    if (args.counterfactual) {
      requireNonEmptyString(args.counterfactual.label, 'counterfactual.label', 200);
      requireNonEmptyString(args.counterfactual.estimatedOutcome, 'counterfactual.estimatedOutcome', 500);
      requireNonEmptyString(args.counterfactual.method, 'counterfactual.method', 200);
    }
    if (args.limitations !== undefined) {
      if (args.limitations.length > 20) {
        throw new Error('limitations must contain at most 20 entries');
      }
      args.limitations.forEach((entry, index) =>
        requireNonEmptyString(entry, `limitations[${index}]`, 500)
      );
    }
    if (args.predictionComparison) {
      requireNonEmptyString(
        args.predictionComparison.predictionSummary,
        'predictionComparison.predictionSummary',
        500
      );
      requireNonEmptyString(
        args.predictionComparison.observedSummary,
        'predictionComparison.observedSummary',
        500
      );
      if (args.predictionComparison.notes !== undefined) {
        requireNonEmptyString(args.predictionComparison.notes, 'predictionComparison.notes', 500);
      }
    }
    if (args.interventionId) {
      const intervention = await ctx.db.get(args.interventionId);
      if (!intervention) throw new Error('Intervention not found');
      if (intervention.decisionId !== args.decisionId) {
        throw new Error('Intervention does not belong to the referenced decision');
      }
      if (intervention.organisationId !== asset.organisationId) {
        throw new Error('Intervention belongs to a different organisation');
      }
    }
    const now = Date.now();
    const outcomeId = await ctx.db.insert('outcomes', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      decisionId: args.decisionId,
      interventionId: args.interventionId,
      observationWindowStart: args.observationWindowStart,
      observationWindowEnd: args.observationWindowEnd,
      observedCondition: args.observedCondition,
      failureEvents: args.failureEvents,
      maintenanceEvents: args.maintenanceEvents,
      cost: args.cost,
      downtimeDays: args.downtimeDays,
      evaluationMethod: args.evaluationMethod,
      outcomeQuality: args.outcomeQuality,
      consequenceMode: args.consequenceMode,
      counterfactual: args.counterfactual,
      limitations: args.limitations,
      predictionComparison: args.predictionComparison,
      recordedAt: args.recordedAt,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'outcome.create', outcomeId);
    return outcomeId;
  },
});

export const listByAsset = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    return await ctx.db
      .query('outcomes')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .collect();
  },
});

export const listByDecision = query({
  args: { decisionId: v.id('decisions') },
  handler: async (ctx, { decisionId }) => {
    await requireDecisionAccess(ctx, decisionId);
    return await ctx.db
      .query('outcomes')
      .withIndex('by_decision', (q) => q.eq('decisionId', decisionId))
      .order('asc')
      .collect();
  },
});

export const get = query({
  args: { outcomeId: v.id('outcomes') },
  handler: async (ctx, { outcomeId }) => {
    const outcome = await ctx.db.get(outcomeId);
    if (!outcome) return null;
    await requireMembership(ctx, outcome.organisationId);
    return outcome;
  },
});

export const listByIntervention = query({
  args: { interventionId: v.id('interventions') },
  handler: async (ctx, { interventionId }) => {
    const intervention = await ctx.db.get(interventionId);
    if (!intervention) return [];
    await requireMembership(ctx, intervention.organisationId);
    return await ctx.db
      .query('outcomes')
      .withIndex('by_intervention', (q) => q.eq('interventionId', interventionId))
      .order('asc')
      .collect();
  },
});

/**
 * Outcome Centre: organisation-wide outcome history with joins, plus the
 * explicitly unresolved list — executed interventions with no outcome yet
 * (AEG-ACC-031: delayed or missing outcomes stay visible as pending, never
 * synthesised). Prediction accuracy, decision context and outcome quality
 * stay separate in each row (AEG-REQ-049).
 */
export const centre = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    await requireMembership(ctx, organisationId);
    const outcomes = await ctx.db
      .query('outcomes')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .collect();
    const interventions = await ctx.db
      .query('interventions')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .take(100);

    const assetCache = new Map<string, { name: string } | null>();
    const decisionCache = new Map<string, { disposition: string } | null>();
    const getAssetName = async (assetId: Id<'assets'>) => {
      if (!assetCache.has(assetId)) assetCache.set(assetId, await ctx.db.get(assetId));
      return assetCache.get(assetId)?.name ?? 'Unknown asset';
    };
    const getDisposition = async (decisionId: Id<'decisions'>) => {
      if (!decisionCache.has(decisionId)) {
        decisionCache.set(decisionId, await ctx.db.get(decisionId));
      }
      return decisionCache.get(decisionId)?.disposition ?? null;
    };

    const rows = await Promise.all(
      outcomes.map(async (o) => ({
        ...o,
        assetName: await getAssetName(o.assetId),
        decisionDisposition: await getDisposition(o.decisionId),
        interventionType: o.interventionId
          ? ((await ctx.db.get(o.interventionId))?.type ?? null)
          : null,
      }))
    );

    // AEG-ACC-031: completed or failed interventions without any linked
    // outcome remain explicitly unresolved.
    const coveredInterventionIds = new Set(
      outcomes.flatMap((o) => (o.interventionId ? [o.interventionId] : []))
    );
    const pending = await Promise.all(
      interventions
        .filter(
          (i) =>
            (i.status === 'completed' || i.status === 'failed') &&
            !coveredInterventionIds.has(i._id)
        )
        .map(async (i) => ({
          _id: i._id,
          type: i.type,
          status: i.status,
          assetId: i.assetId,
          assetName: await getAssetName(i.assetId),
          decisionId: i.decisionId,
          decisionDisposition: await getDisposition(i.decisionId),
          completedAt: i.completedAt ?? null,
        }))
    );

    const qualityCounts = { high: 0, medium: 0, low: 0 };
    for (const o of outcomes) qualityCounts[o.outcomeQuality] += 1;

    return {
      stats: {
        evaluated: outcomes.length,
        pending: pending.length,
        withCounterfactual: outcomes.filter((o) => o.counterfactual !== undefined).length,
        qualityCounts,
      },
      outcomes: rows,
      pending,
    };
  },
});
