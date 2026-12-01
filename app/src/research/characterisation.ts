import { ExperimentRun } from '../experiment/models';
import { BaselineCharacterisation, ScenarioCharacterisation, FailureCase, CharacterisationFinding } from './models';

export class CharacterisationEngine {
  public characterise(runs: ExperimentRun[]): BaselineCharacterisation {
    const validRuns = runs.filter(r => r.status === 'Completed' && r.evaluationRun);
    if (validRuns.length === 0) {
      throw new Error("No valid completed runs provided for characterisation.");
    }

    const scenarios = Array.from(new Set(validRuns.map(r => r.scenarioId)));
    const scenarioSummaries: ScenarioCharacterisation[] = [];
    let totalEstMAE = 0;
    let totalPredMAE = 0;
    let totalPredCount = 0;
    const allFailureCases: FailureCase[] = [];

    for (const scenarioId of scenarios) {
      const scenarioRuns = validRuns.filter(r => r.scenarioId === scenarioId);
      
      let sumMae = 0, sumBias = 0, maxError = 0, sumClassAcc = 0, sumMedianError = 0;
      const predictionMetricsByHorizon: { [h: number]: any } = {};
      const predictionMetricsByConfidence: { [c: string]: any } = {};
      
      const thresholdDelays: { [t: number]: { sumDelay: number, count: number, falsePositives: number, missed: number } } = {};
      const seeds: number[] = [];
      
      let sumTotalDecisions = 0;
      let sumAgreement = 0;
      let sumDivergence = 0;
      let sumUnnecessaryChanges = 0;

      for (const run of scenarioRuns) {
        seeds.push(run.seed);
        const ev = run.evaluationRun!.results;
        
        sumMae += ev.metrics.state.mae;
        sumBias += ev.metrics.state.bias;
        sumMedianError += ev.metrics.state.medianError || 0;
        if (ev.metrics.state.maxError > maxError) maxError = ev.metrics.state.maxError;
        sumClassAcc += ev.metrics.state.classificationAccuracy;

        for (const [horizonStr, metrics] of Object.entries(ev.metrics.prediction.byHorizon)) {
          const h = parseInt(horizonStr, 10);
          if (!predictionMetricsByHorizon[h]) {
            predictionMetricsByHorizon[h] = { mae: 0, bias: 0, maxError: 0, intervalCoverage: 0, meanIntervalWidth: 0, validPredictions: 0, count: 0 };
          }
          predictionMetricsByHorizon[h].mae += metrics.mae;
          predictionMetricsByHorizon[h].bias += metrics.bias;
          if (metrics.maxError > predictionMetricsByHorizon[h].maxError) {
             predictionMetricsByHorizon[h].maxError = metrics.maxError;
          }
          predictionMetricsByHorizon[h].intervalCoverage += metrics.intervalCoverage;
          predictionMetricsByHorizon[h].meanIntervalWidth += metrics.meanIntervalWidth;
          predictionMetricsByHorizon[h].validPredictions += metrics.validPredictions;
          predictionMetricsByHorizon[h].count++;
        }

        if (ev.metrics.prediction.byConfidence) {
           for (const [conf, metrics] of Object.entries(ev.metrics.prediction.byConfidence)) {
              if (!predictionMetricsByConfidence[conf]) {
                 predictionMetricsByConfidence[conf] = { mae: 0, bias: 0, maxError: 0, intervalCoverage: 0, meanIntervalWidth: 0, validPredictions: 0, count: 0 };
              }
              predictionMetricsByConfidence[conf].mae += metrics.mae;
              predictionMetricsByConfidence[conf].bias += metrics.bias;
              if (metrics.maxError > predictionMetricsByConfidence[conf].maxError) {
                 predictionMetricsByConfidence[conf].maxError = metrics.maxError;
              }
              predictionMetricsByConfidence[conf].intervalCoverage += metrics.intervalCoverage;
              predictionMetricsByConfidence[conf].meanIntervalWidth += metrics.meanIntervalWidth;
              predictionMetricsByConfidence[conf].validPredictions += metrics.validPredictions;
              predictionMetricsByConfidence[conf].count++;
           }
        }

        if (ev.metrics.state.degradationResponses) {
           for (const dr of ev.metrics.state.degradationResponses) {
              if (!thresholdDelays[dr.threshold]) {
                 thresholdDelays[dr.threshold] = { sumDelay: 0, count: 0, falsePositives: 0, missed: 0 };
              }
              if (dr.responseDelay !== null) {
                 thresholdDelays[dr.threshold].sumDelay += dr.responseDelay;
                 thresholdDelays[dr.threshold].count++;
              }
              if (dr.falsePositive) thresholdDelays[dr.threshold].falsePositives++;
              if (dr.missedDetection) thresholdDelays[dr.threshold].missed++;
           }
        }

        sumTotalDecisions += ev.metrics.decision.totalDecisions;
        sumAgreement += ev.metrics.decision.agreementCount;
        sumDivergence += ev.metrics.decision.divergenceCount;

        // Decision Stability (unnecessary changes)
        // If consecutive decisions changed Aegis recommendation but GroundTruth didn't change much (<0.05).
        let prevRec = null;
        let prevGt = null;
        for (const de of ev.decisionEvaluations) {
           const currentGt = ev.stateEvaluations.find(se => se.day === de.decisionDay)?.trueDegradation;
           if (prevRec !== null && de.aegisLeadingAlternativeId !== prevRec && currentGt !== undefined && prevGt !== null) {
              if (Math.abs(currentGt - prevGt) < 0.05) {
                 sumUnnecessaryChanges++;
              }
           }
           prevRec = de.aegisLeadingAlternativeId;
           if (currentGt !== undefined) prevGt = currentGt;
        }

        // Failure Case Detection
        const failures = this.detectFailureCases(run);
        allFailureCases.push(...failures);
      }
      
      const n = scenarioRuns.length;
      totalEstMAE += sumMae;
      
      const aggregatedPredictionMetrics: any = {};
      for (const [hStr, metrics] of Object.entries(predictionMetricsByHorizon)) {
        const h = parseInt(hStr, 10);
        const c = metrics.count || 1;
        aggregatedPredictionMetrics[h] = {
           mae: metrics.mae / c,
           bias: metrics.bias / c,
           maxError: metrics.maxError,
           intervalCoverage: metrics.intervalCoverage / c,
           meanIntervalWidth: metrics.meanIntervalWidth / c,
           validPredictions: metrics.validPredictions / c,
           medianError: 0 // aggregated median not straightforward, setting 0
        };
        totalPredMAE += aggregatedPredictionMetrics[h].mae;
        totalPredCount++;
      }

      const aggregatedConfMetrics: any = {};
      for (const [conf, metrics] of Object.entries(predictionMetricsByConfidence)) {
        const c = metrics.count || 1;
        aggregatedConfMetrics[conf] = {
           mae: metrics.mae / c,
           bias: metrics.bias / c,
           maxError: metrics.maxError,
           intervalCoverage: metrics.intervalCoverage / c,
           meanIntervalWidth: metrics.meanIntervalWidth / c,
           validPredictions: metrics.validPredictions / c,
           medianError: 0
        };
      }

      const degradationResponseLatency = [];
      for (const [tStr, data] of Object.entries(thresholdDelays)) {
         degradationResponseLatency.push({
            threshold: parseFloat(tStr),
            averageDelay: data.count > 0 ? data.sumDelay / data.count : null,
            falsePositiveCount: data.falsePositives,
            missedDetectionCount: data.missed
         });
      }

      scenarioSummaries.push({
        scenarioId,
        scenarioName: scenarioId,
        runCount: n,
        seeds,
        estimationMetrics: {
          mae: sumMae / n,
          bias: sumBias / n,
          maxError,
          medianError: sumMedianError / n,
          classificationAccuracy: sumClassAcc / n
        },
        predictionMetricsByHorizon: aggregatedPredictionMetrics,
        predictionMetricsByConfidence: aggregatedConfMetrics,
        degradationResponseLatency,
        decisionMetrics: {
          totalDecisions: sumTotalDecisions,
          agreementCount: sumAgreement,
          divergenceCount: sumDivergence,
          unnecessaryChangesCount: sumUnnecessaryChanges,
          decisionStabilityScore: sumTotalDecisions > 0 ? Math.max(0, 1.0 - (sumUnnecessaryChanges / sumTotalDecisions)) : 1.0,
          infoRequestCount: 0,
          deferredCount: 0
        },
        failureCases: allFailureCases.filter(fc => fc.scenarioId === scenarioId)
      });
    }

    const overallEstimationMAE = validRuns.length > 0 ? totalEstMAE / validRuns.length : 0;
    const overallPredictionMAE = totalPredCount > 0 ? totalPredMAE / totalPredCount : 0;

    const findings = this.generateFindings(scenarioSummaries);

    return {
      characterisationId: `CHAR-${Math.floor(Math.random() * 1000000).toString().padStart(6, '0')}`,
      characterisationVersion: 'baseline-v0.1',
      createdAt: new Date().toISOString(),
      experimentRunIds: validRuns.map(r => r.experimentId),
      scenarioSummaries,
      overallMetrics: {
        totalRuns: validRuns.length,
        overallEstimationMAE,
        overallPredictionMAE
      },
      findings,
      failureCases: allFailureCases,
      modelVersions: {
        estimatorVersion: 'v0.1',
        predictionVersion: 'v0.1',
        decisionEngineVersion: 'v0.1',
        evaluationEngineVersion: 'v0.1'
      }
    };
  }

  private detectFailureCases(run: ExperimentRun): FailureCase[] {
    const failures: FailureCase[] = [];
    if (!run.evaluationRun) return failures;
    
    // 1. High Estimation Error
    if (run.evaluationRun.results.metrics.state.maxError > 0.3) {
      failures.push({
        failureCaseId: `FC-${Math.floor(Math.random() * 100000).toString()}`,
        experimentRunId: run.experimentId,
        scenarioId: run.scenarioId,
        simulationDay: 0,
        category: 'Estimation',
        severity: 'High',
        description: `Max estimation error exceeded 0.3 (was ${run.evaluationRun.results.metrics.state.maxError.toFixed(2)})`,
        suspectedCause: 'Model struggled to track underlying true state, possibly due to noise or sudden degradation.',
        modelVersions: { estimatorVersion: 'v0.1', predictionVersion: 'v0.1', evaluatorVersion: 'v0.1' }
      });
    }

    // 2. High Prediction Error at 14d horizon
    const pred14 = run.evaluationRun.results.metrics.prediction.byHorizon[14];
    if (pred14 && pred14.mae > 0.25) {
      failures.push({
        failureCaseId: `FC-${Math.floor(Math.random() * 100000).toString()}`,
        experimentRunId: run.experimentId,
        scenarioId: run.scenarioId,
        simulationDay: 0,
        category: 'Prediction',
        severity: 'Moderate',
        description: `14-day forecast MAE was high (${pred14.mae.toFixed(2)})`,
        suspectedCause: 'Linear projection may be insufficient for long-horizon degradation prediction.',
        modelVersions: { estimatorVersion: 'v0.1', predictionVersion: 'v0.1', evaluatorVersion: 'v0.1' }
      });
    }
    
    // 3. Missed Degradation Detection
    const dr = run.evaluationRun.results.metrics.state.degradationResponses?.find(r => r.threshold === 0.50);
    if (dr && dr.missedDetection) {
      failures.push({
        failureCaseId: `FC-${Math.floor(Math.random() * 100000).toString()}`,
        experimentRunId: run.experimentId,
        scenarioId: run.scenarioId,
        simulationDay: dr.groundTruthCrossingDay || 0,
        category: 'Estimation',
        severity: 'High',
        description: 'Missed detection of 0.50 degradation threshold.',
        suspectedCause: 'Estimator smoothing may be too aggressive or sensor dropout masked degradation.',
        modelVersions: { estimatorVersion: 'v0.1', predictionVersion: 'v0.1', evaluatorVersion: 'v0.1' }
      });
    }

    return failures;
  }

  private generateFindings(summaries: ScenarioCharacterisation[]): CharacterisationFinding[] {
    const findings: CharacterisationFinding[] = [];
    
    // 1. Prediction Horizon Error
    let errorIncreases = true;
    for (const s of summaries) {
       const h7 = s.predictionMetricsByHorizon[7]?.mae || 0;
       const h14 = s.predictionMetricsByHorizon[14]?.mae || 0;
       const h30 = s.predictionMetricsByHorizon[30]?.mae || 0;
       if (h30 < h14 || h14 < h7) {
         errorIncreases = false;
       }
    }
    if (errorIncreases) {
      findings.push({
        type: 'Observation',
        description: 'Mean prediction error consistently increased from 7-day to 30-day horizons across scenarios.'
      });
      findings.push({
        type: 'Interpretation',
        description: 'The current linear projection model becomes progressively less reliable as the forecast horizon expands.'
      });
    }
    
    // 2. Sensor Dropout effect
    const dropoutScenario = summaries.find(s => s.scenarioId === 'SCENARIO_05');
    const healthyScenario = summaries.find(s => s.scenarioId === 'SCENARIO_01');
    if (dropoutScenario && healthyScenario) {
       if (dropoutScenario.estimationMetrics.mae > healthyScenario.estimationMetrics.mae * 1.5) {
          findings.push({
             type: 'Observation',
             description: 'Sensor dropout (SCENARIO_05) caused a >50% increase in estimation MAE compared to healthy baseline.'
          });
          findings.push({
             type: 'Limitation',
             description: 'Estimator relies heavily on continuous sensor feed; missing data materially degrades state tracking.'
          });
       }
    }

    return findings;
  }
}
