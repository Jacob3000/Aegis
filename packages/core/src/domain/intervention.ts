export type InterventionType = 'Monitor' | 'Information Gathering' | 'Physical Intervention';

export type InterventionStatus = 'Pending' | 'Scheduled' | 'Applied' | 'Completed' | 'Cancelled';

export interface Intervention {
  interventionId: string;
  decisionId: string; // References the DecisionRecord or HumanDecision ID
  simulationDay: number;
  interventionType: InterventionType;
  targetAssetId: string;
  requestedAt: string;
  status: InterventionStatus;
  parameters?: Record<string, any>;
  sourceAlternativeId?: string;
}
