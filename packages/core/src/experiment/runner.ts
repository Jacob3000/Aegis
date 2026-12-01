import { Scenario, ExperimentRun, ExperimentSummary } from './models';
import { SimulationEngine } from '../simulation/engine';
import { StateEstimator } from '../estimation/estimator';
import { PredictionEngine } from '../prediction/engine';
import { EvaluationEngine } from '../evaluation/engine';
import { EstimatedAssetState, FutureStatePrediction } from '../domain/models';

export class ExperimentRunner {
  private history: ExperimentRun[] = [];

  public getHistory(): ExperimentRun[] {
    return this.history;
  }
  
  public getExperiment(id: string): ExperimentRun | undefined {
    return this.history.find(r => r.experimentId === id);
  }

  public runExperiment(scenario: Scenario, customSeed?: number): ExperimentRun {
    const seed = customSeed !== undefined ? customSeed : scenario.seed;
    const experimentId = `EXP-${Math.floor(Math.random() * 1000000).toString().padStart(6, '0')}`;
    
    const configSnapshot = JSON.parse(JSON.stringify(scenario.configuration));
    configSnapshot.seed = seed;
    configSnapshot.scenarioId = scenario.scenarioId;
    configSnapshot.runId = experimentId;
    configSnapshot.simulationDuration = scenario.durationDays;

    const run: ExperimentRun = {
      experimentId,
      scenarioId: scenario.scenarioId,
      scenarioVersion: scenario.scenarioVersion,
      seed,
      assetId: scenario.assetId,
      startedAt: new Date().toISOString(),
      simulationStartDay: 0,
      simulationEndDay: scenario.durationDays,
      status: 'Running',
      configurationSnapshot: configSnapshot
    };
    
    this.history.push(run);

    try {
      const simEngine = new SimulationEngine(configSnapshot);
      const estimator = new StateEstimator();
      const predictor = new PredictionEngine();
      
      const stateHistory: EstimatedAssetState[] = [];
      const predictionHistory: FutureStatePrediction[] = [];

      // Run Simulation loop
      for (let day = 1; day <= scenario.durationDays; day++) {
        simEngine.step();
        const simState = simEngine.getState();
        
        // Fetch evidence up to this day
        const allEvidence = [];
        simState.observations.forEach((dailyObs, i) => {
          if (i < day) {
            dailyObs.forEach(obs => {
              allEvidence.push({
                id: `${obs.id}-${i}`, assetId: scenario.assetId, type: 'Sensor', source: obs.type,
                value: obs.value !== null ? obs.value.toFixed(2) : 'N/A', unit: obs.unit,
                timestamp: obs.timestamp, quality: obs.quality, relevance: 'High',
                status: obs.availability === 'Available' ? 'active' : 'archived',
                provenance: { source: 'SimulationEngine' }, title: `${obs.type} Reading`
              });
            });
          }
        });
        
        // Execute Estimator
        const estState = estimator.estimateState(scenario.assetId, day, allEvidence);
        stateHistory.push(estState);
        
        // Execute Predictor every 5 days or at end
        if (day === scenario.durationDays || day % 5 === 0) {
          const prediction = predictor.predictState(scenario.assetId, day, estState, [...stateHistory], allEvidence);
          predictionHistory.push(prediction);
        }
      }
      
      // Evaluation boundary
      const evalEngine = new EvaluationEngine();
      const groundTruth = simEngine.getState().groundTruth;
      
      // We explicitly DO NOT pass GroundTruth to the estimator or predictor.
      // We pass it to the evaluation engine here.
      const evalRun = evalEngine.evaluate(
        scenario.assetId,
        groundTruth,
        stateHistory,
        predictionHistory,
        [] // No human decisions automatically generated
      );
      
      run.evaluationId = evalRun.evaluationId;
      run.evaluationRun = evalRun;
      run.completedAt = new Date().toISOString();
      run.status = 'Completed';
      
      const finalEst = stateHistory[stateHistory.length - 1];
      const finalGt = groundTruth[groundTruth.length - 1];
      
      run.summary = {
        finalEstimatedCondition: finalEst.condition,
        finalGroundTruthCondition: finalGt.stage,
        finalEstimatedDegradation: finalEst.estimatedDegradation === "Unknown" ? 0 : finalEst.estimatedDegradation,
        finalGroundTruthDegradation: finalGt.degradation,
        numberOfPredictions: predictionHistory.length,
        numberOfDecisions: 0,
        numberOfHumanDecisions: 0,
        evaluationStatus: 'Completed'
      };
      
    } catch (e) {
      run.status = 'Failed';
      run.error = String(e);
      run.completedAt = new Date().toISOString();
    }
    
    return run;
  }
}
