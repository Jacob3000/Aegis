import { DecisionPolicy, PolicyInformationSnapshot, PolicyRecommendation } from '../../domain/policy';
import { InterventionType } from '../../domain/intervention';
import { calculateResearchUrgency } from '../decisionUrgency';
import { calculateEpistemicReliability, epistemicReliabilityVersion, EpistemicReliabilityComponents } from '../epistemicReliability';
import { determineActionPosture, actionPostureVersion, ActionPostureAnalysis } from '../actionPosture';
import { AegisStage4DPolicy, aegisStage4DPolicyVersion } from './aegisStage4D';

export { AegisStage4DPolicy, aegisStage4DPolicyVersion };

export interface AdaptiveConfig {
    useContextualInfoValue?: boolean;
    useEpistemicReliability?: boolean; // backwards-compatible flag: false => urgency-only
    epistemicAnalysis?: boolean;
    epistemicDecisionModulation?: boolean;
    actionPosture?: boolean;
    policyMode?: 'stage4d' | 'urgency-only' | 'full-4e';
}

export const adaptiveWeightingVersion = 'adaptiveWeighting-v0.1';
export const contextualInformationValueVersion = 'contextualInformationValue-v0.1';
export const epistemicReliabilityVersionExport = epistemicReliabilityVersion;
export const actionPostureVersionExport = actionPostureVersion;
export const urgencyEpistemicEvaluationVersion = 'urgencyEpistemicEvaluation-v0.1';
export const aegisAdaptivePolicyVersion = 'aegis-adaptive-v0.1';
export const aegisAdaptiveUrgencyOnlyPolicyVersion = 'aegis-adaptive-urgency-only-v0.1';

export class AegisAdaptivePolicy implements DecisionPolicy {
    id: string;
    version: string;
    private config: {
        useContextualInfoValue: boolean;
        epistemicAnalysis: boolean;
        epistemicDecisionModulation: boolean;
        actionPosture: boolean;
    };
    
    constructor(config?: AdaptiveConfig) {
        const useContextualInfoValue = config?.useContextualInfoValue !== false;

        let epistemicAnalysis = true;
        let epistemicDecisionModulation = true;
        let actionPosture = true;

        if (
            config?.policyMode === 'stage4d' ||
            (config?.epistemicAnalysis === false && config?.epistemicDecisionModulation === false && config?.actionPosture === false)
        ) {
            epistemicAnalysis = false;
            epistemicDecisionModulation = false;
            actionPosture = false;
            this.id = 'aegis-stage4d-v0.1';
            this.version = aegisStage4DPolicyVersion;
        } else if (
            config?.policyMode === 'urgency-only' ||
            config?.useEpistemicReliability === false ||
            config?.epistemicDecisionModulation === false
        ) {
            epistemicAnalysis = config?.epistemicAnalysis !== false;
            epistemicDecisionModulation = false;
            actionPosture = config?.actionPosture !== false;
            this.id = 'aegis-adaptive-urgency-only-v0.1';
            this.version = aegisAdaptiveUrgencyOnlyPolicyVersion;
        } else if (!useContextualInfoValue) {
            this.id = 'aegis-adaptive-no-civ-v0.1';
            this.version = aegisAdaptivePolicyVersion;
        } else {
            this.id = 'aegis-adaptive-v0.1';
            this.version = aegisAdaptivePolicyVersion;
        }

        this.config = {
            useContextualInfoValue,
            epistemicAnalysis,
            epistemicDecisionModulation,
            actionPosture
        };
    }

    evaluate(snapshot: PolicyInformationSnapshot): PolicyRecommendation {
        const situation = snapshot.decisionSituation;
        
        // 1. Calculate urgency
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
        
        // 3. Contextual Info Value
        let civ = 1.0;
        if (this.config.useContextualInfoValue) {
            civ = this.calculateContextualInfoValue(snapshot);
        }

        // 4. Calculate Epistemic Reliability and Action Posture if enabled
        let epistemicReliability: EpistemicReliabilityComponents | null = null;
        let actionPosture: ActionPostureAnalysis | null = null;
        let diagnosticActionPosture: string | null = null;
        let diagnosticConflict: boolean | null = null;

        if (this.config.epistemicAnalysis) {
            epistemicReliability = calculateEpistemicReliability(snapshot);
            if (this.config.actionPosture) {
                actionPosture = determineActionPosture(urgencyIndicator, epistemicReliability, snapshot);
                diagnosticActionPosture = actionPosture.posture;
                diagnosticConflict = actionPosture.isUrgencyEpistemicConflict;
            }
        }
        
        // 5. Transform weights based on urgency band & (if enabled) epistemic reliability
        const transformedWeights: Record<string, number> = { ...baselineWeights };

        const multiplyWeight = (keys: string[], factor: number) => {
            for (const k of keys) {
                if (transformedWeights[k] !== undefined) {
                    transformedWeights[k] *= factor;
                }
            }
        };

        let decisionActionPosture: string | null = null;
        let decisionConflict: boolean | null = null;
        let isUrgencyEpistemicConflict: boolean | null = null;

        if (this.config.epistemicDecisionModulation && actionPosture) {
            // Full Stage 4E: Epistemic Reliability and Action Posture modulate decision weights
            decisionActionPosture = actionPosture.posture;
            decisionConflict = actionPosture.isUrgencyEpistemicConflict;
            isUrgencyEpistemicConflict = actionPosture.isUrgencyEpistemicConflict;

            if (actionPosture.isUrgencyEpistemicConflict) {
                multiplyWeight(['Safety', 'Safety / Risk'], 1.4);
                multiplyWeight(['Continuity', 'Operational Continuity'], 1.3);
                multiplyWeight(['Information Sufficiency'], 1.2 * civ);
                multiplyWeight(['Reversibility'], 1.8);
                multiplyWeight(['Uncertainty'], 1.6);
                multiplyWeight(['Cost', 'Lifecycle Cost'], 0.8);
                multiplyWeight(['Time'], 1.2);
            } else if (actionPosture.posture === 'Investigate') {
                multiplyWeight(['Information Sufficiency'], 1.5 * civ);
                multiplyWeight(['Reversibility'], 1.4);
                multiplyWeight(['Uncertainty'], 1.3);
                multiplyWeight(['Safety', 'Safety / Risk'], 1.1);
                multiplyWeight(['Continuity', 'Operational Continuity'], 1.1);
                multiplyWeight(['Cost', 'Lifecycle Cost'], 0.9);
            } else if (actionPosture.posture === 'Prepare') {
                multiplyWeight(['Safety', 'Safety / Risk'], 1.3);
                multiplyWeight(['Continuity', 'Operational Continuity'], 1.3);
                multiplyWeight(['Time'], 1.2);
                multiplyWeight(['Information Sufficiency'], 0.9 * civ);
                multiplyWeight(['Reversibility'], 1.1);
                multiplyWeight(['Cost', 'Lifecycle Cost'], 0.9);
            } else {
                // Observe / Act: Standard Urgency Band transformation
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
            }
        } else {
            // Stage 4D or Urgency-Only: Epistemic modulation disabled
            if (this.config.epistemicAnalysis) {
                // Urgency-Only Ablation: Epistemic analysis exists diagnostically, but decision posture is null
                decisionActionPosture = null;
                decisionConflict = false;
                isUrgencyEpistemicConflict = false;
            } else {
                // Stage 4D: Epistemic reliability does not exist
                decisionActionPosture = null;
                decisionConflict = null;
                isUrgencyEpistemicConflict = null;
            }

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
        }
        
        // 6. Normalize weights (prevent negative)
        let totalWeight = 0;
        for (const key of Object.keys(transformedWeights)) {
            transformedWeights[key] = Math.max(0, transformedWeights[key]);
            totalWeight += transformedWeights[key];
        }
        
        const normalizedWeights: Record<string, number> = {};
        for (const key of Object.keys(transformedWeights)) {
            normalizedWeights[key] = totalWeight > 0 ? transformedWeights[key] / totalWeight : 0;
        }
        
        // 7. Re-score alternatives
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
        
        const rationaleTrace = {
            requestedUrgencyCondition: snapshot.requestedUrgencyCondition,
            controlledUrgency: snapshot.controlledUrgency,
            resultingUrgency: urgencyIndicator,
            resultingUrgencyBand: urgencyBand,
            urgencyIndicator,
            urgencyBand,
            contextualInformationValue: civ,
            epistemicReliability,
            actionPosture: decisionActionPosture,
            diagnosticActionPosture,
            decisionActionPosture,
            isUrgencyEpistemicConflict,
            diagnosticConflict,
            decisionConflict,
            conflictDescription: actionPosture?.conflictDescription ?? null,
            baselineWeights,
            transformedWeights,
            normalizedWeights,
            alternativeId: bestAlternativeId,
            aggregateScore: bestScore,
            originalSelectedAlternativeId: situation.leadingAlternativeId,
            adaptiveWeightingVersion,
            contextualInformationValueVersion,
            epistemicReliabilityVersion: this.config.epistemicAnalysis ? epistemicReliabilityVersion : null,
            actionPostureVersion: this.config.actionPosture ? actionPostureVersion : null,
            urgencyEpistemicEvaluationVersion: this.config.epistemicDecisionModulation ? urgencyEpistemicEvaluationVersion : null
        };
        
        let reason = '';
        if (this.id === 'aegis-stage4d-v0.1') {
            reason = `Adaptive Aegis Stage 4D selected ${bestAlternativeId || 'Monitor'} under [${urgencyBand}] urgency.`;
        } else if (this.id === 'aegis-adaptive-urgency-only-v0.1') {
            reason = `Urgency-Only Aegis selected ${bestAlternativeId || 'Monitor'} under [${urgencyBand}] urgency (diagnostic posture: [${diagnosticActionPosture || 'None'}], decision modulation disabled).`;
        } else {
            reason = `Adaptive Aegis selected ${bestAlternativeId || 'Monitor'} under [${decisionActionPosture || 'Observe'}] posture (${urgencyBand} urgency, ${epistemicReliability?.reliabilityLevel || 'N/A'} reliability).`;
        }

        return {
            policyId: this.id,
            policyVersion: this.version,
            selectedAlternativeId: bestAlternativeId,
            actionType: selectedActionType,
            reason,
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

export class AegisAdaptiveUrgencyOnlyPolicy extends AegisAdaptivePolicy {
    constructor(config?: Omit<AdaptiveConfig, 'epistemicDecisionModulation'>) {
        super({ ...config, epistemicDecisionModulation: false });
    }
}
