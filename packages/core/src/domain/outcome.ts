export interface SimulatedOutcomeMetrics {
    initialDegradation: number;
    finalDegradation: number;
    degradationChange: number;
    peakDegradation: number;
    
    failureOccurred: boolean;
    failureDay: number | null;
    
    operationalDays: number;
    unavailableDays: number;
    maintenanceDowntime: number;
    availabilityRatio: number;
}

export interface OutcomeSnapshot {
    day: number;
    degradation: number;
    stage: string;
    isFailed: boolean;
}

export interface InterventionOutcome {
    interventionId: string;
    type: string;
    durationDays: number;
    startDay: number;
    endDay: number | null;
    status: string;
}

export type OutcomeClassification = 'Improved' | 'Stable' | 'Deteriorated' | 'Failed' | 'Insufficient Follow-up' | 'Attribution Ambiguous';

export interface OutcomeRecord {
    outcomeId: string;
    decisionId: string | undefined;
    interventionId: string;
    assetId: string;
    
    startSimulationDay: number;
    evaluationEndSimulationDay: number;
    
    outcomeStatus: 'Evaluated' | 'Insufficient Follow-up';
    classification: OutcomeClassification;
    
    initialStateSnapshot: OutcomeSnapshot;
    finalStateSnapshot: OutcomeSnapshot | null;
    
    metrics: SimulatedOutcomeMetrics | null;
    
    counterfactualMetrics?: SimulatedOutcomeMetrics | null;
    simulatedInterventionEffect?: {
        degradationDifference: number;
        downtimeDifference: number;
        failureAvoided: boolean;
    };
    
    interventionsDuringWindow: InterventionOutcome[];
    
    evaluationNotes: string[];
    evaluationVersion: string;
}
