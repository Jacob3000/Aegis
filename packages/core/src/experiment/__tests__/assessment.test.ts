import { describe, expect, it } from 'vitest';
import { PREDEFINED_SCENARIOS } from '../scenarioLibrary';
import { ScenarioSession } from '../session';
import {
  alternativeIdForHumanAction,
  buildScenarioDecisionContext,
  humanActionForAlternativeId,
} from '../assessment';

const baseScenario = PREDEFINED_SCENARIOS[1];

function shortScenario(durationDays = 20) {
  return {
    ...baseScenario,
    durationDays,
    decisionWindowDays: 7,
    configuration: { ...baseScenario.configuration },
  };
}

function findKeyDeep(value: unknown, key: string): boolean {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((item) => findKeyDeep(item, key));
  return (
    Object.prototype.hasOwnProperty.call(value, key) ||
    Object.values(value as Record<string, unknown>).some((item) => findKeyDeep(item, key))
  );
}

describe('ScenarioSession assessment', () => {
  it('requires at least one simulated day before assessing', () => {
    const session = new ScenarioSession(shortScenario(10), 11);
    expect(() => session.assess()).toThrow(/no assessment/i);
    expect(() => session.getCurrentPrediction()).toThrow(/no current prediction/i);
  });

  it('produces an operator-safe assessment with no GroundTruth fields', () => {
    const scenario = shortScenario(20);
    const session = new ScenarioSession(scenario, 2024);
    session.advanceToDay(5);

    const assessment = session.assess();

    expect(assessment.day).toBe(5);
    expect(assessment.scenarioId).toBe(scenario.scenarioId);
    expect(assessment.provenance).toBe('simulated');
    expect(assessment.predictions.length).toBeGreaterThan(0);
    expect(assessment.decisionWindowDays).toBe(7);
    expect([
      'observe',
      'investigate',
      'prepare',
      'act',
      'escalate',
    ]).toContain(assessment.actionPosture);
    expect([
      'continue-operating',
      'inspect',
      'schedule-maintenance',
      'repair-component',
      'replace-component',
      'reduce-load',
      'shut-down',
      'escalate',
    ]).toContain(assessment.recommendation.action);
    expect(assessment.recommendation.rationale.length).toBeGreaterThan(0);

    expect(findKeyDeep(assessment, 'groundTruth')).toBe(false);
    expect(findKeyDeep(assessment, 'trueDegradation')).toBe(false);

    const currentState = session.getFinalEstimatedState();
    expect(assessment.estimatedCondition).toBe(currentState?.condition);
    expect(assessment.estimatedDegradation).toBe(currentState?.estimatedDegradation);
  });

  it('returns a current prediction aligned to the processed day', () => {
    const session = new ScenarioSession(shortScenario(20), 909);
    session.advanceToDay(4);
    const prediction = session.getCurrentPrediction();
    expect(prediction.forecastOrigin).toBe('Day 4');
    expect(prediction.horizons.length).toBeGreaterThan(0);
  });

  it('reassesses deterministically for the same session state', () => {
    const session = new ScenarioSession(shortScenario(20), 515);
    session.advanceToDay(3);
    const first = session.assess();
    const second = session.assess();
    const { assessmentId: _firstId, ...firstRest } = first;
    const { assessmentId: _secondId, ...secondRest } = second;
    expect(secondRest).toEqual(firstRest);
  });

  it('assesses every predefined scenario without leaking GroundTruth', () => {
    for (const scenario of PREDEFINED_SCENARIOS) {
      const short = {
        ...scenario,
        durationDays: 5,
        configuration: { ...scenario.configuration },
      };
      const session = new ScenarioSession(short, scenario.seed);
      session.advanceToDay(5);
      const assessment = session.assess();
      expect(assessment.provenance).toBe('simulated');
      expect(assessment.predictions.length).toBeGreaterThan(0);
      expect(findKeyDeep(assessment, 'groundTruth')).toBe(false);
    }
  });
});

describe('ScenarioSession decision evaluation', () => {
  it('builds decision records and evaluates agreement and divergence', () => {
    const scenario = shortScenario(20);
    const session = new ScenarioSession(scenario, 31337);
    session.advanceToDay(10);

    const state = session.getStateForDay(5);
    expect(state).toBeTruthy();
    const context = buildScenarioDecisionContext({
      scenario,
      day: 5,
      currentState: state!,
      prediction: session.getPredictionForDay(5),
    });
    const leading = context.decisionSituation.leadingAlternativeId;
    expect(leading).toBeTruthy();
    const leadingAction = humanActionForAlternativeId(leading!);
    expect(leadingAction).toBeTruthy();

    const agreed = session.buildDecisionRecord({
      recordId: 'rec-agree',
      timestamp: '2026-01-05T00:00:00.000Z',
      simulationDay: 5,
      action: leadingAction!,
      rationale: 'Selected the Aegis leading alternative for this decision day.',
      decisionMaker: 'operator-1',
      selectedAlternativeId: leading,
    });
    const diverged = session.buildDecisionRecord({
      recordId: 'rec-diverge',
      timestamp: '2026-01-06T00:00:00.000Z',
      simulationDay: 6,
      action: 'shut-down',
      rationale: 'Chose a shutdown despite a different Aegis recommendation.',
      decisionMaker: 'operator-1',
    });

    expect(agreed.humanDecision.selectedAlternativeId).toBe(leading);
    expect(agreed.humanDecision.differedFromAegis).toBe(false);
    expect(diverged.humanDecision.selectedAlternativeId).toBe(
      alternativeIdForHumanAction('shut-down')
    );
    expect(diverged.humanDecision.differedFromAegis).toBe(true);

    const evaluation = session.evaluate([agreed, diverged]);
    expect(evaluation.numberOfDecisions).toBe(2);
    expect(evaluation.results.metrics.state.validSamples).toBe(10);
    expect(evaluation.results.metrics.decision.totalDecisions).toBe(2);
    expect(evaluation.results.metrics.decision.agreementCount).toBe(1);
    expect(evaluation.results.metrics.decision.divergenceCount).toBe(1);
  });
});
