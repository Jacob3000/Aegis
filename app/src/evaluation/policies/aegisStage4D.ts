import { DecisionPolicy, PolicyInformationSnapshot, PolicyRecommendation } from '../../domain/policy';
import { InterventionType } from '../../domain/intervention';
import { calculateResearchUrgency } from '../decisionUrgency';

export const aegisStage4DPolicyVersion = 'aegis-stage4d-v0.1';
export const stage4DUrgencyWeightingVersion = 'stage4d-urgencyWeighting-v0.1';

/**
 * True Stage 4D Baseline Policy.
 * 
 * Represents the pre-Stage-4E architecture:
 * - Uses research urgency.
 * - Uses the Stage 4D urgency-based weight transformation.
 * - Uses Contextual Information Value (CIV) exactly as in Stage 4D.
 * - Does NOT calculate epistemic reliability.
 * - Does NOT derive Stage 4E Action Posture.
 * - Does NOT derive urgency-epistemic conflict.
 * - Reports null for all Stage 4E epistemic and posture fields.
 */
export class AegisStage4DPolicy implements DecisionPolicy {
    id = 'aegis-stage4d-v0.1';
    version = aegisStage4DPolicyVersion;
    private config: { useContextualInfoValue: boolean };

    constructor(config?: { useContextualInfoValue?: boolean }) {
        this.config = {
            useContextualInfoValue: config?.useContextualInfoValue !== false
        };
    }

    evaluate(snapshot: PolicyInformationSnapshot): PolicyRecommendation {
        const situation = snapshot.decisionSituation;

        // 1. Calculate research urgency
        const urgencyIndicator = calculateResearchUrgency(snapshot);
        let urgencyBand: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL' = 'LOW';
        if (urgencyIndicator >= 81) urgencyBand = 'CRITICAL';
        else if (urgencyIndicator >= 61) urgencyBand = 'HIGH';
        else if (urgencyIndicator >= 31) urgencyBand = 'MODERATE';

        // 2. Extract Baseline weights
        const baselineWeights: Record<string, number> = {};
        if (situation.analysisResults.length > 0) {
            const dims = situation.analysisResults[0].dimensions;
            for (const key of Object.keys(dims)) {
                baselineWeights[dims[key].name] = dims[key].weight;
            }
        }

        // 3. Contextual Information Value (CIV)
        let civ = 1.0;
        if (this.config.useContextualInfoValue) {
            civ = this.calculateContextualInfoValue(snapshot);
        }

        // 4. Transform weights based ONLY on urgency band (Stage 4D)
        const transformedWeights: Record<string, number> = { ...baselineWeights };

        const multiplyWeight = (keys: string[], factor: number) => {
            for (const k of keys) {
                if (transformedWeights[k] !== undefined) {
                    transformedWeights[k] *= factor;
                }
            }
        };

        if (urgencyBand === 'MODERATE') {
            multiplyWeight(['Safety', 'Safety / Risk'], 1.2);
            multiplyWeight(['Continuity', 'Operational Continuity'], 1.2);
            multiplyWeight(['Information Sufficiency'], 0.8 * civ);
            multiplyWeight(['Cost', 'Lifecycle Cost'], 0.9);
        } else if (urgencyBand === 'HIGH') {
            multiplyWeight(['Safety', 'Safety / Risk'], 1.5);
            multiplyWeight(['Continuity', 'Operational Continuity'], 1.5);
            multiplyWeight(['Time'], 1.5);
            multiplyWeight(['Information Sufficiency'], 0.5 * civ);
            multiplyWeight(['Cost', 'Lifecycle Cost'], 0.7);
            multiplyWeight(['Reversibility'], 0.8);
        } else if (urgencyBand === 'CRITICAL') {
            multiplyWeight(['Safety', 'Safety / Risk'], 2.0);
            multiplyWeight(['Continuity', 'Operational Continuity'], 2.0);
            multiplyWeight(['Time'], 2.0);
            multiplyWeight(['Information Sufficiency'], 0.2 * civ);
            multiplyWeight(['Cost', 'Lifecycle Cost'], 0.5);
            multiplyWeight(['Reversibility'], 0.5);
        }

        // 5. Normalize weights
        let totalWeight = 0;
        for (const key of Object.keys(transformedWeights)) {
            transformedWeights[key] = Math.max(0, transformedWeights[key]);
            totalWeight += transformedWeights[key];
        }

        const normalizedWeights: Record<string, number> = {};
        for (const key of Object.keys(transformedWeights)) {
            normalizedWeights[key] = totalWeight > 0 ? transformedWeights[key] / totalWeight : 0;
        }

        // 6. Re-score alternatives
        let bestAlternativeId: string | undefined = undefined;
        let bestScore = -1;
        let selectedActionType: InterventionType = 'Monitor';

        const rescoredAlternatives = situation.analysisResults.map(analysis => {
            if (!analysis.isFeasible) return { ...analysis, newScore: -1 };

            let newScore = 0;
            for (const key of Object.keys(analysis.dimensions)) {
                const dim = analysis.dimensions[key];
                const nw = normalizedWeights[dim.name] || 0;
                newScore += dim.score * nw;
            }

            return { ...analysis, newScore };
        });

        for (const r of rescoredAlternatives) {
            if (r.isFeasible && r.newScore > bestScore) {
                bestScore = r.newScore;
                bestAlternativeId = r.alternativeId;
            }
        }

        if (bestAlternativeId) {
            const alt = situation.availableAlternatives.find(a => a.id === bestAlternativeId);
            if (alt) selectedActionType = alt.actionType as InterventionType;
        }

        // 7. Rationale Trace explicitly setting Stage 4E fields to null
        const rationaleTrace = {
            requestedUrgencyCondition: snapshot.requestedUrgencyCondition,
            controlledUrgency: snapshot.controlledUrgency,
            resultingUrgency: urgencyIndicator,
            resultingUrgencyBand: urgencyBand,
            urgencyIndicator,
            urgencyBand,
            contextualInformationValue: civ,
            // Explicitly null for Stage 4D:
            epistemicReliability: null,
            actionPosture: null,
            diagnosticActionPosture: null,
            decisionActionPosture: null,
            isUrgencyEpistemicConflict: null,
            diagnosticConflict: null,
            decisionConflict: null,
            conflictDescription: null,
            baselineWeights,
            transformedWeights,
            normalizedWeights,
            alternativeId: bestAlternativeId,
            aggregateScore: bestScore,
            originalSelectedAlternativeId: situation.leadingAlternativeId,
            stage4DUrgencyWeightingVersion,
            contextualInformationValueVersion: 'contextualInformationValue-v0.1',
            epistemicReliabilityVersion: null,
            actionPostureVersion: null,
            urgencyEpistemicEvaluationVersion: null
        };

        return {
            policyId: this.id,
            policyVersion: this.version,
            selectedAlternativeId: bestAlternativeId,
            actionType: selectedActionType,
            reason: `Aegis Stage 4D selected ${bestAlternativeId || 'Monitor'} under [${urgencyBand}] urgency.`,
            rationaleTrace
        } as PolicyRecommendation & { rationaleTrace?: any };
    }

    private calculateContextualInfoValue(snapshot: PolicyInformationSnapshot): number {
        const sit = snapshot.decisionSituation;
        const timeAvailable = sit.timeAvailableDays;

        let velocity = 0;
        const currentEst = sit.currentEstimatedState.estimatedDegradation;
        if (sit.currentPrediction && sit.currentPrediction.horizons.length > 0) {
            const h14 = sit.currentPrediction.horizons.find(h => h.horizonDays === 14);
            if (h14) {
                velocity = (typeof h14.centralEstimate === 'number' ? h14.centralEstimate : 0) - (typeof currentEst === 'number' ? currentEst : 0.5);
            }
        }

        let civ = 1.0;

        if (sit.uncertaintyLevel === 'High') civ *= 1.5;
        if (sit.uncertaintyLevel === 'Low') civ *= 0.8;

        if (timeAvailable < 7) civ *= 0.5;
        else if (timeAvailable < 14) civ *= 0.8;

        if (velocity > 0.1) civ *= 0.6;

        return Math.max(0.1, Math.min(2.0, civ));
    }
}
