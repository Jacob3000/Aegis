import { Scenario, ExperimentRun, ExperimentSummary } from './models';
import { ScenarioSession } from './session';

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
    const experimentId = `EXP-${scenario.scenarioId}-s${seed}-r${this.history.length}`;
    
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
      // Batch execution is the steppable session advanced to completion:
      // identical per-day evidence, estimation and prediction logic.
      const session = new ScenarioSession(scenario, seed, { runId: experimentId });
      for (let day = 1; day <= scenario.durationDays; day++) {
        session.step();
      }

      // Evaluation boundary: GroundTruth is consumed only here and never
      // enters the operator timeline or run summary's estimated fields.
      const evalRun = session.evaluate([]);

      run.evaluationId = evalRun.evaluationId;
      run.evaluationRun = evalRun;
      run.completedAt = new Date().toISOString();
      run.status = 'Completed';
      run.summary = session.getSummary();
      run.operatorTimeline = session.getOperatorTimeline();
      
    } catch (e) {
      run.status = 'Failed';
      run.error = String(e);
      run.completedAt = new Date().toISOString();
    }
    
    return run;
  }
}
