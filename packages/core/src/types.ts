export type DecisionState =
  | 'Emerging'
  | 'Needs Attention'
  | 'Under Investigation'
  | 'Recommendation Ready'
  | 'Awaiting Decision'
  | 'Accepted'
  | 'Modified'
  | 'Overridden'
  | 'Executed'
  | 'Outcome Observed'
  | 'Evaluated'
  | 'Learning';

export type DecisionPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export interface Evidence {
  id: string;
  type: 'Sensor' | 'Inspection' | 'Model' | 'Historical' | 'Context';
  title: string;
  description: string;
  timestamp: string;
  impactOnConfidence: 'Positive' | 'Negative' | 'Neutral';
}

export interface Alternative {
  id: string;
  title: string;
  description: string;
  riskProfile: 'Low' | 'Medium' | 'High';
  costImpact: 'Low' | 'Medium' | 'High' | 'Extreme';
  tradeOffs: string[];
}

export interface Recommendation {
  id: string;
  action: string;
  whyNow: string;
  consequenceOfInaction: string;
  confidence: number; // 0-100
  uncertaintyDrivers: string[];
  missingInformation: string[];
}

export interface InformationGap {
  id: string;
  description: string;
  expectedValue: 'Low' | 'Medium' | 'High';
  valueReasoning: string;
}

export interface ReasoningNode {
  id: string;
  timestamp: string;
  event: string;
  type: 'Observation' | 'Belief Update' | 'Evidence' | 'Human Intervention' | 'Recommendation Change';
  details: string;
}

export interface AssetEvidence {
  id: string;
  name: string;
  value: string;
  trend: 'up' | 'down' | 'stable';
  relevance: string;
  dataQuality: 'High' | 'Medium' | 'Low' | 'Limited';
  lastUpdate: string;
}

export interface AssetHistoryEvent {
  id: string;
  date: string;
  type: 'Maintenance' | 'Inspection' | 'Observation' | 'Decision' | 'Failure';
  title: string;
  description: string;
}

export interface AssetObject {
  id: string;
  name: string;
  type: string;
  location: string;
  currentState: 'Healthy' | 'Stable' | 'Changing' | 'Degrading' | 'Critical' | 'Unknown';
  stateConfidence: number;
  stateExplanation: string;
  missionContext: {
    role: string;
    impact: 'Critical' | 'Very High' | 'High' | 'Medium' | 'Low';
  };
  openDecisionIds: string[];
  evidenceSummary: AssetEvidence[];
  informationGaps: InformationGap[];
  history: AssetHistoryEvent[];
}

export interface EpistemicEvidence {
  id: string;
  category: 'Observation' | 'Derived' | 'Interpretation' | 'Prediction' | 'Assumption' | 'Human Knowledge';
  title: string;
  description: string;
  provenance?: {
    source: string;
    timestamp: string;
    method: string;
    dataQuality: 'High' | 'Medium' | 'Low' | 'Unknown';
    coverage: string;
    operatingContext: string;
  };
  conflictId?: string;
  decisionImpact?: 'High' | 'Medium' | 'Low';
  contributionStrength?: 'Strong' | 'Moderate' | 'Weak' | 'Contradictory';
}

export interface EpistemicConflict {
  id: string;
  evidenceIds: string[];
  description: string;
  possibleExplanation: string;
}

export interface EpistemicUncertainty {
  id: string;
  title: string;
  level: 'High' | 'Moderate' | 'Low';
  drivers: string[];
  decisionImpact: 'High' | 'Medium' | 'Low';
  impactReason: string;
  potentialInformation?: {
    name: string;
    expectedEffect: string;
    costTime: string;
  };
}

export interface EpistemicAssumption {
  id: string;
  description: string;
  whyItMatters: string;
  status: 'Active' | 'Challenged' | 'Superseded';
}

export interface EpistemicState {
  decisionId: string;
  logicalChain: {
    observation: string;
    derived: string;
    interpretation: string;
    prediction: string;
    implication: string;
  };
  evidence: EpistemicEvidence[];
  conflicts: EpistemicConflict[];
  uncertainties: EpistemicUncertainty[];
  assumptions: EpistemicAssumption[];
  confidenceEvolution: { timestamp: string; value: number; trigger: string }[];
}

export type ReasoningEventType = 'Observation' | 'Evidence' | 'Interpretation' | 'Belief Update' | 'Prediction Update' | 'Recommendation Change' | 'Human Input' | 'Decision' | 'Outcome' | 'Learning';

export interface ReasoningEventFull {
  id: string;
  timestamp: string;
  type: ReasoningEventType;
  title: string;
  description: string;
  isContradictory?: boolean;
  
  beliefBefore?: string;
  beliefAfter?: string;
  confidenceBefore?: number;
  confidenceAfter?: number;
  reasoningChangeExplanation?: string;
  
  analyticalDetails?: {
    prior?: string;
    posterior?: string;
    modelVersion?: string;
  };
  
  humanSource?: string;
  
  recommendationBefore?: string;
  recommendationAfter?: string;
  decisionWindowChange?: string;
}

export interface ReasoningState {
  decisionId: string;
  summary: string;
  currentBelief: {
    estimate: string;
    confidence: number;
    recommendation: string;
  };
  timeline: ReasoningEventFull[];
  decisionBoundaries: {
    condition: string;
    resultingAction: string;
  }[];
}

export interface MissionObjective {
  id: string;
  title: string;
  description: string;
  importance: 'Critical' | 'High' | 'Medium' | 'Low';
  affectedDecisionsCount: number;
}

export interface NonNegotiable {
  id: string;
  title: string;
  description: string;
  type: 'Safety' | 'Regulatory' | 'Operating Standard';
}

export interface TradeOff {
  id: string;
  accepted: string;
  inExchangeFor: string;
  context: string;
}

export interface RiskProfile {
  category: string;
  tolerance: 'Very Low' | 'Low' | 'Moderate' | 'High';
  description: string;
}

export interface ResourceConstraint {
  id: string;
  resource: string;
  constraint: string;
  impact: string;
}

export interface OperatingScenario {
  id: string;
  name: string;
  isActive: boolean;
  priorityShift: string;
}

export interface MissionContext {
  name: string;
  description: string;
  lastUpdated: string;
  updatedBy: string;
  scenarios: OperatingScenario[];
  nonNegotiables: NonNegotiable[];
  objectives: MissionObjective[];
  tradeOffs: TradeOff[];
  riskProfiles: RiskProfile[];
  resourceConstraints: ResourceConstraint[];
}

export type DecisionAction = 'Accept' | 'Modify' | 'Override' | 'Request Info' | 'Defer';

export type TechnicalDepth = 'Essential' | 'Balanced' | 'Detailed' | 'Full Analytical';
export type InformationStyle = 'Action-First' | 'Evidence-First' | 'Risk-First' | 'Balanced';

export interface UserPreferences {
  technicalDepth: TechnicalDepth;
  informationStyle: InformationStyle;
  adaptivePresentation: boolean;
  learnFromInteraction: boolean;
}

export interface Organization {
  id: string;
  name: string;
  industry: string;
}

export interface UserProfile {
  id: string; // Internal or Clerk ID
  clerkUserId?: string; // Explicit mapping to Clerk
  name: string;
  email: string;
  roles: string[];
  responsibilities: string[];
  decisionAuthority: string[];
  preferences: UserPreferences;
  decisionStyle?: string;
  missionAlignmentConfirmed: boolean;
  assetContext: string[];
  organizationId?: string;
  onboardingCompleted?: boolean;
  onboardingStep?: number;
  createdAt?: string;
  updatedAt?: string;
  isNewUser?: boolean;
}

export interface EngineerFeedback {
  action: DecisionAction;
  reasonCategory?: string;
  reasonText?: string;
  timestamp: string;
  engineerName: string;
}

export interface OutcomeRecord {
  status: 'Expected' | 'Better than expected' | 'Worse than expected' | 'Unexpected' | 'Failure avoided' | 'Failure occurred';
  description: string;
  timestamp: string;
  actualCondition?: string;
  operationalImpact?: string;
}

export interface LearningCandidate {
  id: string;
  status: 'Needs Validation' | 'Validated' | 'Rejected' | 'Deployed' | 'Rolled Back';
  level: 'Contextual' | 'Asset Class' | 'System' | 'Engineering Knowledge';
  title: string;
  description: string;
  potentialExplanation: string;
  evidenceStrength: 'Low' | 'Moderate' | 'High';
  supportingCases: number;
  validationDetails?: string;
  beforeState?: string;
  afterState?: string;
  disagreementIdentified?: boolean;
}

export interface DecisionReview {
  evaluation: string;
  decisionQuality: 'Reasonable given evidence' | 'Poor given evidence' | 'Optimal';
  outcomeQuality: 'Expected' | 'Good' | 'Poor' | 'Neutral';
  learningCandidate?: LearningCandidate;
}

export interface DecisionObject {
  id: string;
  title: string;
  asset: string;
  missionContext: string;
  missionImpact: 'Low' | 'Medium' | 'High' | 'Very High' | 'Critical';
  whyRequiresAttention: string;
  priorityDrivers: { name: string; trend: 'up' | 'down' | 'flat' }[];
  attentionBucket: 'Act Soon' | 'Review' | 'Watch';
  isUpdated?: boolean;
  updateReason?: string;
  state: DecisionState;
  priority: DecisionPriority;
  decisionWindowHours: number;
  recommendation: Recommendation;
  alternatives: Alternative[];
  evidence: Evidence[];
  informationGaps: InformationGap[];
  technicalAnalysis?: string;
  reasoningTimeline: ReasoningNode[];
  createdAt: string;
  updatedAt: string;
  
  // Learning & Feedback
  engineerFeedback?: EngineerFeedback;
  outcome?: OutcomeRecord;
  review?: DecisionReview;
}

export interface AuthState {
  isAuthenticated: boolean;
  user: { id: string; email: string; name: string; } | null;
  organization: Organization | null;
}
