import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireDecisionAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireNonNegative, requirePositiveTimestamp } from './validation';

type InterventionType = 'Monitor' | 'Inspect' | 'InformationGathering' | 'Maintenance';
type InterventionStatus =
  | 'requested'
  | 'scheduled'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'failed';

/**
 * AEG-REQ-044 / AEG-ACC-025..027: informational interventions (monitoring,
 * inspection, information gathering) never carry physical effects — they
 * cannot silently change physical condition or repair an asset. Only a
 * completed maintenance intervention records physical effects.
 */
function assertEffectsAllowed(
  type: InterventionType,
  status: InterventionStatus,
  physicalEffects: string | undefined
): void {
  if (physicalEffects === undefined || physicalEffects.trim() === '') return;
  if (type !== 'Maintenance') {
    throw new Error(
      'Physical effects are only recorded for maintenance interventions — monitoring and inspection never change physical condition (AEG-ACC-025/026)'
    );
  }
  if (status !== 'completed') {
    throw new Error(
      'Physical effects are only recorded when the maintenance intervention is completed (AEG-ACC-027)'
    );
  }
}

function assertDowntimeKind(
  downtimeDays: number | undefined,
  downtimeKind: 'simulated' | 'actual' | undefined
): void {
  if (downtimeKind !== undefined && downtimeDays === undefined) {
    throw new Error('downtimeKind requires downtimeDays to be recorded (AEG-REQ-045)');
  }
}

const ALLOWED_TRANSITIONS: Record<InterventionStatus, InterventionStatus[]> = {
  requested: ['scheduled', 'in_progress', 'cancelled', 'failed'],
  scheduled: ['in_progress', 'cancelled', 'failed'],
  in_progress: ['completed', 'cancelled', 'failed'],
  completed: [],
  cancelled: [],
  failed: [],
};

export const create = mutation({
  args: {
    assetId: v.id('assets'),
    decisionId: v.id('decisions'),
    type: v.union(v.literal('Monitor'), v.literal('Inspect'), v.literal('InformationGathering'), v.literal('Maintenance')),
    status: v.union(
      v.literal('requested'),
      v.literal('scheduled'),
      v.literal('in_progress'),
      v.literal('completed'),
      v.literal('cancelled'),
      v.literal('failed')
    ),
    scheduledAt: v.optional(v.number()),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    physicalEffects: v.optional(v.string()),
    informationEffects: v.optional(v.string()),
    cost: v.optional(v.number()),
    downtimeDays: v.optional(v.number()),
    downtimeKind: v.optional(v.union(v.literal('simulated'), v.literal('actual'))),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    const { decision } = await requireDecisionAccess(ctx, args.decisionId);
    if (decision.assetId !== args.assetId) {
      throw new Error('Decision belongs to a different asset');
    }
    if (args.scheduledAt !== undefined) requirePositiveTimestamp(args.scheduledAt, 'scheduledAt');
    if (args.startedAt !== undefined) requirePositiveTimestamp(args.startedAt, 'startedAt');
    if (args.completedAt !== undefined) requirePositiveTimestamp(args.completedAt, 'completedAt');
    if (args.scheduledAt !== undefined && args.startedAt !== undefined && args.startedAt < args.scheduledAt) {
      throw new Error('startedAt must not be earlier than scheduledAt');
    }
    if (args.startedAt !== undefined && args.completedAt !== undefined && args.completedAt < args.startedAt) {
      throw new Error('completedAt must not be earlier than startedAt');
    }
    if (args.cost !== undefined) requireNonNegative(args.cost, 'cost');
    if (args.downtimeDays !== undefined) requireNonNegative(args.downtimeDays, 'downtimeDays');
    assertDowntimeKind(args.downtimeDays, args.downtimeKind);
    assertEffectsAllowed(args.type, args.status, args.physicalEffects);
    if (args.type === 'Maintenance' && args.status === 'completed' && !args.physicalEffects?.trim()) {
      throw new Error(
        'A completed maintenance intervention must record its physical effects (AEG-ACC-027)'
      );
    }
    const now = Date.now();
    const interventionId = await ctx.db.insert('interventions', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      decisionId: args.decisionId,
      type: args.type,
      status: args.status,
      scheduledAt: args.scheduledAt,
      startedAt: args.startedAt,
      completedAt: args.completedAt,
      physicalEffects: args.physicalEffects,
      informationEffects: args.informationEffects,
      cost: args.cost,
      downtimeDays: args.downtimeDays,
      downtimeKind: args.downtimeKind,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'intervention.create', interventionId);
    return interventionId;
  },
});

/**
 * AEG-REQ-041: status moves through an audited state machine —
 * requested/scheduled → in_progress → completed | cancelled | failed.
 */
export const transition = mutation({
  args: {
    interventionId: v.id('interventions'),
    status: v.union(
      v.literal('scheduled'),
      v.literal('in_progress'),
      v.literal('completed'),
      v.literal('cancelled'),
      v.literal('failed')
    ),
    at: v.number(),
    physicalEffects: v.optional(v.string()),
    informationEffects: v.optional(v.string()),
    cost: v.optional(v.number()),
    downtimeDays: v.optional(v.number()),
    downtimeKind: v.optional(v.union(v.literal('simulated'), v.literal('actual'))),
  },
  handler: async (ctx, args) => {
    const intervention = await ctx.db.get(args.interventionId);
    if (!intervention) throw new Error('Intervention not found');
    const { userId } = await requireMembership(ctx, intervention.organisationId);
    requirePositiveTimestamp(args.at, 'at');

    const allowed = ALLOWED_TRANSITIONS[intervention.status];
    if (!allowed.includes(args.status)) {
      throw new Error(
        `Invalid transition: ${intervention.status} → ${args.status} is not permitted`
      );
    }
    if (
      intervention.scheduledAt !== undefined &&
      args.status === 'in_progress' &&
      args.at < intervention.scheduledAt
    ) {
      throw new Error('at must not be earlier than scheduledAt');
    }
    const startedAt = args.status === 'in_progress' ? args.at : intervention.startedAt;
    if (args.status === 'completed' && startedAt !== undefined && args.at < startedAt) {
      throw new Error('at must not be earlier than startedAt');
    }
    if (args.cost !== undefined) requireNonNegative(args.cost, 'cost');
    if (args.downtimeDays !== undefined) requireNonNegative(args.downtimeDays, 'downtimeDays');
    assertDowntimeKind(args.downtimeDays, args.downtimeKind);

    const physicalEffects =
      args.physicalEffects !== undefined ? args.physicalEffects : intervention.physicalEffects;
    assertEffectsAllowed(intervention.type, args.status, physicalEffects);
    if (
      intervention.type === 'Maintenance' &&
      args.status === 'completed' &&
      !physicalEffects?.trim()
    ) {
      throw new Error(
        'A completed maintenance intervention must record its physical effects (AEG-ACC-027)'
      );
    }

    const patch: Partial<typeof intervention> = { status: args.status };
    if (args.status === 'in_progress' && intervention.startedAt === undefined) {
      patch.startedAt = args.at;
    }
    if (args.status === 'completed') {
      patch.completedAt = args.at;
    }
    if (args.physicalEffects !== undefined) patch.physicalEffects = args.physicalEffects;
    if (args.informationEffects !== undefined) patch.informationEffects = args.informationEffects;
    if (args.cost !== undefined) patch.cost = args.cost;
    if (args.downtimeDays !== undefined) patch.downtimeDays = args.downtimeDays;
    if (args.downtimeKind !== undefined) patch.downtimeKind = args.downtimeKind;

    await ctx.db.patch(args.interventionId, patch);
    await recordAudit(
      ctx,
      intervention.organisationId,
      userId,
      'intervention.transition',
      args.interventionId
    );
    return args.interventionId;
  },
});

export const listByAsset = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    return await ctx.db
      .query('interventions')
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
      .query('interventions')
      .withIndex('by_decision', (q) => q.eq('decisionId', decisionId))
      .order('asc')
      .collect();
  },
});

export const get = query({
  args: { interventionId: v.id('interventions') },
  handler: async (ctx, { interventionId }) => {
    const intervention = await ctx.db.get(interventionId);
    if (!intervention) return null;
    await requireMembership(ctx, intervention.organisationId);
    return intervention;
  },
});

/**
 * Interventions Centre: organisation-wide intervention history with decision
 * and asset joins plus linked inspection/outcome counts (AEG-ACC-028 chain).
 */
export const centre = query({
  args: { organisationId: v.id('organisations') },
  handler: async (ctx, { organisationId }) => {
    const { role } = await requireMembership(ctx, organisationId);
    const interventions = await ctx.db
      .query('interventions')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .order('desc')
      .take(50);

    const assetCache = new Map<string, { name: string } | null>();
    const decisionCache = new Map<string, { disposition: string } | null>();
    const rows = await Promise.all(
      interventions.map(async (i) => {
        if (!assetCache.has(i.assetId)) {
          assetCache.set(i.assetId, await ctx.db.get(i.assetId));
        }
        if (!decisionCache.has(i.decisionId)) {
          decisionCache.set(i.decisionId, await ctx.db.get(i.decisionId));
        }
        const inspections = await ctx.db
          .query('inspections')
          .withIndex('by_asset', (q) => q.eq('assetId', i.assetId))
          .collect();
        const outcomes = await ctx.db
          .query('outcomes')
          .withIndex('by_asset', (q) => q.eq('assetId', i.assetId))
          .collect();
        return {
          _id: i._id,
          type: i.type,
          status: i.status,
          assetId: i.assetId,
          assetName: assetCache.get(i.assetId)?.name ?? 'Unknown asset',
          decisionId: i.decisionId,
          decisionDisposition: decisionCache.get(i.decisionId)?.disposition ?? null,
          scheduledAt: i.scheduledAt ?? null,
          startedAt: i.startedAt ?? null,
          completedAt: i.completedAt ?? null,
          physicalEffects: i.physicalEffects ?? null,
          informationEffects: i.informationEffects ?? null,
          cost: i.cost ?? null,
          downtimeDays: i.downtimeDays ?? null,
          downtimeKind: i.downtimeKind ?? null,
          inspectionCount: inspections.filter((s) => s.interventionId === i._id).length,
          outcomeCount: outcomes.filter((o) => o.interventionId === i._id).length,
          createdAt: i.createdAt,
        };
      })
    );

    const counts = {
      requested: rows.filter((r) => r.status === 'requested').length,
      scheduled: rows.filter((r) => r.status === 'scheduled').length,
      in_progress: rows.filter((r) => r.status === 'in_progress').length,
      completed: rows.filter((r) => r.status === 'completed').length,
      cancelled: rows.filter((r) => r.status === 'cancelled').length,
      failed: rows.filter((r) => r.status === 'failed').length,
    };

    return { role, interventions: rows, counts, total: rows.length };
  },
});
