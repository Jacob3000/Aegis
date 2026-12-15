import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SUPPORTED_ACTIONS,
  assertDraftIsMutable,
  assertPublishable,
  buildScenarioFromDefinition,
  findVersionConflict,
  validateScenarioDefinition,
  type ScenarioDefinitionInput,
} from '../authoring';
import { defaultSimulationConfig } from '../../simulation/models';

function validInput(overrides: Partial<ScenarioDefinitionInput> = {}): ScenarioDefinitionInput {
  return {
    scenarioId: 'AUTHORED_01',
    scenarioVersion: '1.0.0',
    name: 'Authored bearing wear',
    description: 'A data-driven degradation scenario used to verify authoring validation.',
    type: 'Gradual Degradation',
    assetId: 'ast-sim-001',
    durationDays: 30,
    seed: 4242,
    configuration: {
      ...defaultSimulationConfig,
      initialDegradation: 0.1,
      baseLoad: 80,
      noiseLevels: { ...defaultSimulationConfig.noiseLevels },
    },
    ...overrides,
  };
}

describe('scenario authoring contract', () => {
  it('materialises a deterministic scenario snapshot with pinned seed and duration', () => {
    const input = validInput();
    const scenario = buildScenarioFromDefinition(input, '2026-12-01T00:00:00.000Z');
    expect(scenario).toMatchObject({
      scenarioId: 'AUTHORED_01',
      scenarioVersion: '1.0.0',
      durationDays: 30,
      seed: 4242,
      status: 'Ready',
      createdAt: '2026-12-01T00:00:00.000Z',
    });
    expect(scenario.configuration).toMatchObject({
      scenarioId: 'AUTHORED_01',
      seed: 4242,
      simulationDuration: 30,
    });
  });

  it('defaults supported actions to exactly the simulator-supported vocabulary', () => {
    expect(DEFAULT_SUPPORTED_ACTIONS).not.toContain('other');
    expect(DEFAULT_SUPPORTED_ACTIONS).toContain('reduce-load');
    expect(() => validateScenarioDefinition(validInput())).not.toThrow();
  });

  it('rejects unsupported, duplicate or empty action capabilities', () => {
    expect(() =>
      validateScenarioDefinition(
        validInput({ supportedActions: ['inspect', 'other'] })
      )
    ).toThrow(/not supported by the deterministic simulator/);
    expect(() =>
      validateScenarioDefinition(validInput({ supportedActions: ['inspect', 'inspect'] }))
    ).toThrow(/Duplicate supported action/);
    expect(() => validateScenarioDefinition(validInput({ supportedActions: [] }))).toThrow(
      /at least one action/
    );
  });

  it('rejects out-of-range timing, seed and configuration values', () => {
    expect(() => validateScenarioDefinition(validInput({ durationDays: 121 }))).toThrow(
      /durationDays/
    );
    expect(() => validateScenarioDefinition(validInput({ seed: -1 }))).toThrow(/seed/);
    expect(() =>
      validateScenarioDefinition(
        validInput({ decisionWindowDays: 31 })
      )
    ).toThrow(/decisionWindowDays/);
    expect(() =>
      validateScenarioDefinition(
        validInput({
          configuration: {
            ...validInput().configuration,
            initialDegradation: 1.2,
          },
        })
      )
    ).toThrow(/initialDegradation/);
  });

  it('requires a sudden-degradation day and valid sensor targets', () => {
    expect(() =>
      validateScenarioDefinition(
        validInput({
          configuration: {
            ...validInput().configuration,
            degradationProfile: 'Sudden',
          },
        })
      )
    ).toThrow(/suddenDegradationDay/);

    expect(() =>
      validateScenarioDefinition(
        validInput({
          configuration: {
            ...validInput().configuration,
            sensorAvailability: {
              dropoutProbability: 0.1,
              prolongedDropoutDay: 3,
              prolongedDropoutDuration: 5,
              targetSensors: ['Bearing'],
            },
          },
        })
      )
    ).toThrow(/Unknown target sensor/);
  });

  it('enforces immutable version state transitions and unique versions', () => {
    expect(() => assertDraftIsMutable('draft')).not.toThrow();
    expect(() => assertDraftIsMutable('published')).toThrow(/only drafts can be edited/);
    expect(() => assertPublishable('archived')).toThrow(/only drafts can be published/);

    const existing = [
      { _id: 'a', scenarioId: 'AUTHORED_01', scenarioVersion: '1.0.0', status: 'published' },
      { _id: 'b', scenarioId: 'AUTHORED_01', scenarioVersion: '1.1.0', status: 'draft' },
    ];
    expect(findVersionConflict(existing, 'AUTHORED_01', '1.0.0')).toBe('a');
    expect(findVersionConflict(existing, 'AUTHORED_01', '1.1.0', 'b')).toBeNull();
    expect(findVersionConflict(existing, 'AUTHORED_02', '1.0.0')).toBeNull();
  });
});
