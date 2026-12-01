import { Scenario } from './models';
import { SimulationConfig } from '../simulation/models';

/**
 * Authoring timestamp of the predefined scenario library.
 * Module-load wall-clock time was replaced with this constant so library
 * metadata is deterministic across runs (slice 2 determinism policy).
 */
const SCENARIO_LIBRARY_AUTHORED_AT = '2026-11-30T00:00:00.000Z';

function createBaseConfig(seed: number): SimulationConfig {
  return {
    scenarioId: '',
    runId: '',
    seed,
    initialDegradation: 0.1,
    baseLoad: 75,
    k: 0.005,
    p: 1.5,
    noiseLevels: {
      vibration: 0.1,
      temperature: 1.0,
      speed: 2.0,
      load: 1.0,
      stress: 2.0,
      power: 5.0
    },
    degradationProfile: 'Gradual',
    sensorAvailability: { dropoutProbability: 0.01 },
    conflictingEvidence: false
  };
}

export const PREDEFINED_SCENARIOS: Scenario[] = [
  {
    scenarioId: 'SCENARIO_01',
    name: 'Healthy Stable Asset',
    description: 'Degradation remains stable, load normal, sensors mostly available.',
    assetId: 'ast-sim-001',
    durationDays: 100,
    seed: 1001,
    scenarioVersion: 'scenario-v0.1',
    createdAt: SCENARIO_LIBRARY_AUTHORED_AT,
    status: 'Ready',
    type: 'Healthy Stable',
    configuration: {
      ...createBaseConfig(1001),
      initialDegradation: 0.05,
      k: 0.0005,
      degradationProfile: 'Gradual'
    }
  },
  {
    scenarioId: 'SCENARIO_02',
    name: 'Gradual Degradation',
    description: 'Degradation increases gradually over time.',
    assetId: 'ast-sim-001',
    durationDays: 100,
    seed: 1002,
    scenarioVersion: 'scenario-v0.1',
    createdAt: SCENARIO_LIBRARY_AUTHORED_AT,
    status: 'Ready',
    type: 'Gradual Degradation',
    configuration: {
      ...createBaseConfig(1002),
      initialDegradation: 0.1,
      k: 0.005,
      degradationProfile: 'Gradual'
    }
  },
  {
    scenarioId: 'SCENARIO_03',
    name: 'Accelerating Degradation',
    description: 'Degradation increases at an accelerating rate.',
    assetId: 'ast-sim-001',
    durationDays: 100,
    seed: 1003,
    scenarioVersion: 'scenario-v0.1',
    createdAt: SCENARIO_LIBRARY_AUTHORED_AT,
    status: 'Ready',
    type: 'Accelerating Degradation',
    configuration: {
      ...createBaseConfig(1003),
      initialDegradation: 0.1,
      k: 0.005,
      degradationProfile: 'Accelerating'
    }
  },
  {
    scenarioId: 'SCENARIO_04',
    name: 'High Load Without Significant Degradation',
    description: 'Operating load increases significantly, but degradation remains low.',
    assetId: 'ast-sim-001',
    durationDays: 100,
    seed: 1004,
    scenarioVersion: 'scenario-v0.1',
    createdAt: SCENARIO_LIBRARY_AUTHORED_AT,
    status: 'Ready',
    type: 'High Load Healthy',
    configuration: {
      ...createBaseConfig(1004),
      initialDegradation: 0.05,
      k: 0.0005,
      loadProfile: 'High'
    }
  },
  {
    scenarioId: 'SCENARIO_05',
    name: 'Sensor Dropout',
    description: 'Controlled sensor availability degradation (prolonged dropout).',
    assetId: 'ast-sim-001',
    durationDays: 100,
    seed: 1005,
    scenarioVersion: 'scenario-v0.1',
    createdAt: SCENARIO_LIBRARY_AUTHORED_AT,
    status: 'Ready',
    type: 'Sensor Dropout',
    configuration: {
      ...createBaseConfig(1005),
      sensorAvailability: {
        dropoutProbability: 0.05,
        prolongedDropoutDay: 40,
        prolongedDropoutDuration: 20,
        targetSensors: ['Vibration']
      }
    }
  },
  {
    scenarioId: 'SCENARIO_06',
    name: 'Conflicting Sensor Evidence',
    description: 'Vibration suggests degradation, thermal remains normal.',
    assetId: 'ast-sim-001',
    durationDays: 100,
    seed: 1006,
    scenarioVersion: 'scenario-v0.1',
    createdAt: SCENARIO_LIBRARY_AUTHORED_AT,
    status: 'Ready',
    type: 'Conflicting Evidence',
    configuration: {
      ...createBaseConfig(1006),
      k: 0.005,
      conflictingEvidence: true
    }
  },
  {
    scenarioId: 'SCENARIO_07',
    name: 'Sudden Degradation',
    description: 'Asset transitions rapidly from healthy toward degraded.',
    assetId: 'ast-sim-001',
    durationDays: 100,
    seed: 1007,
    scenarioVersion: 'scenario-v0.1',
    createdAt: SCENARIO_LIBRARY_AUTHORED_AT,
    status: 'Ready',
    type: 'Sudden Degradation',
    configuration: {
      ...createBaseConfig(1007),
      initialDegradation: 0.1,
      k: 0.001,
      degradationProfile: 'Sudden',
      suddenDegradationDay: 50
    }
  },
  {
    scenarioId: 'SCENARIO_08',
    name: 'Late Information / Limited Decision Window',
    description: 'Deterioration occurs while available decision time becomes short.',
    assetId: 'ast-sim-001',
    durationDays: 100,
    seed: 1008,
    scenarioVersion: 'scenario-v0.1',
    createdAt: SCENARIO_LIBRARY_AUTHORED_AT,
    status: 'Ready',
    type: 'Limited Decision Window',
    configuration: {
      ...createBaseConfig(1008),
      initialDegradation: 0.1,
      k: 0.01,
      sensorAvailability: {
        dropoutProbability: 0,
        prolongedDropoutDay: 20,
        prolongedDropoutDuration: 40,
        targetSensors: ['Vibration']
      }
    }
  }
];
