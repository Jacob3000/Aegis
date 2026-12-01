import { query, mutation } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireMembership } from './auth';
import { recordAudit } from './audit';
import {
  requireNonEmptyString,
  requirePositiveTimestamp,
  requireConfidence01,
  requireNonNegative,
} from './validation';

const measurementArgs = v.array(
  v.object({
    channel: v.string(),
    value: v.union(v.number(), v.null()),
    unit: v.string(),
    uncertainty: v.optional(v.number()),
  })
);

const sensorVerificationArgs = v.array(
  v.object({
    sensorType: v.string(),
    verifiedWorking: v.boolean(),
    note: v.optional(v.string()),
  })
);

function qualityFromConfidence(confidence: number | undefined): 'high' | 'medium' | 'low' {
  if (confidence === undefined) return 'medium';
  if (confidence >= 0.8) return 'high';
  if (confidence >= 0.5) return 'medium';
  return 'low';
}

/**
 * AEG-REQ-043: inspection results carry method, instrument, measured values
 * with uncertainty, sensor verification and contradiction status. Linking is
 * validated against the asset so every inspection stays traceable to its
 * decision and intervention (AEG-ACC-028).
 */
export const create = mutation({
  args: {
    assetId: v.id('assets'),
    decisionId: v.optional(v.id('decisions')),
    interventionId: v.optional(v.id('interventions')),
    requestedAt: v.number(),
    completedAt: v.optional(v.number()),
    method: v.string(),
    inspector: v.optional(v.string()),
    instrument: v.optional(v.string()),
    qualityMode: v.optional(v.string()),
    confidence: v.optional(v.number()),
    uncertainty: v.optional(v.number()),
    measurements: v.optional(measurementArgs),
    sensorVerification: v.optional(sensorVerificationArgs),
    contradictionStatus: v.optional(
      v.union(v.literal('none'), v.literal('detected'), v.literal('resolved'))
    ),
    validityWindowDays: v.optional(v.number()),
    status: v.union(
      v.literal('requested'),
      v.literal('in_progress'),
      v.literal('completed'),
      v.literal('cancelled')
    ),
  },
  handler: async (ctx, args) => {
    const { userId, asset } = await requireAssetAccess(ctx, args.assetId);
    requireNonEmptyString(args.method, 'method', 200);
    requirePositiveTimestamp(args.requestedAt, 'requestedAt');
    if (args.completedAt !== undefined) {
      requirePositiveTimestamp(args.completedAt, 'completedAt');
      if (args.completedAt < args.requestedAt) {
        throw new Error('completedAt must not be earlier than requestedAt');
      }
    }
    if (args.instrument !== undefined) requireNonEmptyString(args.instrument, 'instrument', 200);
    if (args.confidence !== undefined) requireConfidence01(args.confidence);
    if (args.uncertainty !== undefined) requireNonNegative(args.uncertainty, 'uncertainty');
    if (args.validityWindowDays !== undefined) {
      requireNonNegative(args.validityWindowDays, 'validityWindowDays');
      if (args.validityWindowDays <= 0) {
        throw new Error('validityWindowDays must be greater than 0');
      }
    }
    if (args.measurements !== undefined) {
      if (args.measurements.length > 50) {
        throw new Error('measurements must contain at most 50 entries');
      }
      for (const [index, m] of args.measurements.entries()) {
        requireNonEmptyString(m.channel, `measurements[${index}].channel`, 100);
        requireNonEmptyString(m.unit, `measurements[${index}].unit`, 50);
        if (m.uncertainty !== undefined) {
          requireNonNegative(m.uncertainty, `measurements[${index}].uncertainty`);
        }
      }
    }
    if (args.sensorVerification !== undefined) {
      for (const [index, s] of args.sensorVerification.entries()) {
        requireNonEmptyString(s.sensorType, `sensorVerification[${index}].sensorType`, 100);
        if (s.note !== undefined) requireNonEmptyString(s.note, `sensorVerification[${index}].note`, 500);
      }
    }

    // AEG-ACC-028: links must exist and belong to this asset.
    if (args.decisionId !== undefined) {
      const decision = await ctx.db.get(args.decisionId);
      if (!decision) throw new Error('Decision not found');
      if (decision.assetId !== args.assetId) {
        throw new Error('Decision belongs to a different asset');
      }
      if (decision.organisationId !== asset.organisationId) {
        throw new Error('Decision belongs to a different organisation');
      }
    }
    if (args.interventionId !== undefined) {
      const intervention = await ctx.db.get(args.interventionId);
      if (!intervention) throw new Error('Intervention not found');
      if (intervention.assetId !== args.assetId) {
        throw new Error('Intervention belongs to a different asset');
      }
      if (intervention.type !== 'Inspect') {
        throw new Error('Inspections link to Inspect interventions only');
      }
      if (args.decisionId !== undefined && intervention.decisionId !== args.decisionId) {
        throw new Error('Intervention does not belong to the referenced decision');
      }
    }

    const now = Date.now();
    const inspectionId = await ctx.db.insert('inspections', {
      organisationId: asset.organisationId,
      assetId: args.assetId,
      decisionId: args.decisionId,
      interventionId: args.interventionId,
      requestedAt: args.requestedAt,
      completedAt: args.completedAt,
      method: args.method.trim(),
      inspector: args.inspector,
      instrument: args.instrument,
      qualityMode: args.qualityMode,
      confidence: args.confidence,
      uncertainty: args.uncertainty,
      measurements: args.measurements,
      sensorVerification: args.sensorVerification,
      contradictionStatus: args.contradictionStatus,
      validityWindowDays: args.validityWindowDays,
      status: args.status,
      createdAt: now,
      createdBy: userId,
    });
    await recordAudit(ctx, asset.organisationId, userId, 'inspection.create', inspectionId);

    // AEG-ACC-026: a completed inspection creates evidence — measurements
    // become inspection-sourced observations that flow into the Evidence
    // Workspace and reliability. Nothing about physical condition is touched.
    if (args.status === 'completed' && args.measurements !== undefined && args.measurements.length > 0) {
      const sensors = await ctx.db
        .query('sensors')
        .withIndex('by_asset', (q) => q.eq('assetId', args.assetId))
        .collect();
      const observedAt = args.completedAt ?? args.requestedAt;
      for (const m of args.measurements) {
        const sensor = sensors.find(
          (s) => s.channel.toLowerCase() === m.channel.trim().toLowerCase()
        );
        await ctx.db.insert('observations', {
          organisationId: asset.organisationId,
          assetId: args.assetId,
          sensorId: sensor?._id,
          observedAt,
          recordedAt: now,
          value: m.value,
          unit: m.unit,
          quality: m.value === null ? 'unavailable' : qualityFromConfidence(args.confidence),
          provenance: {
            sourceType: 'Inspection',
            source: `Inspection: ${args.method.trim()}`,
            sourceReference: String(inspectionId),
            producer: args.inspector?.trim() || 'unattributed inspector',
            independenceGroup: `inspection:${args.inspector?.trim() || 'unattributed'}`,
          },
          uncertainty: m.uncertainty ?? args.uncertainty,
          createdAt: now,
          createdBy: userId,
        });
      }
    }

    return inspectionId;
  },
});

export const listByAsset = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    return await ctx.db
      .query('inspections')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .collect();
  },
});

export const listByIntervention = query({
  args: { interventionId: v.id('interventions') },
  handler: async (ctx, { interventionId }) => {
    const intervention = await ctx.db.get(interventionId);
    if (!intervention) return [];
    await requireMembership(ctx, intervention.organisationId);
    const records = await ctx.db
      .query('inspections')
      .withIndex('by_asset', (q) => q.eq('assetId', intervention.assetId))
      .order('desc')
      .collect();
    return records.filter((r) => r.interventionId === interventionId);
  },
});

export const get = query({
  args: { inspectionId: v.id('inspections') },
  handler: async (ctx, { inspectionId }) => {
    const inspection = await ctx.db.get(inspectionId);
    if (!inspection) return null;
    await requireMembership(ctx, inspection.organisationId);
    return inspection;
  },
});
