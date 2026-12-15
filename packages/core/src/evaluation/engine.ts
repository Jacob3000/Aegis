import { EstimatedAssetState, FutureStatePrediction } from '../domain/models';
import { DecisionRecord } from '../domain/decision';
import { GroundTruth } from '../simulation/models';
import {
  EvaluationRun,
  EvaluationResult,
  StateEvaluation,
  PredictionEvaluation,
  DecisionEvaluation,
  PredictionMetrics
} from '../domain/evaluation';

export class EvaluationEngine {
  public evaluate(
    assetId: string,
    groundTruth: GroundTruth[],
    stateEstimates: EstimatedAssetState[],
    predictions: FutureStatePrediction[],
    decisions: DecisionRecord[]
  ): EvaluationRun {
    
    const stateEvals = this.evaluateStates(groundTruth, stateEstimates);
    const predEvals = this.evaluatePredictions(groundTruth, predictions);
    const decisionEvals = this.evaluateDecisions(groundTruth, decisions);
    
    const stateMetrics = this.calculateStateMetrics(stateEvals);
    stateMetrics.degradationResponses = this.calculateDegradationResponses(groundTruth, stateEstimates);
    const predMetricsOverall = this.calculatePredictionMetrics(predEvals);
    const predMetricsByHorizon = this.calculatePredictionMetricsByHorizon(predEvals);
    const predMetricsByConfidence = this.calculatePredictionMetricsByConfidence(predEvals);
    const decisionMetrics = this.calculateDecisionMetrics(decisionEvals);

    const result: EvaluationResult = {
      stateEvaluations: stateEvals,
      predictionEvaluations: predEvals,
      decisionEvaluations: decisionEvals,
      metrics: {
        state: stateMetrics,
        prediction: {
          overall: predMetricsOverall,
          byHorizon: predMetricsByHorizon,
          byConfidence: predMetricsByConfidence
        },
        decision: decisionMetrics
      }
    };

    const maxDay = groundTruth.length > 0 ? groundTruth[groundTruth.length - 1].day : 0;
    const startDay = groundTruth.length > 0 ? groundTruth[0].day : 0;
    
    return {
      evaluationId: `eval-${assetId}-d${startDay}-${maxDay}`,
      assetId,
      evaluationTime: new Date().toISOString(),
      simulationStartDay: startDay,
      simulationEndDay: maxDay,
      evaluatorVersion: 'evaluator-v0.1',
      estimationVersion: 'baseline-v0.1',
      predictionVersion: 'baseline-v0.1',
      decisionEngineVersion: 'baseline-v0.1',
      numberOfObservations: groundTruth.length,
      numberOfPredictions: predictions.length,
      numberOfDecisions: decisions.length,
      results: result
    };
  }
  
  private evaluateStates(gt: GroundTruth[], states: EstimatedAssetState[]): StateEvaluation[] {
    const evals: StateEvaluation[] = [];
    for (const state of states) {
      // EstimatedAssetState has no `day` field; the estimator records the day in
      // its `timestamp` ("Day N"). Fall back to that so state metrics are real.
      const explicitDay = (state as { day?: number }).day;
      const timestampDay = Number(state.timestamp?.match(/Day (\d+)/)?.[1]);
      const stateDay = explicitDay ?? (Number.isFinite(timestampDay) ? timestampDay : undefined);
      if (stateDay === undefined) continue;
      const actual = gt.find(g => g.day === stateDay);
      if (actual) {
        const estimated = state.estimatedDegradation as number;
        const error = estimated - actual.degradation;
        let estimatedCondition = 'Healthy';
        if (estimated >= 0.85) estimatedCondition = 'Critical';
        else if (estimated >= 0.65) estimatedCondition = 'Severe degradation';
        else if (estimated >= 0.40) estimatedCondition = 'Moderate degradation';
        else if (estimated >= 0.20) estimatedCondition = 'Early degradation';
        
        evals.push({
          day: stateDay,
          estimatedDegradation: (state.estimatedDegradation as number) || 0,
          trueDegradation: actual.degradation,
          absoluteError: Math.abs(error),
          signedError: error,
          estimatedCondition,
          trueCondition: actual.stage,
          classificationMatch: estimatedCondition === actual.stage
        });
      }
    }
    return evals;
  }
  
  private evaluatePredictions(gt: GroundTruth[], predictions: FutureStatePrediction[]): PredictionEvaluation[] {
    const evals: PredictionEvaluation[] = [];
    for (const p of predictions) {
      // Forecast origin is extracted from p.forecastOrigin string (e.g. "Day 40") or use p.timestamp roughly.
      // Wait, in provider it's set as `forecastOrigin: \`Day \${startDay}\``
      const originMatch = p.forecastOrigin.match(/Day (\d+)/);
      const originDay = originMatch ? parseInt(originMatch[1], 10) : 0;
      
      for (const h of p.horizons) {
        const targetDay = originDay + h.horizonDays;
        const actual = gt.find(g => g.day === targetDay);
        
        if (actual) {
           const error = (h.centralEstimate as number) - actual.degradation;
           const isCovered = h.range ? (actual.degradation >= h.range.lowerBound && actual.degradation <= h.range.upperBound) : false;
           evals.push({
             predictionId: p.id,
             forecastOrigin: originDay,
             forecastTarget: targetDay,
             horizonDays: h.horizonDays,
             centralEstimate: h.centralEstimate as number,
             actualValue: actual.degradation,
             absoluteError: Math.abs(error),
             signedError: error,
             lowerBound: h.range ? h.range.lowerBound : 0,
             upperBound: h.range ? h.range.upperBound : 0,
             intervalWidth: h.range ? (h.range.upperBound - h.range.lowerBound) : 0,
             isCovered,
             confidence: h.confidence,
             status: 'Evaluated'
           });
        } else {
           evals.push({
             predictionId: p.id,
             forecastOrigin: originDay,
             forecastTarget: targetDay,
             horizonDays: h.horizonDays,
             centralEstimate: h.centralEstimate as number,
             actualValue: 0,
             absoluteError: 0,
             signedError: 0,
             lowerBound: h.range ? h.range.lowerBound : 0,
             upperBound: h.range ? h.range.upperBound : 0,
             intervalWidth: h.range ? (h.range.upperBound - h.range.lowerBound) : 0,
             isCovered: false,
             confidence: h.confidence,
             status: 'Insufficient Follow-up'
           });
        }
      }
    }
    return evals;
  }
  
  private evaluateDecisions(gt: GroundTruth[], decisions: DecisionRecord[]): DecisionEvaluation[] {
    const evals: DecisionEvaluation[] = [];
    for (const d of decisions) {
       const aegisLeading = d.situationSnapshot.leadingAlternativeId;
       const humanSelection = d.humanDecision.selectedAlternativeId;
       const isSelect = d.humanDecision.decisionStatus === 'Decided';
       
       const agreement = isSelect && aegisLeading === humanSelection;
       const divergence = isSelect && aegisLeading !== humanSelection;
       
       const horizons = [7, 14, 30];
       const outcomes = horizons.map(h => {
          const targetDay = d.simulationDay + h;
          const actual = gt.find(g => g.day === targetDay);
          if (actual) {
             return {
               horizonDays: h,
               outcomeDay: targetDay,
               actualState: {
                 day: actual.day,
                 degradation: actual.degradation,
                 stage: actual.stage,
                 isFailed: actual.isFailed
               },
               status: 'Evaluated' as const
             };
          } else {
             return {
               horizonDays: h,
               outcomeDay: targetDay,
               actualState: { day: 0, degradation: 0, stage: 'Unknown', isFailed: false },
               status: 'Insufficient Follow-up' as const
             };
          }
       });
       
       evals.push({
          recordId: d.recordId,
          decisionDay: d.simulationDay,
          selectedAlternativeId: humanSelection,
          aegisLeadingAlternativeId: aegisLeading,
          humanAegisAgreement: agreement,
          humanAegisDivergence: divergence,
          outcomes
       });
    }
    return evals;
  }

  private calculateDegradationResponses(gt: any[], states: any[]) {
    const thresholds = [0.25, 0.50, 0.75];
    const responses = [];

    for (const t of thresholds) {
      const gtCross = gt.find(g => g.degradation >= t);
      const estCross = states.find(s => s.estimatedDegradation >= t);

      let responseDelay = null;
      let falsePositive = false;
      let missedDetection = false;

      const gtDay = gtCross ? gtCross.day : null;
      const estDay = estCross ? estCross.day : null;

      if (gtDay !== null && estDay !== null) {
         responseDelay = estDay - gtDay;
      } else if (gtDay === null && estDay !== null) {
         falsePositive = true;
      } else if (gtDay !== null && estDay === null) {
         missedDetection = true;
      }

      responses.push({
        threshold: t,
        groundTruthCrossingDay: gtDay,
        estimatedCrossingDay: estDay,
        responseDelay,
        falsePositive,
        missedDetection
      });
    }
    return responses;
  }

  private calculateStateMetrics(evals: StateEvaluation[]): EvaluationResult['metrics']['state'] {
     if (evals.length === 0) return { mae: 0, bias: 0, maxError: 0, classificationAccuracy: 0, coverage: 0, validSamples: 0, missingSamples: 0 };
     
     let sumAbsError = 0;
     let sumSignedError = 0;
     let maxError = 0;
     let correctClass = 0;
     
     for (const e of evals) {
        sumAbsError += e.absoluteError;
        sumSignedError += e.signedError;
        if (e.absoluteError > maxError) maxError = e.absoluteError;
        if (e.classificationMatch) correctClass++;
     }
     
     const sortedErrors = evals.map(e => e.absoluteError).sort((a, b) => a - b);
     const medianError = sortedErrors.length > 0 ? 
        (sortedErrors.length % 2 !== 0 ? sortedErrors[Math.floor(sortedErrors.length / 2)] : 
        (sortedErrors[sortedErrors.length / 2 - 1] + sortedErrors[sortedErrors.length / 2]) / 2) : 0;
     return {
        medianError,
        mae: sumAbsError / evals.length,
        bias: sumSignedError / evals.length,
        maxError,
        classificationAccuracy: correctClass / evals.length,
        coverage: 1.0, // Assuming all provided estimates have GT if they are in this list
        validSamples: evals.length,
        missingSamples: 0 // Would be computed if we knew total days
     };
  }

  private calculatePredictionMetrics(evals: PredictionEvaluation[]): PredictionMetrics {
     const valid = evals.filter(e => e.status === 'Evaluated');
     if (valid.length === 0) return { mae: 0, bias: 0, maxError: 0, intervalCoverage: 0, meanIntervalWidth: 0, validPredictions: 0 };
     
     let sumAbsError = 0;
     let sumSignedError = 0;
     let maxError = 0;
     let covered = 0;
     let sumWidth = 0;
     
     for (const e of valid) {
        sumAbsError += e.absoluteError;
        sumSignedError += e.signedError;
        if (e.absoluteError > maxError) maxError = e.absoluteError;
        if (e.isCovered) covered++;
        sumWidth += e.intervalWidth;
     }
     
     const sortedErrors = valid.map(e => e.absoluteError).sort((a, b) => a - b);
     const medianError = sortedErrors.length > 0 ? 
        (sortedErrors.length % 2 !== 0 ? sortedErrors[Math.floor(sortedErrors.length / 2)] : 
        (sortedErrors[sortedErrors.length / 2 - 1] + sortedErrors[sortedErrors.length / 2]) / 2) : 0;
     return {
        medianError,
        mae: sumAbsError / valid.length,
        bias: sumSignedError / valid.length,
        maxError,
        intervalCoverage: covered / valid.length,
        meanIntervalWidth: sumWidth / valid.length,
        validPredictions: valid.length
     };
  }
  
  private calculatePredictionMetricsByHorizon(evals: PredictionEvaluation[]) {
     const res: { [h: number]: PredictionMetrics } = {};
     const horizons = [...new Set(evals.map(e => e.horizonDays))];
     for (const h of horizons) {
        res[h] = this.calculatePredictionMetrics(evals.filter(e => e.horizonDays === h));
     }
     return res;
  }
  
  private calculatePredictionMetricsByConfidence(evals: PredictionEvaluation[]) {
     const res: { [c: string]: PredictionMetrics } = {};
     const confs = [...new Set(evals.map(e => e.confidence))];
     for (const c of confs) {
        res[c] = this.calculatePredictionMetrics(evals.filter(e => e.confidence === c));
     }
     return res;
  }

  private calculateDecisionMetrics(evals: DecisionEvaluation[]) {
      let agreement = 0;
      let divergence = 0;
      
      for (const e of evals) {
         if (e.humanAegisAgreement) agreement++;
         if (e.humanAegisDivergence) divergence++;
      }
      
      return {
         totalDecisions: evals.length,
         agreementCount: agreement,
         divergenceCount: divergence,
         decidedCount: agreement + divergence,
         deferredCount: 0, // Should extract from original records if needed, but not strictly required
         infoRequestCount: 0,
         insufficientFollowUpCount: evals.filter(e => e.outcomes.every(o => o.status === 'Insufficient Follow-up')).length
      };
  }
}
