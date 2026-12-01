import { QueryCtx } from './_generated/server';
import { Doc, Id } from './_generated/dataModel';
import { detectConflicts, groupOf } from './evidenceRules';

// Domain core types — operational records only, never GroundTruth (AEG-ACC-009).
import type {
  EstimatedAssetState,
  FutureStatePrediction,
  HorizonPrediction,
} from '../../../packages/core/src/domain/models';

const DAY_MS = 86_400_000;
export const DEFAULT_FRESHNESS_DAYS = 7;
export const DEFAULT_TIME_WINDOW_DAYS = 14;
const MAX_PREDICTIONS = 5;

const CONFIDENCE_MAP: Record<string, EstimatedAssetState['confidenceLevel']> = {
  high: 'High',
  moderate: 'Moderate',
  low: 'Low',
  insufficient: 'Insufficient',
};

function confidenceScore(level: EstimatedAssetState['confidenceLevel']): number {
  return level === 'High' ? 0.8 : level === 'Moderate' ? 0.55 : level === 'Low' ? 0.3 : 0;
}

const AGREEMENT_MAP: Record<string, EstimatedAssetState['evidenceAgreement']> = {
  strong: 'Strong',
  moderate: 'Moderate',
  weak: 'Weak',
  conflicting: 'Conflicting',
  insufficient: 'Insufficient',
};

/**
 * Horizon uncertainty: AEG-ACC-014 requires horizon, model version and
 * uncertainty. The predictions table stores explicit bounds; confidence is
 * derived deterministically from the stored uncertainty band so nothing is
 * fabricated (narrow band → high confidence).
 */
function confidenceFromRange(
  lower: number | undefined,
  upper: number | undefined
): HorizonPrediction['confidence'] {
  if (lower === undefined || upper === undefined) return 'Insufficient';
  const width = upper - lower;
  if (width <= 0.1) return 'High';
  if (width <= 0.25) return 'Moderate';
  return 'Low';
}

function trajectoryFromHorizons(
  horizons: { horizonDays: number; centralEstimate: number | 'Unknown' }[]
): string {
  const sorted = [...horizons].sort((a, b) => a.horizonDays - b.horizonDays);
  for (let i = 1; i < sorted.length; i++) {
    const previous = sorted[i - 1].centralEstimate;
    const current = sorted[i].centralEstimate;
    if (typeof previous === 'number' && typeof current === 'number' && current - previous > 0.05) {
      return 'Accelerating';
    }
  }
  return 'Stable';
}

export interface DecisionInputs {
  asset: Doc<'assets'>;
  mission: Doc<'missions'> | null;
  timeAvailableDays: number;
  windowConfigured: boolean;
  windowDays: number;
  now: number;
  estimate: Doc<'estimatedStates'> | null;
  predictionDocs: Doc<'predictions'>[];
  observationCountInWindow: number;
  latestObservationAt: number | null;
  freshChannels: string[];
  conflictChannels: string[];
  missingChannels: string[];
  informationGaps: string[];
  currentEstimatedState: EstimatedAssetState;
  currentPrediction: FutureStatePrediction;
}

/**
 * Loads the operational context used by both the Reasoning Workspace and the
 * Decision Workspace, so state, evidence and predictions are built by one
 * deterministic code path.
 */
export async function loadDecisionInputs(
  ctx: QueryCtx,
  assetId: Id<'assets'>,
  freshnessDays?: number
): Promise<DecisionInputs> {
  const asset = await ctx.db.get(assetId);
  if (!asset) throw new Error('Asset not found');

  const windowDays =
    freshnessDays !== undefined && freshnessDays > 0 ? freshnessDays : DEFAULT_FRESHNESS_DAYS;
  const cutoff = Date.now() - windowDays * DAY_MS;
  const now = Date.now();

  const mission = asset.missionId ? await ctx.db.get(asset.missionId) : null;
  const windowConfigured =
    mission?.decisionWindowDays !== undefined && mission?.decisionWindowDays !== null;
  const timeAvailableDays = windowConfigured ? mission!.decisionWindowDays! : DEFAULT_TIME_WINDOW_DAYS;

  const sensors = await ctx.db
    .query('sensors')
    .withIndex('by_asset', (q) => q.eq('assetId', assetId))
    .collect();
  const observations = await ctx.db
    .query('observations')
    .withIndex('by_asset_observedAt', (q) => q.eq('assetId', assetId))
    .order('desc')
    .collect();
  const estimate = await ctx.db
    .query('estimatedStates')
    .withIndex('by_asset_asOf', (q) => q.eq('assetId', assetId))
    .order('desc')
    .first();
  const predictionDocs = await ctx.db
    .query('predictions')
    .withIndex('by_asset', (q) => q.eq('assetId', assetId))
    .order('desc')
    .take(MAX_PREDICTIONS);
  const latestPrediction = predictionDocs[0] ?? null;

  const windowObservations = observations.filter((o) => o.observedAt >= cutoff);
  const freshChannels = new Set(
    windowObservations
      .filter((o) => o.sensorId)
      .map((o) => sensors.find((s) => s._id === o.sensorId)?.channel)
      .filter((channel): channel is string => Boolean(channel))
  );
  const conflictChannels: string[] = [];
  for (const sensor of sensors) {
    const readings = windowObservations
      .filter((o) => o.sensorId === sensor._id && o.value !== null)
      .map((o) => ({
        group: groupOf(o.provenance),
        value: o.value as number,
        observedAt: o.observedAt,
      }));
    const { conflict } = detectConflicts(readings);
    if (conflict) conflictChannels.push(sensor.channel);
  }

  // Explicit coverage gaps: absence is never rendered as healthy (AEG-REQ-019).
  const informationGaps = [
    ...(estimate?.informationGaps ?? []),
    ...sensors
      .filter((s) => !freshChannels.has(s.channel))
      .map((s) => `Sensor ${s.channel} has no evidence in the ${windowDays}-day window`),
    ...conflictChannels.map((channel) => `Channel ${channel} has unresolved conflicting evidence`),
  ];

  const stateIndicators: Record<string, string> = {};
  for (const channel of freshChannels) {
    const lower = channel.toLowerCase();
    if (lower.includes('vib')) {
      stateIndicators['Est. Vib'] = String(
        windowObservations.find(
          (o) => sensors.find((s) => s._id === o.sensorId)?.channel === channel
        )?.value ?? ''
      );
    }
    if (lower.includes('temp')) {
      stateIndicators['Est. Temp'] = String(
        windowObservations.find(
          (o) => sensors.find((s) => s._id === o.sensorId)?.channel === channel
        )?.value ?? ''
      );
    }
  }

  const currentEstimatedState: EstimatedAssetState = estimate
    ? {
        assetId,
        timestamp: new Date(estimate.asOf).toISOString(),
        condition: estimate.condition,
        health: estimate.condition,
        confidence: confidenceScore(CONFIDENCE_MAP[estimate.confidenceLevel ?? ''] ?? 'Insufficient'),
        evidenceReferences: estimate.contributingEvidenceReferences,
        estimatedDegradation: estimate.estimatedDegradation,
        range:
          estimate.uncertaintyLower !== undefined && estimate.uncertaintyUpper !== undefined
            ? { lowerBound: estimate.uncertaintyLower, upperBound: estimate.uncertaintyUpper }
            : null,
        confidenceLevel: CONFIDENCE_MAP[estimate.confidenceLevel ?? ''] ?? 'Insufficient',
        // AEG-REQ-019: observed unresolved conflicts override any recorded
        // agreement label — same rule the core reliability module applies.
        evidenceAgreement:
          conflictChannels.length > 0
            ? 'Conflicting'
            : AGREEMENT_MAP[estimate.evidenceAgreement ?? ''] ?? 'Insufficient',
        informationGaps,
        trends: {
          primarySignals: [...freshChannels],
          supportingSignals: [],
          neutralSignals: [],
          conflictingSignals: conflictChannels,
        },
        source: 'Aegis state estimator',
        estimatorVersion: estimate.estimatorVersion,
        stateIndicators,
      }
    : {
        assetId,
        timestamp: new Date(now).toISOString(),
        condition: 'Unknown',
        health: 'Unknown',
        confidence: 0,
        evidenceReferences: [],
        estimatedDegradation: 'Unknown',
        range: null,
        confidenceLevel: 'Insufficient',
        evidenceAgreement: conflictChannels.length > 0 ? 'Conflicting' : 'Insufficient',
        informationGaps,
        trends: {
          primarySignals: [...freshChannels],
          supportingSignals: [],
          neutralSignals: [],
          conflictingSignals: conflictChannels,
        },
        source: 'No estimate recorded',
        estimatorVersion: 'none',
        stateIndicators,
      };

  const horizons: HorizonPrediction[] = latestPrediction
    ? latestPrediction.horizons.map((h) => ({
        horizonDays: h.horizonDays,
        forecastTarget: 'estimated degradation',
        centralEstimate: h.centralEstimate,
        range:
          h.lowerBound !== undefined && h.upperBound !== undefined
            ? { lowerBound: h.lowerBound, upperBound: h.upperBound }
            : null,
        predictedCondition: h.predictedCondition,
        trajectory: trajectoryFromHorizons(latestPrediction.horizons),
        confidence: confidenceFromRange(h.lowerBound, h.upperBound),
        uncertaintyDrivers: latestPrediction.uncertaintyDrivers ?? [],
        assumptions: [],
      }))
    : [];

  const currentPrediction: FutureStatePrediction = {
    id: latestPrediction ? String(latestPrediction._id) : 'none',
    assetId,
    forecastOrigin: latestPrediction ? new Date(latestPrediction.createdAt).toISOString() : 'no prediction',
    predictionVersion: latestPrediction?.modelVersion ?? 'none',
    timestamp: latestPrediction ? new Date(latestPrediction.createdAt).toISOString() : 'none',
    horizons,
    evidenceReferences: [],
  };

  return {
    asset,
    mission,
    timeAvailableDays,
    windowConfigured,
    windowDays,
    now,
    estimate,
    predictionDocs,
    observationCountInWindow: windowObservations.length,
    latestObservationAt: observations[0]?.observedAt ?? null,
    freshChannels: [...freshChannels],
    conflictChannels,
    missingChannels: sensors.filter((s) => !freshChannels.has(s.channel)).map((s) => s.channel),
    informationGaps,
    currentEstimatedState,
    currentPrediction,
  };
}

export { confidenceFromRange, trajectoryFromHorizons };
