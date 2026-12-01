import { EstimatedAssetState, FutureStatePrediction } from './models';
import { DecisionRecord } from './decision';
import { GroundTruth } from '../simulation/models';

export interface OutcomeSnapshot {
    day: number;
    degradation: number;
    stage: string;
    isFailed: boolean;
}

export interface DegradationResponse {
    threshold: number;
    groundTruthCrossingDay: number | null;
    estimatedCrossingDay: number | null;
    responseDelay: number | null;
    falsePositive: boolean;
    missedDetection: boolean;
}

export interface StateEvaluation {
    day: number;
    estimatedDegradation: number;
    trueDegradation: number;
    absoluteError: number;
    signedError: number;
    estimatedCondition: string;
    trueCondition: string;
    classificationMatch: boolean;
}

export interface PredictionEvaluation {
    predictionId: string;
    forecastOrigin: number;
    forecastTarget: number;
    horizonDays: number;
    centralEstimate: number;
    actualValue: number;
    absoluteError: number;
    signedError: number;
    lowerBound: number;
    upperBound: number;
    intervalWidth: number;
    isCovered: boolean;
    confidence: string;
    status: 'Evaluated' | 'Insufficient Follow-up';
}

export interface DecisionEvaluation {
    recordId: string;
    decisionDay: number;
    selectedAlternativeId: string | undefined;
    aegisLeadingAlternativeId: string | undefined;
    humanAegisAgreement: boolean;
    humanAegisDivergence: boolean;
    outcomes: {
        horizonDays: number;
        outcomeDay: number;
        actualState: OutcomeSnapshot;
        status: 'Evaluated' | 'Insufficient Follow-up';
    }[];
}

export interface PredictionMetrics {
    mae: number;
    bias: number;
    maxError: number;
    intervalCoverage: number;
    meanIntervalWidth: number;
    validPredictions: number;
    medianError?: number;
}

export interface EvaluationResult {
    stateEvaluations: StateEvaluation[];
    predictionEvaluations: PredictionEvaluation[];
    decisionEvaluations: DecisionEvaluation[];
    
    metrics: {
        state: {
            mae: number;
            bias: number;
            maxError: number;
            classificationAccuracy: number;
            coverage: number;
            validSamples: number;
            missingSamples: number;
            medianError?: number;
            degradationResponses?: DegradationResponse[];
        };
        prediction: {
            overall: PredictionMetrics;
            byHorizon: {
                [horizon: number]: PredictionMetrics;
            };
            byConfidence: {
                [confidence: string]: PredictionMetrics;
            }
        };
        decision: {
            totalDecisions: number;
            agreementCount: number;
            divergenceCount: number;
            decidedCount: number;
            deferredCount: number;
            infoRequestCount: number;
            insufficientFollowUpCount: number;
        };
    };
}

export interface EvaluationRun {
    evaluationId: string;
    assetId: string;
    evaluationTime: string;
    simulationStartDay: number;
    simulationEndDay: number;
    evaluatorVersion: string;
    estimationVersion: string;
    predictionVersion: string;
    decisionEngineVersion: string;
    numberOfObservations: number;
    numberOfPredictions: number;
    numberOfDecisions: number;
    results: EvaluationResult;
}
