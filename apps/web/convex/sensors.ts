import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import { requireKnownUnit, requireNonEmptyString, requirePositiveTimestamp } from './validation';

export const create = mutation({
  args: {
    assetId: v.id('assets'),
    channel: v.string(),
    unit: v.string(),
    location: v.optional(v.string()),
    calibrationAt: v.optional(v.number()),
    calibrationValidUntil: v.optional(v.number()),
    status: v.optional(
      v.union(v.literal('active'), v.literal('inactive'), v.literal('faulty'), v.literal('retired'))
    ),
    validFrom: v.optional(v.number()),
    validUntil: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    requireNonEmptyString(args.channel, 'channel', 100);
    requireKnownUnit(args.unit);
    if (args.calibrationAt !== undefined) requirePositiveTimestamp(args.calibrationAt, 'calibrationAt');
    if (args.calibrationValidUntil !== undefined) {
      requirePositiveTimestamp(args.calibrationValidUntil, 'calibrationValidUntil');
    }
    const now = Date.now();
    const sensorId = await ctx.db.insert('sensors', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      channel: args.channel.trim(),
      unit: args.unit,
      location: args.location,
      calibrationAt: args.calibrationAt,
      calibrationValidUntil: args.calibrationValidUntil,
      status: args.status ?? 'active',
      validFrom: args.validFrom,
      validUntil: args.validUntil,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'sensor.create', sensorId);
    return sensorId;
  },
});

export const listByAsset = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    return await ctx.db
      .query('sensors')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('asc')
      .collect();
  },
});

export const get = query({
  args: { sensorId: v.id('sensors') },
  handler: async (ctx, { sensorId }) => {
    const sensor = await ctx.db.get(sensorId);
    if (!sensor) return null;
    await requireMembership(ctx, sensor.organisationId);
    return sensor;
  },
});
