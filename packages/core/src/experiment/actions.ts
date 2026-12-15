import { InterventionType } from '../domain/intervention';

/**
 * Human action vocabulary for Scenario Lab. Deliberately distinct from
 * Aegis's action posture (observe/investigate/prepare/act/escalate) and from
 * Aegis's recommendation.
 */
export type HumanAction =
  | 'continue-operating'
  | 'inspect'
  | 'schedule-maintenance'
  | 'repair-component'
  | 'replace-component'
  | 'reduce-load'
  | 'shut-down'
  | 'escalate'
  | 'other';

export type ScenarioActionEffect =
  | InterventionType
  | 'reduce-load'
  | 'shut-down'
  | 'none';

export interface ScenarioActionRecord {
  actionId: string;
  action: HumanAction;
  decisionId?: string;
  rationale?: string;
  /** Simulation day on which the effect begins (decision day + 1). */
  applyAtDay: number;
  effect: ScenarioActionEffect;
  appliedAt: string;
}

/** Actions the deterministic simulator can model today. */
export const SUPPORTED_HUMAN_ACTIONS: ReadonlySet<HumanAction> = new Set<HumanAction>([
  'continue-operating',
  'inspect',
  'schedule-maintenance',
  'repair-component',
  'replace-component',
  'reduce-load',
  'shut-down',
  'escalate',
]);

export const ACTION_EFFECTS: Record<HumanAction, ScenarioActionEffect> = {
  'continue-operating': 'none',
  inspect: 'Information Gathering',
  'schedule-maintenance': 'Physical Intervention',
  'repair-component': 'Physical Intervention',
  'replace-component': 'Physical Intervention',
  'reduce-load': 'reduce-load',
  'shut-down': 'shut-down',
  escalate: 'Monitor',
  other: 'none',
};
