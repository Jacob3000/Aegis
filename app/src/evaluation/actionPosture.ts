import { PolicyInformationSnapshot } from '../domain/policy';
import { EpistemicReliabilityComponents } from './epistemicReliability';

export const actionPostureVersion = 'actionPosture-v0.1';

export type ActionPostureState = 'Observe' | 'Investigate' | 'Prepare' | 'Act' | 'Escalate';

export interface ActionPostureAnalysis {
    posture: ActionPostureState;
    urgencyIndicator: number; // 0-100
    urgencyBand: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
    epistemicReliability: EpistemicReliabilityComponents;
    isUrgencyEpistemicConflict: boolean;
    conflictDescription?: string;
    actionPostureVersion: string;
    postureJustification: string;
    recommendedPostureFocus: string;
}

/**
 * Derives the Action Posture for Aegis based on Decision Urgency and Epistemic Reliability.
 * 
 * Action Posture represents the analytical stance toward intervention:
 * - Observe: Condition stable, evidence adequate; maintain standard monitoring.
 * - Investigate: Uncertainty or data gaps require targeted information gathering before commitment.
 * - Prepare: Emerging risk with reliable trajectory; stage resources, plan downtime, verify prerequisites.
 * - Act: High urgency with trustworthy evidence; execute physical intervention before window expires.
 * - Escalate: Urgent condition conflicting with untrustworthy evidence; raise decision boundary trade-off.
 */
export function determineActionPosture(
    urgencyIndicator: number,
    epistemicReliability: EpistemicReliabilityComponents,
    snapshot: PolicyInformationSnapshot
): ActionPostureAnalysis {
    let urgencyBand: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' = 'LOW';
    if (urgencyIndicator >= 81) urgencyBand = 'CRITICAL';
    else if (urgencyIndicator >= 61) urgencyBand = 'HIGH';
    else if (urgencyIndicator >= 31) urgencyBand = 'MODERATE';

    const reliabilityLevel = epistemicReliability.reliabilityLevel;
    const isReliable = reliabilityLevel === 'High' || reliabilityLevel === 'Moderate';
    const isUnreliable = reliabilityLevel === 'Low' || reliabilityLevel === 'Insufficient';

    let isUrgencyEpistemicConflict = false;
    let conflictDescription: string | undefined = undefined;

    let posture: ActionPostureState = 'Observe';
    let postureJustification = '';
    let recommendedPostureFocus = '';

    // Core Stage 4E matrix
    if (urgencyBand === 'LOW') {
        if (isReliable) {
            posture = 'Observe';
            postureJustification = `Decision window is ample (${snapshot.decisionSituation.timeAvailableDays}d) and epistemic reliability is ${reliabilityLevel.toLowerCase()} (${epistemicReliability.reliabilityScore}/100). No active intervention required.`;
            recommendedPostureFocus = 'Maintain continuous observation; verify baseline telemetry.';
        } else {
            posture = 'Investigate';
            postureJustification = `Urgency is low (${urgencyIndicator.toFixed(1)}), but epistemic reliability is ${reliabilityLevel.toLowerCase()} due to ${getPrimaryReliabilityDeficit(epistemicReliability)}. Time allows targeted information gathering.`;
            recommendedPostureFocus = 'Schedule non-disruptive inspection or sensor diagnostic to resolve evidence gaps.';
        }
    } else if (urgencyBand === 'MODERATE') {
        if (reliabilityLevel === 'High') {
            posture = 'Prepare';
            postureJustification = `Moderate urgency (${urgencyIndicator.toFixed(1)}) with high epistemic reliability (${epistemicReliability.reliabilityScore}/100) indicates emerging degradation trajectory with trustworthy data.`;
            recommendedPostureFocus = 'Stage intervention resources, verify parts availability, and prepare scheduled maintenance.';
        } else if (reliabilityLevel === 'Moderate') {
            posture = 'Prepare';
            postureJustification = `Moderate urgency with moderate reliability warrants preparatory staging while continuing evidence validation.`;
            recommendedPostureFocus = 'Prepare contingency maintenance plans while verifying sensor trends.';
        } else {
            posture = 'Investigate';
            postureJustification = `Moderate urgency conflicts with poor epistemic reliability (${reliabilityLevel.toLowerCase()}). Rushing to intervene risks unneeded downtime; waiting without investigation risks unmanaged deterioration.`;
            recommendedPostureFocus = 'Prioritize rapid diagnostic or inspection to clarify asset health before decision window closes.';
        }
    } else if (urgencyBand === 'HIGH') {
        if (isReliable) {
            posture = 'Act';
            postureJustification = `High decision urgency (${urgencyIndicator.toFixed(1)}) supported by trustworthy epistemic reliability (${reliabilityLevel.toLowerCase()}, score ${epistemicReliability.reliabilityScore}). Delay risks reaching failure threshold.`;
            recommendedPostureFocus = 'Initiate physical corrective intervention within remaining decision window.';
        } else {
            posture = 'Escalate';
            isUrgencyEpistemicConflict = true;
            conflictDescription = `High decision urgency (${urgencyIndicator.toFixed(1)}) directly conflicts with ${reliabilityLevel.toLowerCase()} epistemic reliability (${epistemicReliability.reliabilityScore}/100). Sparse or conflicting evidence creates high risk of either false alarm or unmitigated failure.`;
            postureJustification = `High urgency conflicts with poor data reliability. Neither pure waiting nor blind intervention is justified without explicit boundary review.`;
            recommendedPostureFocus = 'Escalate to engineering review; prepare reversible operational adjustments (e.g., load curtailment) while obtaining urgent confirmation.';
        }
    } else {
        // CRITICAL
        if (isReliable) {
            posture = 'Act';
            postureJustification = `Critical decision urgency (${urgencyIndicator.toFixed(1)}) with dependable evidence. Failure is imminent within current operating regime. Immediate physical action required.`;
            recommendedPostureFocus = 'Execute emergency or priority maintenance intervention immediately.';
        } else {
            posture = 'Escalate';
            isUrgencyEpistemicConflict = true;
            conflictDescription = `Critical decision urgency (${urgencyIndicator.toFixed(1)}) conflicts with ${reliabilityLevel.toLowerCase()} epistemic reliability (${epistemicReliability.reliabilityScore}/100). Imminent boundary condition under severe epistemic deficit.`;
            postureJustification = `Core Stage 4E conflict: Imminent deadline with deeply uncertain evidence. Direct blind maintenance carries high false-positive penalty, while inaction risks catastrophic asset failure.`;
            recommendedPostureFocus = 'Escalate decision to senior engineering authority; trigger immediate fail-safe operational derating and rapid field confirmation.';
        }
    }

    return {
        posture,
        urgencyIndicator,
        urgencyBand,
        epistemicReliability,
        isUrgencyEpistemicConflict,
        conflictDescription,
        actionPostureVersion,
        postureJustification,
        recommendedPostureFocus
    };
}

function getPrimaryReliabilityDeficit(reliability: EpistemicReliabilityComponents): string {
    const c = reliability.contributors;
    const scores = [
        { name: 'sensor coverage deficit', score: c.sensorCoverageScore },
        { name: 'conflicting evidence', score: c.evidenceAgreementScore },
        { name: 'state estimation uncertainty', score: c.stateUncertaintyScore },
        { name: 'prediction trajectory dispersion', score: c.predictionUncertaintyScore },
        { name: 'prediction instability', score: c.predictionStabilityScore }
    ];
    scores.sort((a, b) => a.score - b.score);
    return scores[0].name;
}
