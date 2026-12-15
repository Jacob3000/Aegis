import { describe, expect, it } from 'vitest';
import { PREDEFINED_SCENARIOS } from '../scenarioLibrary';
import { ScenarioSession } from '../session';
import { ExperimentRunner } from '../runner';

const baseScenario = PREDEFINED_SCENARIOS[1];

function shortScenario(durationDays = 20) {
  return {
    ...baseScenario,
    durationDays,
    configuration: { ...baseScenario.configuration },
  };
}

describe('ScenarioSession', () => {
  it('produces the same trajectory as the batch ExperimentRunner', () => {
    const scenario = shortScenario(25);
    const session = new ScenarioSession(scenario, 444);
    for (let day = 1; day <= scenario.durationDays; day += 1) {
      session.step();
    }
    const batch = new ExperimentRunner().runExperiment(scenario, 444);

    expect(batch.status).toBe('Completed');
    expect(session.getOperatorTimeline()).toEqual(batch.operatorTimeline);
    expect(session.getSummary()).toEqual(batch.summary);
    expect(batch.operatorTimeline).toHaveLength(scenario.durationDays);
  });

  it('is deterministic across stepped and advanceToDay execution', () => {
    const scenario = shortScenario(20);
    const stepped = new ScenarioSession(scenario, 777);
    for (let i = 0; i < scenario.durationDays; i += 1) stepped.step();

    const advanced = new ScenarioSession(scenario, 777);
    expect(advanced.advanceToDay(scenario.durationDays)).toBe(scenario.durationDays);

    expect(advanced.getOperatorTimeline()).toEqual(stepped.getOperatorTimeline());
    expect(advanced.getStateHistory()).toEqual(stepped.getStateHistory());
    expect(advanced.evaluate().results.metrics).toEqual(stepped.evaluate().results.metrics);
  });

  it('pauses and resumes, rejecting invalid transitions', () => {
    const scenario = shortScenario(5);
    const session = new ScenarioSession(scenario, 101);
    session.step();
    session.pause();
    expect(session.getLifecycle()).toBe('paused');
    expect(() => session.step()).toThrow(/resumed/i);
    session.resume();
    session.step();
    expect(session.getCurrentDay()).toBe(2);

    const complete = new ScenarioSession(scenario, 101);
    complete.advanceToDay(5);
    expect(complete.getLifecycle()).toBe('completed');
    expect(() => complete.step()).toThrow(/completed/i);
    expect(() => complete.pause()).toThrow(/completed/i);
  });

  it('restores a compact checkpoint by deterministic replay', () => {
    const scenario = shortScenario(30);
    const original = new ScenarioSession(scenario, 909);
    original.advanceToDay(10);
    original.applyAction('inspect', { decisionId: 'dec-1' });
    original.advanceToDay(18);

    const checkpoint = original.checkpoint();
    // Checkpoints must never carry evaluation-only GroundTruth.
    expect(JSON.stringify(checkpoint)).not.toContain('groundTruth');

    const restored = ScenarioSession.fromCheckpoint(
      JSON.parse(JSON.stringify(checkpoint))
    );
    expect(restored.getCurrentDay()).toBe(18);
    expect(restored.getActions()).toEqual(original.getActions());

    original.advanceToDay(30);
    restored.advanceToDay(30);
    expect(restored.getOperatorTimeline()).toEqual(original.getOperatorTimeline());
    expect(restored.getStateHistory()).toEqual(original.getStateHistory());
    // Prediction `timestamp` is wall-clock metadata emitted by the predictor;
    // the simulated forecast content must still match exactly.
    const withoutTimestamp = (list: Array<{ timestamp?: string }>) =>
      list.map(({ timestamp: _timestamp, ...rest }) => rest);
    expect(withoutTimestamp(restored.getPredictionHistory())).toEqual(
      withoutTimestamp(original.getPredictionHistory())
    );
  });

  it('applies maintenance as a simulated physical effect and changes the outcome', () => {
    const scenario = shortScenario(30);
    const control = new ScenarioSession(scenario, 123);
    control.advanceToDay(30);

    const acted = new ScenarioSession(scenario, 123);
    acted.advanceToDay(10);
    const record = acted.applyAction('schedule-maintenance', { decisionId: 'dec-maint' });
    expect(record.effect).toBe('Physical Intervention');
    expect(record.applyAtDay).toBe(11);
    acted.advanceToDay(30);

    const controlFinal = control.getGroundTruth()[control.getGroundTruth().length - 1].degradation;
    const actedFinal = acted.getGroundTruth()[acted.getGroundTruth().length - 1].degradation;
    expect(actedFinal).toBeLessThan(controlFinal);
  });

  it('models reduce-load and shut-down as persistent operational directives', () => {
    const control = new ScenarioSession(shortScenario(20), 55);
    control.advanceToDay(20);

    const reduced = new ScenarioSession(shortScenario(20), 55);
    reduced.advanceToDay(5);
    const reduceRecord = reduced.applyAction('reduce-load', { decisionId: 'dec-reduce' });
    expect(reduceRecord.effect).toBe('reduce-load');
    reduced.advanceToDay(20);

    const shutdown = new ScenarioSession(shortScenario(20), 55);
    shutdown.advanceToDay(5);
    const shutdownRecord = shutdown.applyAction('shut-down', { decisionId: 'dec-shutdown' });
    expect(shutdownRecord.effect).toBe('shut-down');
    shutdown.advanceToDay(20);

    const finalDegradation = (session: ScenarioSession) => {
      const truth = session.getGroundTruth();
      return truth[truth.length - 1].degradation;
    };

    expect(finalDegradation(reduced)).toBeLessThan(finalDegradation(control));
    expect(finalDegradation(shutdown)).toBeLessThan(finalDegradation(reduced));
  });

  it('replays operational directives exactly from a checkpoint', () => {
    const scenario = shortScenario(20);
    const original = new ScenarioSession(scenario, 77);
    original.advanceToDay(6);
    original.applyAction('reduce-load', { decisionId: 'dec-reduce' });
    original.advanceToDay(12);

    const restored = ScenarioSession.fromCheckpoint(original.checkpoint());
    restored.advanceToDay(20);
    original.advanceToDay(20);

    expect(restored.getActions()).toEqual(original.getActions());
    expect(restored.evaluate().results.metrics).toEqual(original.evaluate().results.metrics);
  });

  it('fails explicitly for actions without a modelled effect', () => {
    const scenario = shortScenario(10);
    const session = new ScenarioSession(scenario, 55);
    session.step();
    expect(() => session.applyAction('other')).toThrow(/not supported/i);
  });

  it('restores an exact full snapshot without replay', () => {
    const scenario = shortScenario(20);
    const original = new ScenarioSession(scenario, 321);
    original.advanceToDay(7);
    const snapshot = original.snapshot();
    const restored = ScenarioSession.fromSnapshot(snapshot);
    original.advanceToDay(20);
    restored.advanceToDay(20);
    expect(restored.getOperatorTimeline()).toEqual(original.getOperatorTimeline());
    expect(restored.evaluate().results.metrics).toEqual(original.evaluate().results.metrics);
  });
});
