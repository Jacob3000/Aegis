import { DecisionSituation, DecisionAlternative } from './decision';
import { InterventionType } from './intervention';

export interface RequestedUrgencyCondition {
    conditionName: string;
    urgencyBand: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
    targetUrgency: number;
    reliabilityCondition: 'High' | 'Low';
}

export interface PolicyInformationSnapshot {
    decisionId: string;
    simulationDay: number;
    scenarioId: string;
    assetId: string;
    decisionSituation: DecisionSituation; // snapshot of what was known
    controlledUrgency?: number; // Controlled research urgency for matrix experiments (Stage 4E Exp A)
    requestedUrgencyCondition?: RequestedUrgencyCondition; // Controlled experimental condition
}

export interface PolicyRecommendation {
    policyId: string;
    policyVersion: string;
    selectedAlternativeId: string | undefined;
    actionType: InterventionType;
    reason: string;
}

export interface DecisionPolicy {
    id: string;
    version: string;
    evaluate(snapshot: PolicyInformationSnapshot): PolicyRecommendation;
}

export interface ComparativeExperimentRun {
    experimentId: string;
    experimentGroupId: string; // Groups runs across different policies for the same scenario+seed
    scenarioId: string;
    scenarioVersion: string;
    seed: string;
    
    policyId: string;
    policyVersion: string;
    
    simulationVersion: string;
    estimatorVersion: string;
    predictorVersion: string;
    decisionEngineVersion: string;
    interventionVersion: string;
    outcomeEvaluationVersion: string;
    comparativeDecisionEvaluationVersion: string;
    
    // Captured execution info
    decisionTimeSnapshot?: PolicyInformationSnapshot;
    recommendation?: PolicyRecommendation;
    
    // Intervention sequence
    interventionDay?: number;
    interventionType?: string;
    
    // Timing
    firstDecisionDay?: number;
    decisionWindow?: number;
    failureDay?: number; // Actual failure observed
    interventionLeadTime?: number;
    
    // Evaluation results (will be merged from OutcomeRecord)
    outcomeId?: string;
    classification?: string;
    metrics?: {
        initialDegradation: number;
        finalDegradation: number;
        peakDegradation: number;
        isFailed: boolean;
        operationalDays: number;
        unavailableDays: number;
        maintenanceDowntime: number;
        
        simulatedInterventionEffect: number;
        continuityConsequence: number;
        counterfactualFailed: boolean;
        counterfactualFinalDegradation: number;
    };

    // Additional metrics for Stage 4C.1
    actionDistribution?: Record<string, number>;
    decisionUrgencyIndicator?: number;
    controlledUrgency?: number;
    requestedUrgencyCondition?: RequestedUrgencyCondition;
    decisionCount?: number;
    interventionCount?: number;
    rationaleTrace?: any;
    firstDecisionType?: string;
    firstInterventionDay?: number;
    firstInterventionType?: string;
    numberOfInformationRequests?: number;
    numberOfInspections?: number;
    numberOfMaintenanceInterventions?: number;

    // Additional metrics for Stage 4E
    actionPosture?: string | null;
    diagnosticActionPosture?: string | null;
    decisionActionPosture?: string | null;
    epistemicReliabilityLevel?: string | null;
    epistemicReliabilityScore?: number | null;
    isUrgencyEpistemicConflict?: boolean | null;
    diagnosticConflict?: boolean | null;
    decisionConflict?: boolean | null;
    urgencyEpistemicEvaluationVersion?: string | null;
    epistemicReliabilityVersion?: string | null;
    actionPostureVersion?: string | null;

    // Condition Integrity metrics
    requestedReliabilityCondition?: 'High' | 'Low' | string;
    actualEpistemicReliabilityScore?: number;
    actualEpistemicReliabilityBand?: string;
    isReliabilityConditionMet?: boolean;
}
