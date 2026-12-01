import { query } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess, requireMembership } from './auth';
import { Doc } from './_generated/dataModel';

/**
 * Asset Explorer (PRD §3.2): asset-centred condition and evidence view.
 * AEG-ACC-004 — missing/stale evidence is reported explicitly, never as healthy.
 * AEG-ACC-005 — condition and epistemic reliability are returned in separate
 * blocks so the UI cannot conflate them.
 */

const DAY_MS = 86_400_000;
const DEFAULT_FRESHNESS_DAYS = 7;

type EvidenceStatus = 'fresh' | 'stale' | 'missing';

interface EstimateSummary {
  id: string;
  asOf: number;
  condition: string;
  estimatedDegradation: number;
  uncertaintyLower: number | null;
  uncertaintyUpper: number | null;
  confidenceLevel: string | null;
  estimatorVersion: string;
}

function pickLatestEstimate(estimates: Doc<'estimatedStates'>[]): Doc<'estimatedStates'> | null {
  let latest: Doc<'estimatedStates'> | null = null;
  for (const estimate of estimates) {
    if (!latest || estimate.asOf > latest.asOf) latest = estimate;
  }
  return latest;
}

function summariseEstimate(estimate: Doc<'estimatedStates'>): EstimateSummary {
  return {
    id: estimate._id,
    asOf: estimate.asOf,
    condition: estimate.condition,
    estimatedDegradation: estimate.estimatedDegradation,
    uncertaintyLower: estimate.uncertaintyLower ?? null,
    uncertaintyUpper: estimate.uncertaintyUpper ?? null,
    confidenceLevel: estimate.confidenceLevel ?? null,
    estimatorVersion: estimate.estimatorVersion,
  };
}

function statusFor(latestObservedAt: number | null, cutoff: number): EvidenceStatus {
  if (latestObservedAt === null) return 'missing';
  return latestObservedAt >= cutoff ? 'fresh' : 'stale';
}

/**
 * Conflict rule: within the evidence window, observations for one channel are
 * grouped by independence group (falling back to provenance source). A conflict
 * is reported when the value ranges of two independent groups do not overlap —
 * disagreement is preserved, never silently overwritten (PRD §3.15, AEG-REQ-015).
 */
interface ChannelReading {
  group: string;
  value: number;
  observedAt: number;
}

function detectConflicts(readings: ChannelReading[]): {
  conflict: boolean;
  groups: { group: string; latestValue: number; latestAt: number }[];
} {
  const byGroup = new Map<string, ChannelReading[]>();
  for (const reading of readings) {
    const bucket = byGroup.get(reading.group) ?? [];
    bucket.push(reading);
    byGroup.set(reading.group, bucket);
  }
  const groups = [...byGroup.entries()].map(([group, list]) => {
    const latest = list.reduce((a, b) => (b.observedAt > a.observedAt ? b : a));
    return { group, latestValue: latest.value, latestAt: latest.observedAt };
  });
  if (groups.length < 2) return { conflict: false, groups };

  // Full range comparison across independent groups using all window values.
  const ranges = [...byGroup.values()].map((list) => {
    const values = list.map((r) => r.value);
    return { min: Math.min(...values), max: Math.max(...values) };
  });
  let conflict = false;
  for (let i = 0; i < ranges.length && !conflict; i++) {
    for (let j = i + 1; j < ranges.length; j++) {
      const a = ranges[i];
      const b = ranges[j];
      if (a.max < b.min || b.max < a.min) {
        conflict = true;
        break;
      }
    }
  }
  return { conflict, groups };
}

function groupOf(reading: { provenance: Doc<'observations'>['provenance'] }): string {
  return reading.provenance.independenceGroup ?? reading.provenance.source;
}

export const list = query({
  args: {
    organisationId: v.id('organisations'),
    search: v.optional(v.string()),
    missionId: v.optional(v.id('missions')),
    freshnessDays: v.optional(v.number()),
  },
  handler: async (ctx, { organisationId, search, missionId, freshnessDays }) => {
    await requireMembership(ctx, organisationId);
    const windowDays =
      freshnessDays !== undefined && freshnessDays > 0 ? freshnessDays : DEFAULT_FRESHNESS_DAYS;
    const cutoff = Date.now() - windowDays * DAY_MS;

    let assets = await ctx.db
      .query('assets')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();
    if (missionId) {
      assets = assets.filter((asset) => asset.missionId === missionId);
    }
    const term = search?.trim().toLowerCase();
    if (term) {
      assets = assets.filter((asset) =>
        [asset.name, asset.assetType, asset.manufacturer ?? '', asset.model ?? ''].some((field) =>
          field.toLowerCase().includes(term)
        )
      );
    }

    const missions = await ctx.db
      .query('missions')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();
    const missionNameById = new Map(missions.map((m) => [m._id, m.name]));

    const sensors = await ctx.db
      .query('sensors')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();
    const estimates = await ctx.db
      .query('estimatedStates')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();
    const observations = await ctx.db
      .query('observations')
      .withIndex('by_org', (q) => q.eq('organisationId', organisationId))
      .collect();

    const rows = assets.map((asset) => {
      const assetSensors = sensors.filter((s) => s.assetId === asset._id);
      const assetObservations = observations.filter((o) => o.assetId === asset._id);
      const windowObservations = assetObservations.filter((o) => o.observedAt >= cutoff);

      const latestObservationAt = assetObservations.reduce<number | null>(
        (max, o) => (max === null || o.observedAt > max ? o.observedAt : max),
        null
      );
      const sensorsWithEvidence = new Set(
        windowObservations.filter((o) => o.sensorId).map((o) => o.sensorId)
      );
      const missingSensors = assetSensors.filter((s) => !sensorsWithEvidence.has(s._id));

      const conflictChannels: string[] = [];
      for (const sensor of assetSensors) {
        const readings = windowObservations
          .filter((o) => o.sensorId === sensor._id && o.value !== null)
          .map((o) => ({ group: groupOf(o), value: o.value as number, observedAt: o.observedAt }));
        const { conflict } = detectConflicts(readings);
        if (conflict) conflictChannels.push(sensor.channel);
      }

      const latestEstimate = pickLatestEstimate(estimates.filter((e) => e.assetId === asset._id));
      const latestEstimateAgeDays =
        latestEstimate !== null ? Math.floor((Date.now() - latestEstimate.asOf) / DAY_MS) : null;

      return {
        asset,
        missionName: asset.missionId ? missionNameById.get(asset.missionId) ?? null : null,
        sensorCount: assetSensors.length,
        sensorsWithEvidence: sensorsWithEvidence.size,
        missingChannelCount: missingSensors.length,
        latestObservationAt,
        evidenceStatus: statusFor(latestObservationAt, cutoff),
        conflictChannels,
        latestEstimate: latestEstimate ? summariseEstimate(latestEstimate) : null,
        latestEstimateAgeDays,
      };
    });

    return {
      rows,
      freshnessDays: windowDays,
      counts: {
        total: rows.length,
        fresh: rows.filter((r) => r.evidenceStatus === 'fresh').length,
        stale: rows.filter((r) => r.evidenceStatus === 'stale').length,
        missing: rows.filter((r) => r.evidenceStatus === 'missing').length,
        withoutEstimate: rows.filter((r) => r.latestEstimate === null).length,
        withConflicts: rows.filter((r) => r.conflictChannels.length > 0).length,
      },
    };
  },
});

export const detail = query({
  args: {
    assetId: v.id('assets'),
    freshnessDays: v.optional(v.number()),
  },
  handler: async (ctx, { assetId, freshnessDays }) => {
    const { asset } = await requireAssetAccess(ctx, assetId);
    const windowDays =
      freshnessDays !== undefined && freshnessDays > 0 ? freshnessDays : DEFAULT_FRESHNESS_DAYS;
    const cutoff = Date.now() - windowDays * DAY_MS;

    const mission = asset.missionId ? await ctx.db.get(asset.missionId) : null;

    const sensors = await ctx.db
      .query('sensors')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .collect();
    const observations = await ctx.db
      .query('observations')
      .withIndex('by_asset_observedAt', (q) => q.eq('assetId', assetId))
      .order('desc')
      .collect();
    const estimates = await ctx.db
      .query('estimatedStates')
      .withIndex('by_asset_asOf', (q) => q.eq('assetId', assetId))
      .order('desc')
      .collect();

    const latestEstimate = estimates[0] ?? null;
    const windowObservations = observations.filter((o) => o.observedAt >= cutoff);
    const latestObservationAt = observations[0]?.observedAt ?? null;

    // AEG-ACC-003: the estimate's evidence window is the span of observations
    // at or before asOf — the evidence the estimate could have consumed.
    let evidenceWindow: { start: number; end: number } | null = null;
    if (latestEstimate) {
      const usable = observations.filter((o) => o.observedAt <= latestEstimate.asOf);
      if (usable.length > 0) {
        evidenceWindow = {
          start: Math.min(...usable.map((o) => o.observedAt)),
          end: Math.max(...usable.map((o) => o.observedAt)),
        };
      }
    }

    const sensorRows = sensors.map((sensor) => {
      const sensorWindow = windowObservations.filter((o) => o.sensorId === sensor._id);
      const sensorLatest = observations.find((o) => o.sensorId === sensor._id) ?? null;
      const readings = sensorWindow
        .filter((o) => o.value !== null)
        .map((o) => ({ group: groupOf(o), value: o.value as number, observedAt: o.observedAt }));
      const { conflict, groups } = detectConflicts(readings);
      return {
        sensor,
        observationCountInWindow: sensorWindow.length,
        latestObservationAt: sensorLatest?.observedAt ?? null,
        latestQuality: sensorLatest?.quality ?? null,
        evidenceStatus: statusFor(sensorLatest?.observedAt ?? null, cutoff),
        conflict,
        conflictGroups: conflict ? groups : [],
      };
    });

    const predictions = await ctx.db
      .query('predictions')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .take(5);
    const decisions = await ctx.db
      .query('decisions')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .take(5);
    const interventions = await ctx.db
      .query('interventions')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .take(5);
    const outcomes = await ctx.db
      .query('outcomes')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .take(5);
    const inspections = await ctx.db
      .query('inspections')
      .withIndex('by_asset', (q) => q.eq('assetId', assetId))
      .order('desc')
      .take(5);

    const countFor = async (table: 'predictions' | 'decisions' | 'interventions' | 'outcomes' | 'inspections') =>
      (await ctx.db.query(table).withIndex('by_asset', (q) => q.eq('assetId', assetId)).collect())
        .length;
    const [predictionCount, decisionCount, interventionCount, outcomeCount, inspectionCount] =
      await Promise.all([
        countFor('predictions'),
        countFor('decisions'),
        countFor('interventions'),
        countFor('outcomes'),
        countFor('inspections'),
      ]);

    return {
      asset,
      mission: mission ? { id: mission._id, name: mission.name, status: mission.status } : null,
      freshnessDays: windowDays,
      evidence: {
        latestObservationAt,
        status: statusFor(latestObservationAt, cutoff),
        observationCountInWindow: windowObservations.length,
        missingChannels: sensorRows.filter((s) => s.evidenceStatus === 'missing').length,
        staleChannels: sensorRows.filter((s) => s.evidenceStatus === 'stale').length,
        conflictChannels: sensorRows.filter((s) => s.conflict).map((s) => s.sensor.channel),
      },
      // AEG-ACC-005: condition block (what we believe about the asset).
      condition: latestEstimate
        ? {
            asOf: latestEstimate.asOf,
            evidenceWindow,
            condition: latestEstimate.condition,
            estimatedDegradation: latestEstimate.estimatedDegradation,
            uncertaintyLower: latestEstimate.uncertaintyLower ?? null,
            uncertaintyUpper: latestEstimate.uncertaintyUpper ?? null,
            estimatorVersion: latestEstimate.estimatorVersion,
            contributingEvidenceCount: latestEstimate.contributingEvidenceReferences.length,
          }
        : null,
      // AEG-ACC-005: epistemic block (how well supported the belief is).
      epistemic: latestEstimate
        ? {
            asOf: latestEstimate.asOf,
            confidenceLevel: latestEstimate.confidenceLevel ?? null,
            evidenceAgreement: latestEstimate.evidenceAgreement ?? null,
            independentSourceCount: latestEstimate.independentSourceCount ?? null,
            informationGaps: latestEstimate.informationGaps ?? [],
          }
        : null,
      sensors: sensorRows,
      recentObservations: observations.slice(0, 10),
      links: {
        counts: {
          predictions: predictionCount,
          decisions: decisionCount,
          interventions: interventionCount,
          outcomes: outcomeCount,
          inspections: inspectionCount,
        },
        predictions,
        decisions,
        interventions,
        outcomes,
        inspections,
      },
    };
  },
});
