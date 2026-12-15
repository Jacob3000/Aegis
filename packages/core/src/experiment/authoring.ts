import type { SimulationConfig } from '../simulation/models';
import type { HumanAction } from './actions';
import { SUPPORTED_HUMAN_ACTIONS } from './actions';
import type { Scenario } from './models';

/**
 * Authoring contract for data-driven Scenario Lab definitions.
 *
 * A definition may only recombine primitives the deterministic simulator
 * already understands (Scenario capability matrix §3.3). Adding a new
 * physical primitive still requires an engine extension and tests; adding a
 * new scenario that reuses these primitives requires no engine change.
 */
export interface ScenarioDefinitionInput {
  scenarioId: string;
  scenarioVersion: string;
  name: string;
  description: string;
  type: string;
  assetId: string;
  durationDays: number;
  seed: number;
  configuration: SimulationConfig;
  decisionWindowDays?: number;
  supportedActions?: HumanAction[];
  category?: string;
  tags?: string[];
}

export type ScenarioDefinitionStatus = 'draft' | 'published' | 'archived';

export const DEFAULT_SUPPORTED_ACTIONS: HumanAction[] = [...SUPPORTED_HUMAN_ACTIONS];

const SENSOR_CHANNELS = ['Vibration', 'Temperature', 'Speed', 'Load', 'Stress', 'Power'];

function requireText(value: string, name: string, maxLength: number): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }
  if (value.trim().length > maxLength) {
    throw new Error(`${name} must be at most ${maxLength} characters`);
  }
}

function requireIntegerInRange(value: number, name: string, min: number, max: number): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer from ${min} to ${max}`);
  }
}

function requireFiniteInRange(value: number, name: string, min: number, max: number): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new Error(`${name} must be a finite number from ${min} to ${max}`);
  }
}

function validateConfiguration(config: SimulationConfig, durationDays: number): void {
  if (config === null || typeof config !== 'object') {
    throw new Error('configuration must be an object');
  }
  const allowedKeys = new Set([
    'scenarioId',
    'runId',
    'seed',
    'initialDegradation',
    'baseLoad',
    'k',
    'p',
    'noiseLevels',
    'degradationProfile',
    'suddenDegradationDay',
    'loadProfile',
    'sensorAvailability',
    'conflictingEvidence',
    'simulationDuration',
    'closedLoopInspection',
    'inspectionValidityDays',
    'inspectionQuality',
  ]);
  for (const key of Object.keys(config as unknown as Record<string, unknown>)) {
    if (!allowedKeys.has(key)) {
      throw new Error(
        `configuration.${key} is not a supported simulator primitive; authoring cannot invent engine fields`
      );
    }
  }
  requireFiniteInRange(config.initialDegradation, 'configuration.initialDegradation', 0, 1);
  requireFiniteInRange(config.baseLoad, 'configuration.baseLoad', 1, 200);
  requireFiniteInRange(config.k, 'configuration.k', 0, 1);
  requireFiniteInRange(config.p, 'configuration.p', 0, 10);

  const noise = config.noiseLevels;
  if (noise === null || typeof noise !== 'object') {
    throw new Error('configuration.noiseLevels must be an object');
  }
  const noiseKeys = new Set(['vibration', 'temperature', 'speed', 'load', 'stress', 'power']);
  for (const key of Object.keys(noise as unknown as Record<string, unknown>)) {
    if (!noiseKeys.has(key)) {
      throw new Error(`configuration.noiseLevels.${key} is not a supported sensor channel`);
    }
  }
  for (const channel of ['vibration', 'temperature', 'speed', 'load', 'stress', 'power'] as const) {
    requireFiniteInRange(noise[channel], `configuration.noiseLevels.${channel}`, 0, 10_000);
  }

  if (
    config.degradationProfile !== undefined &&
    !['Gradual', 'Accelerating', 'Sudden'].includes(config.degradationProfile)
  ) {
    throw new Error('configuration.degradationProfile must be Gradual, Accelerating or Sudden');
  }
  if (config.degradationProfile === 'Sudden') {
    if (config.suddenDegradationDay === undefined) {
      throw new Error('configuration.suddenDegradationDay is required for a Sudden profile');
    }
    requireIntegerInRange(
      config.suddenDegradationDay,
      'configuration.suddenDegradationDay',
      1,
      durationDays
    );
  }
  if (config.loadProfile !== undefined && !['Stable', 'High'].includes(config.loadProfile)) {
    throw new Error('configuration.loadProfile must be Stable or High');
  }

  const availability = config.sensorAvailability;
  if (availability !== undefined) {
    const availabilityKeys = new Set([
      'dropoutProbability',
      'prolongedDropoutDay',
      'prolongedDropoutDuration',
      'targetSensors',
    ]);
    for (const key of Object.keys(availability as unknown as Record<string, unknown>)) {
      if (!availabilityKeys.has(key)) {
        throw new Error(
          `configuration.sensorAvailability.${key} is not a supported availability field`
        );
      }
    }
    requireFiniteInRange(
      availability.dropoutProbability,
      'configuration.sensorAvailability.dropoutProbability',
      0,
      1
    );
    if (availability.prolongedDropoutDay !== undefined) {
      requireIntegerInRange(
        availability.prolongedDropoutDay,
        'configuration.sensorAvailability.prolongedDropoutDay',
        1,
        durationDays
      );
    }
    if (availability.prolongedDropoutDuration !== undefined) {
      requireIntegerInRange(
        availability.prolongedDropoutDuration,
        'configuration.sensorAvailability.prolongedDropoutDuration',
        1,
        durationDays
      );
    }
    if (
      (availability.prolongedDropoutDay === undefined) !==
      (availability.prolongedDropoutDuration === undefined)
    ) {
      throw new Error(
        'configuration.sensorAvailability requires both prolongedDropoutDay and prolongedDropoutDuration'
      );
    }
    if (availability.targetSensors !== undefined) {
      if (!Array.isArray(availability.targetSensors) || availability.targetSensors.length === 0) {
        throw new Error('configuration.sensorAvailability.targetSensors must be a non-empty array');
      }
      for (const sensor of availability.targetSensors) {
        if (!SENSOR_CHANNELS.includes(sensor)) {
          throw new Error(
            `Unknown target sensor "${sensor}"; expected one of ${SENSOR_CHANNELS.join(', ')}`
          );
        }
      }
    }
  }
}

function validateSupportedActions(actions: HumanAction[]): void {
  if (!Array.isArray(actions) || actions.length === 0) {
    throw new Error('supportedActions must contain at least one action');
  }
  const seen = new Set<string>();
  for (const action of actions) {
    if (!SUPPORTED_HUMAN_ACTIONS.has(action)) {
      throw new Error(
        `Action "${action}" is not supported by the deterministic simulator; authoring may only declare supported actions`
      );
    }
    if (seen.has(action)) {
      throw new Error(`Duplicate supported action "${action}"`);
    }
    seen.add(action);
  }
}

/**
 * Validate an authoring input before it is persisted. Rejects configurations
 * the simulator cannot represent deterministically, unsupported action
 * capabilities and out-of-range timing values.
 */
export function validateScenarioDefinition(input: ScenarioDefinitionInput): void {
  if (!/^[A-Za-z0-9_-]{3,64}$/.test(input.scenarioId)) {
    throw new Error('scenarioId must be 3–64 characters of letters, digits, underscores or hyphens');
  }
  if (!/^[A-Za-z0-9._-]{1,32}$/.test(input.scenarioVersion)) {
    throw new Error('scenarioVersion must be 1–32 characters of letters, digits, dots, underscores or hyphens');
  }
  requireText(input.name, 'name', 120);
  requireText(input.description, 'description', 2_000);
  requireText(input.type, 'type', 100);
  requireText(input.assetId, 'assetId', 100);
  requireIntegerInRange(input.durationDays, 'durationDays', 1, 120);
  requireIntegerInRange(input.seed, 'seed', 0, Number.MAX_SAFE_INTEGER);

  if (input.decisionWindowDays !== undefined) {
    requireIntegerInRange(input.decisionWindowDays, 'decisionWindowDays', 1, input.durationDays);
  }
  if (input.category !== undefined) requireText(input.category, 'category', 80);
  if (input.tags !== undefined) {
    if (!Array.isArray(input.tags) || input.tags.length > 10) {
      throw new Error('tags must be an array of at most 10 entries');
    }
    input.tags.forEach((tag, index) => requireText(tag, `tags[${index}]`, 40));
  }

  validateConfiguration(input.configuration, input.durationDays);
  validateSupportedActions(input.supportedActions ?? DEFAULT_SUPPORTED_ACTIONS);
}

/**
 * Materialise a validated definition into the immutable Scenario snapshot the
 * deterministic engine consumes. Seed, scenarioId and duration are pinned into
 * the configuration so session replay never depends on mutable authoring rows.
 */
export function buildScenarioFromDefinition(
  input: ScenarioDefinitionInput,
  createdAt = '1970-01-01T00:00:00.000Z'
): Scenario {
  validateScenarioDefinition(input);
  const configuration: SimulationConfig = {
    ...input.configuration,
    scenarioId: input.scenarioId,
    seed: input.seed,
    simulationDuration: input.durationDays,
    noiseLevels: { ...input.configuration.noiseLevels },
    ...(input.configuration.sensorAvailability
      ? {
          sensorAvailability: {
            ...input.configuration.sensorAvailability,
            ...(input.configuration.sensorAvailability.targetSensors
              ? {
                  targetSensors: [...input.configuration.sensorAvailability.targetSensors],
                }
              : {}),
          },
        }
      : {}),
  };
  return {
    scenarioId: input.scenarioId,
    name: input.name.trim(),
    description: input.description.trim(),
    assetId: input.assetId.trim(),
    durationDays: input.durationDays,
    seed: input.seed,
    scenarioVersion: input.scenarioVersion,
    createdAt,
    status: 'Ready',
    configuration,
    type: input.type.trim(),
    decisionWindowDays: input.decisionWindowDays,
  };
}

/**
 * Published versions are immutable and a scenario has at most one active
 * published version. Returns the conflicting document id, if any.
 */
export function findVersionConflict(
  existing: Array<{ _id: string; scenarioId: string; scenarioVersion: string; status: string }>,
  scenarioId: string,
  scenarioVersion: string,
  ignoreId?: string
): string | null {
  const conflict = existing.find(
    (row) =>
      row._id !== ignoreId &&
      row.scenarioId === scenarioId &&
      row.scenarioVersion === scenarioVersion
  );
  return conflict?._id ?? null;
}

export function assertDraftIsMutable(status: ScenarioDefinitionStatus): void {
  if (status !== 'draft') {
    throw new Error(`Scenario definition is "${status}" — only drafts can be edited`);
  }
}

export function assertPublishable(status: ScenarioDefinitionStatus): void {
  if (status !== 'draft') {
    throw new Error(`Scenario definition is "${status}" — only drafts can be published`);
  }
}

export function assertArchivable(status: ScenarioDefinitionStatus): void {
  if (status === 'archived') {
    throw new Error('Scenario definition is already archived');
  }
}
