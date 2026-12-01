import { query } from './_generated/server';
import { v } from 'convex/values';
import { requireAssetAccess } from './auth';
import {
  loadDecisionInputs,
  confidenceFromRange,
  trajectoryFromHorizons,
} from './reasoningInputs';

// Domain core functions — single source of truth for reliability, urgency and
// posture (Stage 3 extraction). No GroundTruth input is available here
// (AEG-ACC-009): everything below derives from operational records only.
import { calculateEpistemicReliability } from '../../../packages/core/src/evaluation/epistemicReliability';
import { calculateResearchUrgency } from '../../../packages/core/src/evaluation/decisionUrgency';
import { determineActionPosture } from '../../../packages/core/src/evaluation/actionPosture';
import type { PolicyInformationSnapshot } from '../../../packages/core/src/domain/policy';

export const diagnostic = query({
  args: {
    assetId: v.id('assets'),
    freshnessDays: v.optional(v.number()),
  },
  handler: async (ctx, { assetId, freshnessDays }) => {
    const { asset } = await requireAssetAccess(ctx, assetId);
    const inputs = await loadDecisionInputs(ctx, assetId, freshnessDays);
    const {
      mission,
      timeAvailableDays,
      windowConfigured,
      windowDays,
      now,
      estimate,
      predictionDocs,
      observationCountInWindow,
      latestObservationAt,
      freshChannels,
      conflictChannels,
      missingChannels,
      informationGaps,
      currentEstimatedState,
      currentPrediction,
    } = inputs;

    const baseSnapshot: PolicyInformationSnapshot = {
      decisionId: `diagnostic-${assetId}`,
      simulationDay: 0,
      scenarioId: 'operational',
      assetId,
      decisionSituation: {
        decisionId: `diagnostic-${assetId}`,
        assetId,
        simulationDay: 0,
        currentEstimatedState,
        currentPrediction,
        mission: {
          name: mission?.name ?? 'Unassigned',
          description: mission?.objective ?? '',
          objectives: {},
        },
        constraints: [],
        timeAvailableDays,
        urgency: 'Moderate',
        informationGaps,
        uncertaintyLevel: currentEstimatedState.confidenceLevel,
        decisionQualityConfiguration: {},
        source: 'Aegis diagnostic workspace',
        availableAlternatives: [],
        analysisResults: [],
        decisionEngineVersion: 'diagnostic-v0.1',
      },
    };

    const reliability = calculateEpistemicReliability(baseSnapshot);
    const urgencyIndicator = calculateResearchUrgency(baseSnapshot);
    const posture = determineActionPosture(urgencyIndicator, reliability, baseSnapshot);

    return {
      asset,
      mission: mission ? { id: mission._id, name: mission.name } : null,
      freshnessDays: windowDays,
      timeWindow: { days: timeAvailableDays, configured: windowConfigured },
      estimate: estimate
        ? {
            asOf: estimate.asOf,
            condition: estimate.condition,
            estimatedDegradation: estimate.estimatedDegradation,
            range: currentEstimatedState.range,
            confidenceLevel: currentEstimatedState.confidenceLevel,
            evidenceAgreement: currentEstimatedState.evidenceAgreement,
            informationGaps,
            estimatorVersion: estimate.estimatorVersion,
            trends: currentEstimatedState.trends,
          }
        : null,
      predictions: predictionDocs.map((prediction) => ({
        id: prediction._id,
        modelVersion: prediction.modelVersion,
        createdAt: prediction.createdAt,
        uncertaintyDrivers: prediction.uncertaintyDrivers ?? [],
        horizons: prediction.horizons.map((h) => ({
          horizonDays: h.horizonDays,
          centralEstimate: h.centralEstimate,
          lowerBound: h.lowerBound ?? null,
          upperBound: h.upperBound ?? null,
          predictedCondition: h.predictedCondition,
          confidence: confidenceFromRange(h.lowerBound, h.upperBound),
          trajectory: trajectoryFromHorizons(prediction.horizons),
        })),
      })),
      evidence: {
        latestObservationAt,
        observationCountInWindow,
        conflictChannels,
        freshChannels,
        missingChannels,
      },
      reliability,
      posture: {
        posture: posture.posture,
        urgencyIndicator: posture.urgencyIndicator,
        urgencyBand: posture.urgencyBand,
        postureJustification: posture.postureJustification,
        recommendedPostureFocus: posture.recommendedPostureFocus,
        isUrgencyEpistemicConflict: posture.isUrgencyEpistemicConflict,
        conflictDescription: posture.conflictDescription ?? null,
        actionPostureVersion: posture.actionPostureVersion,
      },
      versions: {
        epistemicReliabilityVersion: reliability.epistemicReliabilityVersion,
        decisionUrgencyCharacterisation: 'decisionUrgencyCharacterisation-v0.1',
      },
      evaluatedAt: now,
    };
  },
});
