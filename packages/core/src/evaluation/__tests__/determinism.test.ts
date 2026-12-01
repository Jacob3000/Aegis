import { describe, it, expect } from 'vitest';
import { SimulationEngine } from '../../simulation/engine';
import { defaultSimulationConfig } from '../../simulation/models';
import { ExperimentRunner } from '../../experiment/runner';
import { PREDEFINED_SCENARIOS } from '../../experiment/scenarioLibrary';
import { ExperimentRun } from '../../experiment/models';

const STEP_COUNT = 60;

function stepEngine(seed: number): SimulationEngine {
  const engine = new SimulationEngine({ seed });
  for (let i = 0; i < STEP_COUNT; i++) engine.step();
  return engine;
}

function stripWallClock(run: ExperimentRun): ExperimentRun {
  const clone: ExperimentRun = JSON.parse(JSON.stringify(run));
  clone.startedAt = '';
  clone.completedAt = '';
  if (clone.evaluationRun) clone.evaluationRun.evaluationTime = '';
  return clone;
}

describe('Determinism', () => {
  it('produces identical engine state for identical seeds', () => {
    const a = stepEngine(4242);
    const b = stepEngine(4242);
    expect(a.getState()).toEqual(b.getState());
  });

  it('produces different observation streams for different seeds', () => {
    const a = stepEngine(4242);
    const b = stepEngine(9999);
    expect(a.getState().observations).not.toEqual(b.getState().observations);
  });

  it('reproduces ExperimentRunner runs excluding wall-clock metadata', () => {
    const scenario = PREDEFINED_SCENARIOS[0];
    const runA = new ExperimentRunner().runExperiment(scenario, 777);
    const runB = new ExperimentRunner().runExperiment(scenario, 777);

    expect(runA.status).toBe('Completed');
    expect(runB.status).toBe('Completed');
    expect(runA.experimentId).toBe(runB.experimentId);
    expect(runA.evaluationId).toBe(runB.evaluationId);
    expect(stripWallClock(runA)).toEqual(stripWallClock(runB));
  });

  it('reproduces seeded experiments across scenarios from the library', () => {
    for (const scenario of PREDEFINED_SCENARIOS) {
      const runA = new ExperimentRunner().runExperiment(scenario, 1234);
      const runB = new ExperimentRunner().runExperiment(scenario, 1234);
      expect(runA.status).toBe('Completed');
      expect(stripWallClock(runA)).toEqual(stripWallClock(runB));
    }
  });
});
