import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import type { MutationCtx } from './_generated/server';
import { requireMembership } from './auth';
import { recordAudit } from './audit';
import {
  requireConfidence01,
  requireKnownUnit,
  requireNonEmptyString,
  requirePositiveTimestamp,
  requireUnitValuePair,
} from './validation';

/**
 * Governed bulk import for the offline operational-data pipeline
 * (`packages/ingestion`). Assets and sensors are idempotent by external id /
 * channel; observation batches keep the same validation invariants as
 * `observations.create` but audit once per batch rather than per record.
 *
 * These mutations are admin/engineer-only and are invoked by the CLI with an
 * explicit identity. Authorisation is still enforced server-side.
 */

const criticality = v.union(
  v.literal('critical'),
  v.literal('high'),
  v.literal('medium'),
  v.literal('low')
);
const lifecycleStatus = v.union(
  v.literal('planned'),
  v.literal('operational'),
  v.literal('maintenance'),
  v.literal('decommissioned')
);
const sourceType = v.union(
  v.literal('Operational'),
  v.literal('Simulation'),
  v.literal('Research')
);
const quality = v.union(
  v.literal('high'),
  v.literal('medium'),
  v.literal('low'),
  v.literal('unavailable')
);
const provenance = v.object({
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
});

async function requireImportRole(ctx: MutationCtx, organisationId: Id<'organisations'>) {
  const { userId, role } = await requireMembership(ctx, organisationId);
  if (role !== 'admin' && role !== 'engineer') {
    throw new Error('Bulk ingestion requires an admin or engineer role');
  }
  return userId;
}

export const importAssets = mutation({
  args: {
    organisationId: v.id('organisations'),
    missionId: v.optional(v.id('missions')),
    assets: v.array(
      v.object({
        externalId: v.string(),
        name: v.string(),
        assetType: v.string(),
        manufacturer: v.optional(v.string()),
        model: v.optional(v.string()),
        configuration: v.optional(v.any()),
        installationDate: v.optional(v.number()),
        operatingContext: v.optional(v.any()),
        criticality,
        lifecycleStatus,
        sourceType,
      })
    ),
  },
  handler: async (ctx, args) => {
    const userId = await requireImportRole(ctx, args.organisationId);
    if (args.missionId) {
      const mission = await ctx.db.get(args.missionId);
      if (!mission) throw new Error('Mission not found');
      if (mission.organisationId !== args.organisationId) {
        throw new Error('Mission belongs to a different organisation');
      }
    }
    const existing = await ctx.db
      .query('assets')
      .withIndex('by_org', (q) => q.eq('organisationId', args.organisationId))
      .collect();
    const byExternalId = new Map<string, Id<'assets'>>();
    for (const asset of existing) {
      const config = asset.configuration as { externalId?: unknown } | undefined;
      if (typeof config?.externalId === 'string') {
        byExternalId.set(config.externalId, asset._id);
      }
    }

    const now = Date.now();
    const results: { externalId: string; assetId: Id<'assets'>; created: boolean }[] = [];
    for (const input of args.assets) {
      const externalId = input.externalId.trim();
      requireNonEmptyString(externalId, 'externalId', 100);
      const found = byExternalId.get(externalId);
      if (found) {
        results.push({ externalId, assetId: found, created: false });
        continue;
      }
      requireNonEmptyString(input.name, 'name', 200);
      requireNonEmptyString(input.assetType, 'assetType', 100);
      const assetId = await ctx.db.insert('assets', {
        organisationId: args.organisationId,
        missionId: args.missionId,
        name: input.name.trim(),
        assetType: input.assetType.trim(),
        manufacturer: input.manufacturer,
        model: input.model,
        configuration: input.configuration,
        installationDate: input.installationDate,
        operatingContext: input.operatingContext,
        criticality: input.criticality,
        lifecycleStatus: input.lifecycleStatus,
        sourceType: input.sourceType,
        createdAt: now,
        createdBy: userId,
      });
      byExternalId.set(externalId, assetId);
      results.push({ externalId, assetId, created: true });
    }
    const created = results.filter((r) => r.created).length;
    if (created > 0) {
      await recordAudit(ctx, args.organisationId, userId, 'asset.bulkImport', `${created}`);
    }
    return results;
  },
});

export const importSensors = mutation({
  args: {
    organisationId: v.id('organisations'),
    sensors: v.array(
      v.object({
        assetId: v.id('assets'),
        channel: v.string(),
        unit: v.string(),
        location: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const userId = await requireImportRole(ctx, args.organisationId);
    const existing = await ctx.db
      .query('sensors')
      .withIndex('by_org', (q) => q.eq('organisationId', args.organisationId))
      .collect();
    const byAssetChannel = new Map<string, Id<'sensors'>>();
    for (const sensor of existing) {
      byAssetChannel.set(`${sensor.assetId}|${sensor.channel}`, sensor._id);
    }

    const now = Date.now();
    const results: {
      assetId: Id<'assets'>;
      channel: string;
      sensorId: Id<'sensors'>;
      created: boolean;
    }[] = [];
    for (const input of args.sensors) {
      const asset = await ctx.db.get(input.assetId);
      if (!asset) throw new Error('Asset not found');
      if (asset.organisationId !== args.organisationId) {
        throw new Error('Asset belongs to a different organisation');
      }
      requireNonEmptyString(input.channel, 'channel', 100);
      requireKnownUnit(input.unit);
      const key = `${input.assetId}|${input.channel.trim()}`;
      const found = byAssetChannel.get(key);
      if (found) {
        results.push({
          assetId: input.assetId,
          channel: input.channel.trim(),
          sensorId: found,
          created: false,
        });
        continue;
      }
      const sensorId = await ctx.db.insert('sensors', {
        organisationId: args.organisationId,
        assetId: input.assetId,
        channel: input.channel.trim(),
        unit: input.unit,
        location: input.location,
        status: 'active',
        createdAt: now,
        createdBy: userId,
      });
      byAssetChannel.set(key, sensorId);
      results.push({
        assetId: input.assetId,
        channel: input.channel.trim(),
        sensorId,
        created: true,
      });
    }
    const created = results.filter((r) => r.created).length;
    if (created > 0) {
      await recordAudit(ctx, args.organisationId, userId, 'sensor.bulkImport', `${created}`);
    }
    return results;
  },
});

export const importObservationBatch = mutation({
  args: {
    organisationId: v.id('organisations'),
    records: v.array(
      v.object({
        assetId: v.id('assets'),
        sensorId: v.optional(v.id('sensors')),
        observedAt: v.number(),
        recordedAt: v.number(),
        value: v.union(v.number(), v.null()),
        unit: v.string(),
        quality,
        provenance,
      })
    ),
  },
  handler: async (ctx, args) => {
    const userId = await requireImportRole(ctx, args.organisationId);
    if (args.records.length === 0) return { inserted: 0 };
    if (args.records.length > 1000) {
      throw new Error('Observation batch is limited to 1000 records');
    }

    const assetCache = new Map<Id<'assets'>, Doc<'assets'>>();
    const sensorCache = new Map<Id<'sensors'>, Doc<'sensors'>>();
    for (const record of args.records) {
      if (!assetCache.has(record.assetId)) {
        const asset = await ctx.db.get(record.assetId);
        if (!asset) throw new Error('Asset not found');
        if (asset.organisationId !== args.organisationId) {
          throw new Error('Asset belongs to a different organisation');
        }
        assetCache.set(record.assetId, asset);
      }
      if (record.sensorId && !sensorCache.has(record.sensorId)) {
        const sensor = await ctx.db.get(record.sensorId);
        if (!sensor) throw new Error('Sensor not found');
        if (sensor.organisationId !== args.organisationId) {
          throw new Error('Sensor belongs to a different organisation');
        }
        sensorCache.set(record.sensorId, sensor);
      }
    }

    const now = Date.now();
    let inserted = 0;
    for (const record of args.records) {
      requirePositiveTimestamp(record.observedAt, 'observedAt');
      requirePositiveTimestamp(record.recordedAt, 'recordedAt');
      if (record.recordedAt < record.observedAt) {
        throw new Error('recordedAt must not be earlier than observedAt');
      }
      requireUnitValuePair(record.value, record.unit, record.quality);
      requireNonEmptyString(record.provenance.source, 'provenance.source', 500);
      if (record.sensorId) {
        const sensor = sensorCache.get(record.sensorId);
        if (!sensor) throw new Error('Sensor not found');
        if (sensor.assetId !== record.assetId) {
          throw new Error('Sensor belongs to a different asset');
        }
        if (sensor.unit !== record.unit) {
          throw new Error(
            `Observation unit "${record.unit}" does not match sensor unit "${sensor.unit}"`
          );
        }
      }
      await ctx.db.insert('observations', {
        organisationId: args.organisationId,
        assetId: record.assetId,
        sensorId: record.sensorId,
        observedAt: record.observedAt,
        recordedAt: record.recordedAt,
        value: record.value,
        unit: record.unit,
        quality: record.quality,
        provenance: record.provenance,
        createdAt: now,
        createdBy: userId,
      });
      inserted += 1;
    }
    if (inserted > 0) {
      await recordAudit(
        ctx,
        args.organisationId,
        userId,
        'observation.bulkImport',
        `${inserted}`
      );
    }
    return { inserted };
  },
});

export const importLabelCandidates = mutation({
  args: {
    organisationId: v.id('organisations'),
    datasetVersionId: v.id('datasetVersions'),
    candidates: v.array(
      v.object({
        recordRef: v.string(),
        proposedLabel: v.string(),
        previousLabel: v.optional(v.string()),
        confidence: v.number(),
        rationale: v.string(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const userId = await requireImportRole(ctx, args.organisationId);
    const dataset = await ctx.db.get(args.datasetVersionId);
    if (!dataset) throw new Error('Dataset version not found');
    if (dataset.organisationId !== args.organisationId) {
      throw new Error('Dataset belongs to a different organisation');
    }
    if (args.candidates.length > 500) {
      throw new Error('Label candidate batch is limited to 500 records');
    }
    const now = Date.now();
    let inserted = 0;
    for (const candidate of args.candidates) {
      requireNonEmptyString(candidate.recordRef, 'recordRef', 200);
      requireNonEmptyString(candidate.proposedLabel, 'proposedLabel', 200);
      requireNonEmptyString(candidate.rationale, 'rationale', 2000);
      if (candidate.rationale.trim().length < 10) {
        throw new Error('rationale must be at least 10 characters');
      }
      requireConfidence01(candidate.confidence, 'confidence');
      await ctx.db.insert('labelReviews', {
        organisationId: args.organisationId,
        datasetVersionId: args.datasetVersionId,
        recordRef: candidate.recordRef.trim(),
        previousLabel: candidate.previousLabel,
        proposedLabel: candidate.proposedLabel.trim(),
        status: 'pending',
        confidence: candidate.confidence,
        rationale: candidate.rationale.trim(),
        reviewerId: userId,
        createdAt: now,
        createdBy: userId,
      });
      inserted += 1;
    }
    if (inserted > 0) {
      await recordAudit(
        ctx,
        args.organisationId,
        userId,
        'labelReview.bulkImport',
        `${inserted}`
      );
    }
    return { inserted };
  },
});

/** Preflight: refuse a second import into assets that already hold observations. */
export const hasObservations = query({
  args: {
    organisationId: v.id('organisations'),
    assetIds: v.array(v.id('assets')),
  },
  handler: async (ctx, args) => {
    await requireMembership(ctx, args.organisationId);
    for (const assetId of args.assetIds) {
      const asset = await ctx.db.get(assetId);
      if (!asset || asset.organisationId !== args.organisationId) {
        throw new Error('Asset not found in organisation');
      }
      const existing = await ctx.db
        .query('observations')
        .withIndex('by_asset', (q) => q.eq('assetId', assetId))
        .first();
      if (existing) return { hasObservations: true };
    }
    return { hasObservations: false };
  },
});
