import { ComparativeExperimentRun } from '../domain/policy';

export interface ConditionSummaryItem {
    name: string;
    urgencyBand: string;
    targetUrgency: number;
    requestedReliability: string;
    actualBand: string;
    avgScore: number;
    total: number;
    metCount: number;
    isFullyAchieved: boolean;
}

export interface ConditionIntegrityReport {
    matrixRuns: ComparativeExperimentRun[];
    verifiedRuns: ComparativeExperimentRun[];
    integrityPassRate: number;
    highReq: ComparativeExperimentRun[];
    highMet: ComparativeExperimentRun[];
    lowReq: ComparativeExperimentRun[];
    lowMet: ComparativeExperimentRun[];
    divergentRunsCount: number;
    conditionIntegritySummary: ConditionSummaryItem[];
}

export const EXPERIMENT_A_CONDITION_NAMES = [
    'LowUrgency-HighReliability',
    'LowUrgency-LowReliability',
    'ModerateUrgency-HighReliability',
    'ModerateUrgency-LowReliability',
    'HighUrgency-HighReliability',
    'HighUrgency-LowReliability',
    'CriticalUrgency-HighReliability',
    'CriticalUrgency-LowReliability'
];

/**
 * Calculates condition integrity metrics for Experiment A.
 * Correctly accounts for Stage 4D baseline runs having null epistemic reliability
 * so that:
 * 1. High and Low reliability condition verification counts match achieved condition integrity (e.g. 60/60).
 * 2. Average epistemic reliability score is averaged over runs that actually compute epistemic reliability (e.g. 88 and 52), rather than zero-diluting with Stage 4D nulls.
 */
export function calculateConditionIntegrity(runs: ComparativeExperimentRun[]): ConditionIntegrityReport {
    const matrixRuns = runs.filter(r => r.requestedReliabilityCondition !== undefined);
    const verifiedRuns = matrixRuns.filter(r => r.isReliabilityConditionMet);
    const integrityPassRate = matrixRuns.length > 0 
        ? (verifiedRuns.length / matrixRuns.length) * 100 
        : 100;
        
    const highReq = matrixRuns.filter(r => r.requestedReliabilityCondition === 'High');
    const highMet = highReq.filter(r => r.isReliabilityConditionMet);
    const lowReq = matrixRuns.filter(r => r.requestedReliabilityCondition === 'Low');
    const lowMet = lowReq.filter(r => r.isReliabilityConditionMet);
    const divergentRunsCount = matrixRuns.length - verifiedRuns.length;

    const conditionIntegritySummary: ConditionSummaryItem[] = EXPERIMENT_A_CONDITION_NAMES.map((cName): ConditionSummaryItem | null => {
        const cRuns = matrixRuns.filter(r => r.requestedUrgencyCondition?.conditionName === cName);
        if (cRuns.length === 0) return null;
        const first = cRuns[0];
        const reqRel = first.requestedReliabilityCondition || first.requestedUrgencyCondition?.reliabilityCondition || 'N/A';
        const urgencyBand = first.requestedUrgencyCondition?.urgencyBand || 'LOW';
        const targetUrgency = first.controlledUrgency ?? first.decisionUrgencyIndicator ?? 0;
        const metCount = cRuns.filter(r => r.isReliabilityConditionMet).length;

        // Scored runs: exclude policies such as Stage 4D baseline where epistemic reliability is null
        const scoredRuns = cRuns.filter(r => 
            (r.actualEpistemicReliabilityScore !== null && r.actualEpistemicReliabilityScore !== undefined) ||
            (r.epistemicReliabilityScore !== null && r.epistemicReliabilityScore !== undefined)
        );

        const avgScore = scoredRuns.length > 0
            ? scoredRuns.reduce((acc, r) => acc + (r.actualEpistemicReliabilityScore ?? r.epistemicReliabilityScore ?? 0), 0) / scoredRuns.length
            : 0;

        const actualBand = scoredRuns[0]?.actualEpistemicReliabilityBand 
            || scoredRuns[0]?.epistemicReliabilityLevel 
            || first.actualEpistemicReliabilityBand 
            || first.epistemicReliabilityLevel 
            || 'N/A';

        return {
            name: cName,
            urgencyBand,
            targetUrgency,
            requestedReliability: reqRel,
            actualBand,
            avgScore,
            total: cRuns.length,
            metCount,
            isFullyAchieved: metCount === cRuns.length
        };
    }).filter((c): c is ConditionSummaryItem => c !== null);

    return {
        matrixRuns,
        verifiedRuns,
        integrityPassRate,
        highReq,
        highMet,
        lowReq,
        lowMet,
        divergentRunsCount,
        conditionIntegritySummary
    };
}
