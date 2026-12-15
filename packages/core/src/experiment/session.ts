import { Scenario, ExperimentSummary } from './models';
import { SimulationEngine, SimulationSnapshot } from '../simulation/engine';
import { SimulationConfig } from '../simulation/models';
import { StateEstimator } from '../estimation/estimator';
import { PredictionEngine } from '../prediction/engine';
import { EvaluationEngine } from '../evaluation/engine';
import { Evidence, EstimatedAssetState, FutureStatePrediction } from '../domain/models';
import { DecisionRecord } from '../domain/decision';
import { Intervention } from '../domain/intervention';
import { EvaluationRun } from '../domain/evaluation';
import { ACTION_EFFECTS, HumanAction, ScenarioActionEffect, ScenarioActionRecord } from './actions';
import { buildScenarioAssessment, buildScenarioDecisionRecord, ScenarioAssessment } from './assessment';
import type { ScenarioDecisionRecordInput } from './assessment';

export type { HumanAction, ScenarioActionEffect, ScenarioActionRecord } from './actions';

export type ScenarioRunLifecycle =
  | 'configured'
  | 'running'
  | 'paused'
  | 'awaiting_decision'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface OperatorTimelinePoint {
  day: number;
  estimatedCondition: string;
  estimatedDegradation: number | null;
  confidence: string;
  evidenceCount: number;
}

export interface ScenarioSessionOptions {
  runId?: string;
  predictionIntervalDays?: number;
}

/**
 * Compact, replayable checkpoint. Deliberately excludes GroundTruth and
 * simulator internals so it is safe to persist in application storage.
 */
export interface ScenarioSessionCheckpoint {
  formatVersion: 1;
  scenario: Scenario;
  seed: number;
  processedDays: number;
  predictionIntervalDays: number;
  actions: ScenarioActionRecord[];
}

/**
 * Full in-memory checkpoint, including EvaluationEngine-only GroundTruth.
 * Never persist this in operator-facing storage or return it from a query.
 */
export interface ScenarioSessionSnapshot extends ScenarioSessionCheckpoint {
  simulation: SimulationSnapshot;
  evidence: Evidence[];
  stateHistory: EstimatedAssetState[];
  predictionHistory: FutureStatePrediction[];
  operatorTimeline: OperatorTimelinePoint[];
}

const DEFAULT_PREDICTION_INTERVAL_DAYS = 5;

function effectiveConfig(scenario: Scenario, seed: number, runId: string): SimulationConfig {
  const snapshot = JSON.parse(JSON.stringify(scenario.configuration)) as SimulationConfig;
  snapshot.seed = seed;
  snapshot.scenarioId = scenario.scenarioId;
  snapshot.runId = runId;
  snapshot.simulationDuration = scenario.durationDays;
  return snapshot;
}

/**
 * A single, steppable scenario execution.
 *
 * The per-step logic intentionally mirrors `ExperimentRunner.runExperiment`
 * (one simulated day per step, evidence rebuilt from simulator observations,
 * estimation every day, prediction every `predictionIntervalDays` days and on
 * the final day). This lets interactive stepping and batch execution share the
 * same deterministic trajectory.
 */
export class ScenarioSession {
  private readonly scenario: Scenario;
  private readonly seed: number;
  private readonly runId: string;
  private readonly predictionIntervalDays: number;
  private readonly simEngine: SimulationEngine;
  private readonly estimator: StateEstimator;
  private readonly predictor: PredictionEngine;

  private processedDays = 0;
  private paused = false;
  private cancelled = false;
  private evidence: Evidence[] = [];
  private stateHistory: EstimatedAssetState[] = [];
  private predictionHistory: FutureStatePrediction[] = [];
  private operatorTimeline: OperatorTimelinePoint[] = [];
  private actions: ScenarioActionRecord[] = [];

  constructor(scenario: Scenario, seed?: number, options?: ScenarioSessionOptions) {
    this.scenario = scenario;
    this.seed = seed ?? scenario.seed;
    this.runId = options?.runId ?? `SESSION-${scenario.scenarioId}-s${this.seed}`;
    this.predictionIntervalDays = options?.predictionIntervalDays ?? DEFAULT_PREDICTION_INTERVAL_DAYS;
    this.simEngine = new SimulationEngine(effectiveConfig(scenario, this.seed, this.runId));
    this.estimator = new StateEstimator();
    this.predictor = new PredictionEngine();
  }

  // ---- lifecycle ----

  public getLifecycle(): ScenarioRunLifecycle {
    if (this.cancelled) return 'cancelled';
    if (this.processedDays >= this.scenario.durationDays) return 'completed';
    if (this.paused) return 'paused';
    return 'running';
  }

  public pause(): void {
    if (this.isComplete()) throw new Error('Completed scenario sessions cannot be paused');
    this.paused = true;
  }

  public resume(): void {
    if (this.cancelled) throw new Error('Cancelled scenario sessions cannot be resumed');
    if (this.isComplete()) throw new Error('Completed scenario sessions cannot be resumed');
    this.paused = false;
  }

  public cancel(): void {
    if (this.isComplete()) throw new Error('Completed scenario sessions cannot be cancelled');
    this.cancelled = true;
  }

  public isComplete(): boolean {
    return this.processedDays >= this.scenario.durationDays;
  }

  // ---- stepping ----

  public getCurrentDay(): number {
    return this.processedDays;
  }

  public getDurationDays(): number {
    return this.scenario.durationDays;
  }

  /**
   * Advance exactly one simulated day, reproducing the batch runner's
   * per-day evidence, estimation and prediction sequence.
   */
  public step(): void {
    if (this.cancelled) throw new Error('Cancelled scenario sessions cannot advance');
    if (this.paused) throw new Error('Paused scenario sessions must be resumed before advancing');
    if (this.isComplete()) throw new Error('Scenario session has already completed');

    const day = this.processedDays + 1;
    this.simEngine.step();
    const simState = this.simEngine.getState();

    // Rebuild evidence for days strictly before the current day, exactly as
    // the batch runner does. Rebuilding (rather than appending) keeps the
    // estimator window inputs identical between stepped and continuous runs.
    const allEvidence: Evidence[] = [];
    simState.observations.forEach((dailyObs, i) => {
      if (i < day) {
        dailyObs.forEach((obs) => {
          allEvidence.push({
            id: `${obs.id}-${i}`,
            assetId: this.scenario.assetId,
            type: 'Sensor',
            source: obs.type,
            value: obs.value !== null ? obs.value.toFixed(2) : 'N/A',
            unit: obs.unit,
            timestamp: obs.timestamp,
            quality: obs.quality,
            relevance: 'High',
            status: obs.availability === 'Available' ? 'active' : 'archived',
            provenance: { source: 'SimulationEngine' },
            title: `${obs.type} Reading`,
          });
        });
      }
    });
    this.evidence = allEvidence;

    const estState = this.estimator.estimateState(this.scenario.assetId, day, allEvidence);
    this.stateHistory.push(estState);
    this.operatorTimeline.push({
      day,
      estimatedCondition: estState.condition,
      estimatedDegradation:
        estState.estimatedDegradation === 'Unknown' ? null : estState.estimatedDegradation,
      confidence: estState.confidenceLevel,
      evidenceCount: allEvidence.length,
    });

    if (day === this.scenario.durationDays || day % this.predictionIntervalDays === 0) {
      const prediction = this.predictor.predictState(
        this.scenario.assetId,
        day,
        estState,
        [...this.stateHistory],
        allEvidence
      );
      this.predictionHistory.push(prediction);
    }

    this.processedDays = day;
  }

  /**
   * Advances until the target day or completion. Returns the number of days
   * actually advanced.
   */
  public advanceToDay(targetDay: number): number {
    if (!Number.isInteger(targetDay)) throw new Error('Target day must be an integer');
    const limit = Math.min(targetDay, this.scenario.durationDays);
    let advanced = 0;
    while (this.processedDays < limit) {
      this.step();
      advanced += 1;
    }
    return advanced;
  }

  // ---- actions ----

  /**
   * Applies a human-selected action whose simulated effect begins on the next
   * simulated day. Unsupported actions fail explicitly rather than silently
   * producing a fake effect.
   */
  public applyAction(action: HumanAction, options?: { decisionId?: string; rationale?: string }): ScenarioActionRecord {
    if (this.cancelled) throw new Error('Cancelled scenario sessions cannot apply actions');
    if (this.isComplete()) throw new Error('Completed scenario sessions cannot apply actions');

    const effect = this.effectForAction(action);
    const applyAtDay = this.processedDays + 1;
    const actionId = `action-${this.scenario.scenarioId}-d${applyAtDay}-${this.actions.length}`;

    this.applyEffect(effect, applyAtDay, actionId, options?.decisionId);

    const record: ScenarioActionRecord = {
      actionId,
      action,
      decisionId: options?.decisionId,
      rationale: options?.rationale,
      applyAtDay,
      effect,
      appliedAt: `Day ${applyAtDay}`,
    };
    this.actions.push(record);
    return record;
  }

  private effectForAction(action: HumanAction): ScenarioActionEffect {
    if (action === 'other') {
      throw new Error('Action "other" requires an explicit, documented effect and is not supported yet');
    }
    return ACTION_EFFECTS[action];
  }

  private applyEffect(
    effect: ScenarioActionEffect,
    applyAtDay: number,
    actionId: string,
    decisionId?: string
  ): void {
    if (effect === 'none') return;
    if (effect === 'reduce-load' || effect === 'shut-down') {
      this.simEngine.applyDirective({
        directiveId: actionId,
        type: effect,
        startDay: applyAtDay,
        sourceDecisionId: decisionId,
      });
      return;
    }
    const intervention: Intervention = {
      interventionId: actionId,
      decisionId: decisionId ?? `decision-${applyAtDay}`,
      simulationDay: applyAtDay,
      interventionType: effect,
      targetAssetId: this.scenario.assetId,
      requestedAt: `Day ${applyAtDay}`,
      status: 'Applied',
    };
    this.simEngine.applyIntervention(intervention);
  }

  // ---- checkpoints ----

  public checkpoint(): ScenarioSessionCheckpoint {
    return {
      formatVersion: 1,
      scenario: JSON.parse(JSON.stringify(this.scenario)) as Scenario,
      seed: this.seed,
      processedDays: this.processedDays,
      predictionIntervalDays: this.predictionIntervalDays,
      actions: JSON.parse(JSON.stringify(this.actions)) as ScenarioActionRecord[],
    };
  }

  /**
   * Reconstructs a session by deterministically replaying recorded days and
   * actions. This avoids persisting evaluation-only GroundTruth and keeps
   * checkpoints small; it is also guaranteed to match the original trajectory.
   */
  public static fromCheckpoint(checkpoint: ScenarioSessionCheckpoint): ScenarioSession {
    if (checkpoint.formatVersion !== 1) {
      throw new Error(`Unsupported scenario checkpoint version: ${String(checkpoint.formatVersion)}`);
    }
    const session = new ScenarioSession(checkpoint.scenario, checkpoint.seed, {
      predictionIntervalDays: checkpoint.predictionIntervalDays,
    });
    if (!Number.isInteger(checkpoint.processedDays) || checkpoint.processedDays < 0) {
      throw new Error('Checkpoint processedDays must be a non-negative integer');
    }
    if (checkpoint.processedDays > checkpoint.scenario.durationDays) {
      throw new Error('Checkpoint processedDays exceeds scenario duration');
    }

    const actionsByDay = new Map<number, ScenarioActionRecord[]>();
    for (const action of checkpoint.actions) {
      const list = actionsByDay.get(action.applyAtDay) ?? [];
      list.push(action);
      actionsByDay.set(action.applyAtDay, list);
    }

    for (let day = 1; day <= checkpoint.processedDays; day += 1) {
      session.applyRecordedActions(actionsByDay.get(day) ?? []);
      session.step();
    }
    // Actions recorded after the last processed day are pending for the next
    // step; replay them so a resumed session has the same active effects.
    session.applyRecordedActions(actionsByDay.get(checkpoint.processedDays + 1) ?? []);
    return session;
  }

  private applyRecordedActions(records: ScenarioActionRecord[]): void {
    for (const record of records) {
      this.applyEffect(record.effect, record.applyAtDay, record.actionId, record.decisionId);
      this.actions.push({ ...record });
    }
  }

  public snapshot(): ScenarioSessionSnapshot {
    return {
      ...this.checkpoint(),
      simulation: this.simEngine.serialize(),
      evidence: JSON.parse(JSON.stringify(this.evidence)) as Evidence[],
      stateHistory: JSON.parse(JSON.stringify(this.stateHistory)) as EstimatedAssetState[],
      predictionHistory: JSON.parse(JSON.stringify(this.predictionHistory)) as FutureStatePrediction[],
      operatorTimeline: JSON.parse(JSON.stringify(this.operatorTimeline)) as OperatorTimelinePoint[],
    };
  }

  public static fromSnapshot(snapshot: ScenarioSessionSnapshot): ScenarioSession {
    const session = new ScenarioSession(snapshot.scenario, snapshot.seed, {
      predictionIntervalDays: snapshot.predictionIntervalDays,
    });
    // Replace freshly constructed internals with the exact captured state.
    (session as unknown as { simEngine: SimulationEngine }).simEngine = SimulationEngine.restore(
      snapshot.simulation
    );
    session.processedDays = snapshot.processedDays;
    session.evidence = snapshot.evidence;
    session.stateHistory = snapshot.stateHistory;
    session.predictionHistory = snapshot.predictionHistory;
    session.operatorTimeline = snapshot.operatorTimeline;
    session.actions = snapshot.actions;
    return session;
  }

  // ---- read-only results ----

  public getOperatorTimeline(): OperatorTimelinePoint[] {
    return this.operatorTimeline;
  }

  public getStateHistory(): EstimatedAssetState[] {
    return this.stateHistory;
  }

  public getPredictionHistory(): FutureStatePrediction[] {
    return this.predictionHistory;
  }

  public getActions(): ScenarioActionRecord[] {
    return this.actions;
  }

  public getEvidence(): Evidence[] {
    return this.evidence;
  }

  public getFinalEstimatedState(): EstimatedAssetState | undefined {
    return this.stateHistory[this.stateHistory.length - 1];
  }

  public getCurrentPrediction(): FutureStatePrediction {
    const currentState = this.getFinalEstimatedState();
    if (!currentState) {
      throw new Error('No current prediction available before the first simulated day');
    }
    const latest = this.predictionHistory[this.predictionHistory.length - 1];
    if (latest && latest.forecastOrigin === `Day ${this.processedDays}`) {
      return latest;
    }
    return this.predictor.predictState(
      this.scenario.assetId,
      this.processedDays,
      currentState,
      this.stateHistory,
      this.evidence
    );
  }

  public getStateForDay(day: number): EstimatedAssetState | undefined {
    if (day < 1 || day > this.stateHistory.length) return undefined;
    return this.stateHistory[day - 1];
  }

  public getPredictionForDay(day: number): FutureStatePrediction {
    const existing = this.predictionHistory.find(
      (prediction) => prediction.forecastOrigin === `Day ${day}`
    );
    if (existing) return existing;

    const state = this.getStateForDay(day);
    if (!state) {
      throw new Error(`No estimated state available for Day ${day}`);
    }
    const referenced = new Set(state.evidenceReferences ?? []);
    const evidenceAtDay =
      referenced.size === 0
        ? this.evidence
        : this.evidence.filter((item) => referenced.has(item.id));
    return this.predictor.predictState(
      this.scenario.assetId,
      day,
      state,
      this.stateHistory.slice(0, day),
      evidenceAtDay
    );
  }

  /**
   * Builds an evaluation-only DecisionRecord for a recorded human decision.
   * The situation snapshot is reconstructed from history at the decision day.
   */
  public buildDecisionRecord(input: ScenarioDecisionRecordInput): DecisionRecord {
    const currentState = this.getStateForDay(input.simulationDay);
    if (!currentState) {
      throw new Error(`No estimated state available for decision day ${input.simulationDay}`);
    }
    return buildScenarioDecisionRecord({
      scenario: this.scenario,
      currentState,
      prediction: this.getPredictionForDay(input.simulationDay),
      decision: input,
    });
  }

  /**
   * Operator-safe decision support for the current simulated day. Derived from
   * estimated state, predictions, evidence and the decision engine; never reads
   * GroundTruth.
   */
  public assess(): ScenarioAssessment {
    const currentState = this.getFinalEstimatedState();
    if (!currentState) {
      throw new Error('No assessment available before the first simulated day');
    }
    return buildScenarioAssessment({
      scenario: this.scenario,
      day: this.processedDays,
      currentState,
      prediction: this.getCurrentPrediction(),
      evidenceIds: this.evidence.map((item) => item.id),
    });
  }

  /**
   * Evaluation-only GroundTruth. Never return this from an operational API.
   */
  public getGroundTruth() {
    return this.simEngine.getState().groundTruth;
  }

  public evaluate(decisions: DecisionRecord[] = []): EvaluationRun {
    const evaluationEngine = new EvaluationEngine();
    return evaluationEngine.evaluate(
      this.scenario.assetId,
      this.getGroundTruth(),
      this.stateHistory,
      this.predictionHistory,
      decisions
    );
  }

  public getSummary(): ExperimentSummary {
    const finalEst = this.getFinalEstimatedState();
    const groundTruth = this.getGroundTruth();
    const finalGt = groundTruth[groundTruth.length - 1];
    return {
      finalEstimatedCondition: finalEst?.condition,
      finalGroundTruthCondition: finalGt?.stage,
      finalEstimatedDegradation:
        finalEst && typeof finalEst.estimatedDegradation === 'number'
          ? finalEst.estimatedDegradation
          : 0,
      finalGroundTruthDegradation: finalGt?.degradation,
      numberOfPredictions: this.predictionHistory.length,
      numberOfDecisions: 0,
      numberOfHumanDecisions: 0,
      evaluationStatus: 'Completed',
    };
  }
}
