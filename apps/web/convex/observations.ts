import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import {
  requireUnitValuePair,
  requireNonEmptyString,
  requirePositiveTimestamp,
  requireNonNegative,
} from './validation';

export const create = mutation({
  args: {
    assetId: v.id('assets'),
    sensorId: v.optional(v.id('sensors')),
    observedAt: v.number(),
    recordedAt: v.number(),
    value: v.union(v.number(), v.null()),
    unit: v.string(),
    quality: v.union(v.literal('high'), v.literal('medium'), v.literal('low'), v.literal('unavailable')),
    provenance: v.object({
      sourceType: v.union(
        v.literal('OnlineSensor'),
        v.literal('Inspection'),
        v.literal('ManualRecord'),
        v.literal('Derived'),
        v.literal('Simulation')
      ),
      source: v.string(),
      sourceReference: v.optional(v.string()),
      producer: v.optional(v.string()),
      independenceGroup: v.optional(v.string()),
    }),
    uncertainty: v.optional(v.number()),
    environment: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    requirePositiveTimestamp(args.observedAt, 'observedAt');
    requirePositiveTimestamp(args.recordedAt, 'recordedAt');
    if (args.recordedAt < args.observedAt) {
      throw new Error('recordedAt must not be earlier than observedAt');
    }
    requireUnitValuePair(args.value, args.unit, args.quality);
    requireNonEmptyString(args.provenance.source, 'provenance.source', 500);
    if (args.uncertainty !== undefined) requireNonNegative(args.uncertainty, 'uncertainty');
    if (args.sensorId) {
      const sensor = await ctx.db.get(args.sensorId);
      if (!sensor) throw new Error('Sensor not found');
      if (sensor.assetId !== args.assetId) throw new Error('Sensor belongs to a different asset');
      if (sensor.organisationId !== asset.organisationId) {
        throw new Error('Sensor belongs to a different organisation');
      }
      if (sensor.unit !== args.unit) {
        throw new Error(`Observation unit "${args.unit}" does not match sensor unit "${sensor.unit}"`);
      }
    }
    const now = Date.now();
    const observationId = await ctx.db.insert('observations', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      sensorId: args.sensorId,
      observedAt: args.observedAt,
      recordedAt: args.recordedAt,
      value: args.value,
      unit: args.unit,
      quality: args.quality,
      provenance: args.provenance,
      uncertainty: args.uncertainty,
      environment: args.environment,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'observation.create', observationId);
    return observationId;
  },
});

export const listByAsset = query({
  args: {
    assetId: v.id('assets'),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { assetId, limit }) => {
    await requireAssetAccess(ctx, assetId);
    const take = Math.min(Math.max(Math.trunc(limit ?? 200), 1), 1000);
    return await ctx.db
      .query('observations')
      .withIndex('by_asset_observedAt', (q) => q.eq('assetId', assetId))
      .order('desc')
      .take(take);
  },
});

export const get = query({
  args: { observationId: v.id('observations') },
  handler: async (ctx, { observationId }) => {
    const observation = await ctx.db.get(observationId);
    if (!observation) return null;
    await requireMembership(ctx, observation.organisationId);
    return observation;
  },
});
