import { InterventionType, InterventionStatus } from '../domain/intervention';
import { InspectionResult, InspectionQualityMode } from '../domain/models';

export interface SimulationInterventionState {
  interventionId: string;
  type: InterventionType;
  targetAssetId: string;
  startDay: number;
  endDay?: number;
  status: InterventionStatus;
  parameters?: Record<string, any>;
  sourceDecisionId: string;
}

export interface SimulationConfig {
  scenarioId: string;
  runId: string;
  seed: number;
  initialDegradation: number;
  baseLoad: number;
  k: number;
  p: number;
  noiseLevels: {
    vibration: number;
    temperature: number;
    speed: number;
    load: number;
    stress: number;
    power: number;
  };
  degradationProfile?: 'Gradual' | 'Accelerating' | 'Sudden';
  suddenDegradationDay?: number;
  loadProfile?: 'Stable' | 'High';
  sensorAvailability?: {
    dropoutProbability: number;
    prolongedDropoutDay?: number;
    prolongedDropoutDuration?: number;
    targetSensors?: string[];
  };
  conflictingEvidence?: boolean;
  simulationDuration?: number;
  closedLoopInspection?: boolean;
  inspectionValidityDays?: number;
  inspectionQuality?: InspectionQualityMode;
}
export const defaultSimulationConfig: SimulationConfig = {
  scenarioId: 'TURBINE-BEARING-001',
  runId: 'RUN-0001',
  seed: 12345,
  initialDegradation: 0.05,
  baseLoad: 75,
  k: 0.005,
  p: 2.0,
  noiseLevels: {
    vibration: 0.5,
    temperature: 2.0,
    speed: 15,
    load: 3.0,
    stress: 8.0,
    power: 20.0
  },
  closedLoopInspection: false,
  inspectionQuality: 'Standard'
};

export type OperatingRegime = 'Normal' | 'High' | 'Low' | 'Maintenance';

/**
 * Operational directives model human actions that change how the asset is
 * operated rather than performing a physical intervention. They persist until
 * the scenario ends (or are superseded by a later directive).
 */
export interface OperationalDirective {
  directiveId: string;
  type: 'reduce-load' | 'shut-down';
  startDay: number;
  sourceDecisionId?: string;
}

export interface GroundTruth {
  day: number;
  degradation: number; // 0 to 1
  stage: 'Healthy' | 'Early degradation' | 'Moderate degradation' | 'Severe degradation' | 'Critical';
  load: number;
  temperature: number;
  stress: number;
  speed: number;
  power: number;
  isFailed: boolean;
  regime: OperatingRegime;
}
export interface SensorObservation {
  id: string;
  type: string;
  value: number | null;
  unit: string;
  timestamp: string; // ISO date or "Day X"
  day: number;
  quality: 'High' | 'Medium' | 'Low' | 'Unavailable';
  availability: 'Available' | 'Unavailable';
}
export interface SimulationState {
  day: number;
  config: SimulationConfig;
  groundTruth: GroundTruth[];
  observations: SensorObservation[][]; // array of daily observation sets
  inspectionResults?: InspectionResult[];
  events: SimulationEvent[];
  activeInterventions: SimulationInterventionState[];
  operationalDirectives?: OperationalDirective[];
  isPaused: boolean;
}
export interface SimulationEvent {
  eventId?: string;
  day: number;
  message: string;
  type: 'info' | 'warning' | 'error';
  eventType?: 'Monitor' | 'InspectionScheduled' | 'InspectionCompleted' | 'MaintenanceScheduled' | 'MaintenanceCompleted' | 'Generic';
  interventionId?: string;
  decisionId?: string;
  assetId?: string;
}
