import { query } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireMembership } from './auth';
import { Doc } from './_generated/dataModel';
import { detectConflicts, groupOf, kindOf } from './evidenceRules';

/**
 * Evidence Workspace (PRD §3.3): inspectable evidence with provenance,
 * quality, class (AEG-REQ-010–012), unavailable/stale/faulty/conflicting
 * evidence (AEG-REQ-013), inspection validity/expiry (AEG-REQ-014) and
 * preserved contradictions (AEG-REQ-015).
 */

const DAY_MS = 86_400_000;
const DEFAULT_FRESHNESS_DAYS = 7;
const MAX_ROWS = 200;

const sourceTypeArg = v.union(
  v.literal('OnlineSensor'),
  v.literal('Inspection'),
  v.literal('ManualRecord'),
  v.literal('Derived'),
  v.literal('Simulation')
);

const qualityArg = v.union(
  v.literal('high'),
  v.literal('medium'),
  v.literal('low'),
  v.literal('unavailable')
);

export const list = query({
  args: {
    organisationId: v.id('organisations'),
    assetId: v.optional(v.id('assets')),
    sensorId: v.optional(v.id('sensors')),
    sourceType: v.optional(sourceTypeArg),
    quality: v.optional(qualityArg),
    from: v.optional(v.number()),
    to: v.optional(v.number()),
    freshnessDays: v.optional(v.number()),
  },
  handler: async (ctx, { organisationId, assetId, sensorId, sourceType, quality, from, to, freshnessDays }) => {
    await requireMembership(ctx, organisationId);
    const windowDays =
      freshnessDays !== undefined && freshnessDays > 0 ? freshnessDays : DEFAULT_FRESHNESS_DAYS;
    const cutoff = Date.now() - windowDays * DAY_MS;
    const now = Date.now();

    let observations = await ctx.db
      .query('observations')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();
    if (assetId) observations = observations.filter((o) => o.assetId === assetId);
    if (sensorId) observations = observations.filter((o) => o.sensorId === sensorId);
    if (sourceType) observations = observations.filter((o) => o.provenance.sourceType === sourceType);
    if (quality) observations = observations.filter((o) => o.quality === quality);
    if (from !== undefined) observations = observations.filter((o) => o.observedAt >= from);
    if (to !== undefined) observations = observations.filter((o) => o.observedAt <= to);

    observations.sort((a, b) => b.observedAt - a.observedAt);
    const total = observations.length;
    const page = observations.slice(0, MAX_ROWS);

    const sensors = await ctx.db
      .query('sensors')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();
    const sensorById = new Map(sensors.map((s) => [s._id, s]));

    const rows = page.map((observation) => {
      const sensor = observation.sensorId ? sensorById.get(observation.sensorId) : undefined;
      return {
        observation,
        sensor: sensor
          ? {
              id: sensor._id,
              channel: sensor.channel,
              unit: sensor.unit,
              status: sensor.status,
              calibrationValidUntil: sensor.calibrationValidUntil ?? null,
            }
          : null,
        kind: kindOf(observation.provenance.sourceType),
        flags: {
          unavailable: observation.quality === 'unavailable' || observation.value === null,
          stale: observation.observedAt < cutoff,
          sensorFaulty: sensor?.status === 'faulty',
          calibrationExpired:
            sensor?.calibrationValidUntil !== undefined &&
            sensor.calibrationValidUntil !== null &&
            sensor.calibrationValidUntil < now,
        },
      };
    });

    return { rows, total, freshnessDays: windowDays };
  },
});

export const inspections = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    const now = Date.now();
    const records = await ctx.db
      .query('inspections')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .collect();

    return records.map((inspection) => {
      const base = inspection.completedAt ?? inspection.requestedAt;
      const expiresAt =
        inspection.validityWindowDays !== undefined && inspection.validityWindowDays !== null
          ? base + inspection.validityWindowDays * DAY_MS
          : null;
      return {
        inspection,
        expiresAt,
        expired: expiresAt !== null ? expiresAt < now : false,
      };
    });
  },
});

export const contradictions = query({
  args: {
    assetId: v.id('assets'),
    freshnessDays: v.optional(v.number()),
  },
  handler: async (ctx, { assetId, freshnessDays }) => {
    await requireAssetAccess(ctx, assetId);
    const windowDays =
      freshnessDays !== undefined && freshnessDays > 0 ? freshnessDays : DEFAULT_FRESHNESS_DAYS;
    const cutoff = Date.now() - windowDays * DAY_MS;

    const sensors = await ctx.db
      .query('sensors')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .collect();
    const windowObservations = await ctx.db
      .query('observations')
      .withIndex('by_asset_observedAt', (q) => q.eq('assetId', assetId).gte('observedAt', cutoff))
      .collect();

    const contradictions = [];
    for (const sensor of sensors) {
      const readings = windowObservations
        .filter((o) => o.sensorId === sensor._id && o.value !== null)
        .map((o) => ({
          group: groupOf(o.provenance),
          value: o.value as number,
          observedAt: o.observedAt,
        }));
      const { conflict, groups } = detectConflicts(readings);
      if (conflict) {
        contradictions.push({
          sensorId: sensor._id,
          channel: sensor.channel,
          unit: sensor.unit,
          groups,
        });
      }
    }
    return { contradictions, freshnessDays: windowDays };
  },
});

export const latestTrace = query({
  args: { assetId: v.id('assets') },
  handler: async (ctx, { assetId }) => {
    await requireAssetAccess(ctx, assetId);
    const estimate = await ctx.db
      .query('estimatedStates')
      .withIndex('by_asset_asOf', (q) => q.eq('assetId', assetId))
      .order('desc')
      .first();
    if (!estimate) {
      return { estimate: null, matched: [], unmatched: [] };
    }

    const observations = await ctx.db
      .query('observations')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .collect();
    const byId = new Map(observations.map((o) => [o._id as string, o]));
    const byReference = new Map<string, Doc<'observations'>>();
    for (const observation of observations) {
      if (observation.provenance.sourceReference) {
        byReference.set(observation.provenance.sourceReference, observation);
      }
    }

    const matched: { ref: string; observation: Doc<'observations'> }[] = [];
    const unmatched: string[] = [];
    for (const ref of estimate.contributingEvidenceReferences) {
      const byDocumentId = byId.get(ref);
      const observation = byDocumentId ?? byReference.get(ref) ?? null;
      if (observation) {
        matched.push({ ref, observation });
      } else {
        unmatched.push(ref);
      }
    }
    return { estimate, matched, unmatched };
  },
});
