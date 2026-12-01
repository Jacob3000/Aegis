import { DecisionObject, MissionContext, AssetObject, UserProfile } from './types';

export const mockUserProfile: UserProfile = {
  id: 'usr-001',
  name: 'David Okoye',
  email: 'david.okoye@windfarmalpha.com',
  roles: [],
  responsibilities: [],
  decisionAuthority: [],
  preferences: {
    technicalDepth: 'Balanced',
    informationStyle: 'Balanced',
    adaptivePresentation: true,
    learnFromInteraction: true
  },
  missionAlignmentConfirmed: false,
  assetContext: [],
  organizationId: 'org-001',
  isNewUser: true
};

export const mockReturningProfile: UserProfile = {
  id: 'usr-002',
  name: 'David Okoye',
  email: 'david.okoye@windfarmalpha.com',
  roles: ['Maintenance Engineer'],
  responsibilities: ['Asset reliability', 'Maintenance', 'Availability'],
  decisionAuthority: ['Inspection scheduling', 'Maintenance timing', 'Repair recommendation'],
  preferences: {
    technicalDepth: 'Balanced',
    informationStyle: 'Evidence-First',
    adaptivePresentation: true,
    learnFromInteraction: true
  },
  missionAlignmentConfirmed: true,
  assetContext: ['Turbines A-F'],
  organizationId: 'org-001',
  isNewUser: false
};

export const mockAsset: AssetObject = {
  id: 'ast-001',
  name: 'Gas Turbine GT-04',
  type: 'Gas Turbine',
  location: 'Wind Farm Alpha / Baseload Power Generation Node',
  currentState: 'Degrading',
  stateConfidence: 81,
  stateExplanation: 'Current evidence suggests increasing blade degradation, primarily driven by recent vibration changes and elevated operating stress.',
  missionContext: {
    role: 'Supports 98% generation availability objective. Contributes significantly to current generation capacity.',
    impact: 'Very High'
  },
  openDecisionIds: ['dec-001'],
  evidenceSummary: [
    {
      id: 'e1',
      name: 'Bearing 2 Radial Vibration',
      value: '+18% from baseline',
      trend: 'up',
      relevance: 'Contributing to current degradation assessment. Matches known stage 3 blade distress patterns.',
      dataQuality: 'High',
      lastUpdate: '2026-08-17T22:30:00Z'
    },
    {
      id: 'e2',
      name: 'Operating Stress',
      value: 'Above historical average',
      trend: 'up',
      relevance: 'Accelerates potential mechanical fatigue. Driven by current dispatch requirements.',
      dataQuality: 'High',
      lastUpdate: '2026-08-17T22:00:00Z'
    },
    {
      id: 'e3',
      name: 'Exhaust Temperature Spread',
      value: 'Stable',
      trend: 'stable',
      relevance: 'Contradicts advanced aerodynamic stall models, introducing uncertainty.',
      dataQuality: 'High',
      lastUpdate: '2026-08-17T22:15:00Z'
    },
    {
      id: 'e4',
      name: 'Last Visual Inspection',
      value: '287 days ago',
      trend: 'stable',
      relevance: 'Current physical condition of blade root is unknown.',
      dataQuality: 'Limited',
      lastUpdate: '2025-11-03T00:00:00Z'
    }
  ],
  informationGaps: [
    {
      id: 'ig-1',
      description: 'Current blade-root condition and actual crack dimensions',
      expectedValue: 'High',
      valueReasoning: 'Direct observation could materially change the choice between continued operation, repair, and replacement.'
    }
  ],
  history: [
    {
      id: 'he-1',
      date: '2025-11-03T08:00:00Z',
      type: 'Inspection',
      title: 'Annual Borescope Inspection',
      description: 'Minor wear noted on stage 2 blades. Stage 3 clear. Asset returned to service.'
    },
    {
      id: 'he-2',
      date: '2026-03-15T12:00:00Z',
      type: 'Observation',
      title: 'Minor Vibration Deviation',
      description: 'Initial alert on bearing 2. Deemed acceptable within seasonal operational limits.'
    },
    {
      id: 'he-3',
      date: '2026-08-15T08:00:00Z',
      type: 'Observation',
      title: 'Vibration Step Change',
      description: 'Radial vibration increased from 2.1 mm/s to 4.8 mm/s.'
    },
    {
      id: 'he-4',
      date: '2026-08-16T14:00:00Z',
      type: 'Decision',
      title: 'Inspection Recommended',
      description: 'Aegis generated recommendation for immediate borescope inspection due to vibration profile and closing dispatch window.'
    }
  ]
};

export const mockMissionContext: MissionContext = {
  name: 'Baseload Power Generation Strategy',
  description: 'Maximize safe, continuous baseload generation while managing late-lifecycle degradation of critical assets.',
  lastUpdated: '2026-08-01T08:00:00Z',
  updatedBy: 'Sarah Chen (Asset Strategy Director)',
  scenarios: [
    { id: 'sc-1', name: 'Normal Operations', isActive: false, priorityShift: 'Balanced availability and cost.' },
    { id: 'sc-2', name: 'Summer Peak Dispatch', isActive: true, priorityShift: 'Generation continuity prioritized over planned maintenance costs.' },
    { id: 'sc-3', name: 'Emergency Grid Support', isActive: false, priorityShift: 'Absolute maximum output; defer all non-critical interventions.' }
  ],
  nonNegotiables: [
    { id: 'nn-1', title: 'Personnel Safety', description: 'Zero tolerance for operating conditions that expose personnel to unmitigated physical risk.', type: 'Safety' },
    { id: 'nn-2', title: 'Environmental Containment', description: 'Strict adherence to secondary containment limits for hydrocarbons and thermal discharge.', type: 'Regulatory' }
  ],
  objectives: [
    { id: 'obj-1', title: 'Maintain Generation Continuity', description: 'Prevent unplanned baseload interruptions during peak dispatch windows.', importance: 'Critical', affectedDecisionsCount: 4 },
    { id: 'obj-2', title: 'Protect Critical Asset Integrity', description: 'Prevent catastrophic failures in high-capital assets (turbines, generators) that would cause >3 month outages.', importance: 'High', affectedDecisionsCount: 2 },
    { id: 'obj-3', title: 'Optimize Maintenance Spend', description: 'Batch interventions to minimize mobilization costs and unnecessary overtime.', importance: 'Medium', affectedDecisionsCount: 7 }
  ],
  tradeOffs: [
    { id: 'to-1', accepted: 'Higher short-term intervention cost (overtime/expedited parts)', inExchangeFor: 'Minimizing downtime during the current Summer Peak Dispatch scenario.', context: 'Active during Peak Dispatch scenarios.' },
    { id: 'to-2', accepted: 'Running with known, stable minor defects', inExchangeFor: 'Maximizing uninterrupted generation runs.', context: 'Applies to non-critical auxiliary systems only.' }
  ],
  riskProfiles: [
    { category: 'Catastrophic Equipment Failure', tolerance: 'Very Low', description: 'No acceptance of operating outside OEM structural limits without direct engineering dispensation.' },
    { category: 'Minor Unplanned Downtime (<12h)', tolerance: 'Moderate', description: 'Acceptable if mitigating severe equipment degradation.' },
    { category: 'Maintenance Budget Overrun', tolerance: 'High', description: 'Acceptable during Peak scenarios to ensure availability.' }
  ],
  resourceConstraints: [
    { id: 'rc-1', resource: 'Specialist Vibration Analysts', constraint: 'Only available off-site with 48h lead time.', impact: 'Limits ability to quickly diagnose complex rotating equipment anomalies.' },
    { id: 'rc-2', resource: 'Borescope Equipment', constraint: 'Shared across 3 plants; currently on-site for next 4 days.', impact: 'Creates a narrow window for opportunistic internal inspections.' }
  ]
};

export const mockEpistemicState: any = {
  decisionId: 'dec-001',
  logicalChain: {
    observation: "Vibration increased 18% on Bearing 2.",
    derived: "Deviation from normal operating baseline is statistically significant.",
    interpretation: "Pattern is consistent with possible bearing or blade root degradation.",
    prediction: "Continued degradation is plausible under current operating conditions.",
    implication: "Borescope inspection recommended within 42 hours."
  },
  evidence: [
    {
      id: 'ev-1',
      category: 'Observation',
      title: 'Radial Vibration Increase',
      description: 'Radial vibration increased from 2.1 mm/s to 4.8 mm/s (+18% relative to load).',
      provenance: {
        source: 'Sensor VB-204',
        timestamp: '18 Aug 2026, 05:42',
        method: 'Continuous 100Hz Sampling',
        dataQuality: 'High',
        coverage: '98%',
        operatingContext: '78% load'
      },
      decisionImpact: 'High',
      contributionStrength: 'Strong'
    },
    {
      id: 'ev-2',
      category: 'Human Knowledge',
      title: 'Technician Observation',
      description: '"Technicians noticed unusual acoustic harmonic during startup sequence."',
      provenance: {
        source: 'David Okoye',
        timestamp: '18 Aug 2026, 05:50',
        method: 'Shift Log Entry',
        dataQuality: 'Medium',
        coverage: 'N/A',
        operatingContext: 'Startup transient'
      },
      decisionImpact: 'Medium',
      contributionStrength: 'Moderate'
    },
    {
      id: 'ev-3',
      category: 'Observation',
      title: 'Exhaust Temperature Spread',
      description: 'Temperatures across exhaust thermocouples remain stable.',
      provenance: {
        source: 'TC Array A',
        timestamp: '18 Aug 2026, 06:00',
        method: '1Hz Sampling',
        dataQuality: 'High',
        coverage: '100%',
        operatingContext: 'Steady state'
      },
      conflictId: 'conf-1',
      contributionStrength: 'Contradictory'
    },
    {
      id: 'ev-4',
      category: 'Derived',
      title: 'Baseline Deviation Significance',
      description: 'Vibration deviation exceeds the 99th percentile of historical baseline for this specific temperature and load profile.',
      decisionImpact: 'High',
      contributionStrength: 'Strong'
    },
    {
      id: 'ev-5',
      category: 'Prediction',
      title: 'Degradation Trajectory',
      description: 'Estimated time to critical threshold (11.0 mm/s) is 7 to 14 days if stress remains constant.',
      decisionImpact: 'High',
      contributionStrength: 'Moderate'
    }
  ],
  conflicts: [
    {
      id: 'conf-1',
      evidenceIds: ['ev-1', 'ev-3'],
      description: 'Vibration suggests possible degradation, but temperature spread remains entirely stable.',
      possibleExplanation: 'Damage may be purely structural/internal (e.g. bearing) rather than aerodynamic (which would typically affect temperature spreads).'
    }
  ],
  uncertainties: [
    {
      id: 'unc-1',
      title: 'Current Crack Dimensions',
      level: 'High',
      drivers: [
        'No direct physical inspection in 287 days',
        'Vibration severity does not scale linearly with crack length'
      ],
      decisionImpact: 'High',
      impactReason: 'Crack size dictates whether the asset can safely operate through the peak dispatch window or requires immediate shutdown.',
      potentialInformation: {
        name: 'Borescope Inspection',
        expectedEffect: 'May significantly reduce uncertainty around structural condition by providing visual confirmation.',
        costTime: '4 hours / Medium cost / High disruption'
      }
    }
  ],
  assumptions: [
    {
      id: 'ass-1',
      description: 'Operating stress will remain within the current projected range (70-85% load).',
      whyItMatters: 'The degradation prediction becomes less reliable and potentially much faster if grid demand forces operation above 90% load.',
      status: 'Active'
    }
  ],
  confidenceEvolution: [
    { timestamp: '17 Aug, 20:00', value: 68, trigger: 'Initial vibration deviation detected' },
    { timestamp: '18 Aug, 05:42', value: 73, trigger: 'Vibration pattern persists across load changes' },
    { timestamp: '18 Aug, 05:50', value: 78, trigger: 'Human observation corroborates mechanical anomaly' },
    { timestamp: '18 Aug, 06:15', value: 81, trigger: 'Derived baseline analysis confirms statistical significance' }
  ]
};

export const mockReasoningState: any = {
  decisionId: 'dec-001',
  summary: 'Aegis initially considered the asset stable. New vibration evidence increased concern about bearing degradation. Operating stress and engineer observations further changed the state estimate. The recommendation changed from monitoring to inspection.',
  currentBelief: {
    estimate: 'Bearing degradation or blade root distress is likely.',
    confidence: 81,
    recommendation: 'Inspect within 42 hours.'
  },
  timeline: [
    {
      id: 're-1',
      timestamp: '2026-08-08T08:00:00Z',
      type: 'Observation',
      title: 'Initial State',
      description: 'Asset appears stable within normal operating parameters.'
    },
    {
      id: 're-2',
      timestamp: '2026-08-15T08:00:00Z',
      type: 'Observation',
      title: 'New Evidence',
      description: 'Vibration increased 18% on Bearing 2.'
    },
    {
      id: 're-3',
      timestamp: '2026-08-16T14:00:00Z',
      type: 'Belief Update',
      title: 'Belief Updated',
      description: 'Possible early bearing degradation.',
      beliefBefore: 'Asset operates normally',
      beliefAfter: 'Early bearing degradation possible',
      confidenceBefore: 82,
      confidenceAfter: 67,
      reasoningChangeExplanation: 'Vibration deviation exceeded baseline limits and matched historical early-degradation signatures.',
      analyticalDetails: {
        prior: 'P(deg) = 0.18',
        posterior: 'P(deg) = 0.67',
        modelVersion: 'Fatigue-GBoost v0.2'
      }
    },
    {
      id: 're-4',
      timestamp: '2026-08-17T09:00:00Z',
      type: 'Observation',
      title: 'Conflicting Evidence',
      description: 'Exhaust temperatures remained entirely stable.',
      isContradictory: true
    },
    {
      id: 're-5',
      timestamp: '2026-08-17T09:05:00Z',
      type: 'Belief Update',
      title: 'Belief Updated',
      description: 'Stable temperatures reduced confidence in aerodynamic distress.',
      beliefBefore: 'Early bearing degradation possible',
      beliefAfter: 'Localized internal degradation likely',
      confidenceBefore: 67,
      confidenceAfter: 61,
      reasoningChangeExplanation: 'Lack of temperature spread indicates structural rather than aerodynamic issue, ruling out some hypotheses but increasing uncertainty of root cause.'
    },
    {
      id: 're-6',
      timestamp: '2026-08-18T05:50:00Z',
      type: 'Human Input',
      title: 'Engineer Observation',
      description: '"Technicians noticed unusual acoustic harmonic during startup sequence."',
      humanSource: 'David Okoye'
    },
    {
      id: 're-7',
      timestamp: '2026-08-18T06:15:00Z',
      type: 'Belief Update',
      title: 'Belief Updated',
      description: 'Evidence now more consistent with structural degradation.',
      beliefBefore: 'Localized internal degradation likely',
      beliefAfter: 'Bearing degradation or blade root distress is likely.',
      confidenceBefore: 61,
      confidenceAfter: 81,
      reasoningChangeExplanation: 'Human observation of startup acoustics strongly correlates with known advanced structural wear patterns.'
    },
    {
      id: 're-8',
      timestamp: '2026-08-18T07:00:00Z',
      type: 'Recommendation Change',
      title: 'Recommendation Generated',
      description: 'Inspect within 42 hours.',
      recommendationBefore: 'Continue monitoring',
      recommendationAfter: 'Borescope inspection required',
      decisionWindowChange: 'Decision window shortened from 14 days to 42 hours due to accelerating risk profile.'
    }
  ],
  decisionBoundaries: [
    {
      condition: 'If current crack size confirmed below 2 mm',
      resultingAction: 'Continue monitoring'
    },
    {
      condition: 'If current crack size exceeds 7 mm',
      resultingAction: 'Immediate repair requiring dispatch substitution'
    }
  ]
};

export const mockDecisions: DecisionObject[] = [
  {
    id: 'dec-001',
    title: 'High-Pressure Compressor Vibration Anomaly',
    asset: 'Gas Turbine GT-04',
    missionContext: 'Baseload Power Generation (Critical Grid Support Node)',
    missionImpact: 'Critical',
    whyRequiresAttention: 'The turbine is critical to the current generation target and uncertainty around blade-root condition remains high.',
    priorityDrivers: [
      { name: 'Mission Impact', trend: 'up' },
      { name: 'Decision Window', trend: 'down' },
      { name: 'Uncertainty', trend: 'up' }
    ],
    attentionBucket: 'Act Soon',
    isUpdated: true,
    updateReason: 'New vibration evidence received. Decision window reduced from 72h to 42h.',
    state: 'Awaiting Decision',
    priority: 'Critical',
    decisionWindowHours: 42,
    recommendation: {
      id: 'rec-001',
      action: 'Schedule immediate borescope inspection during upcoming dispatch low-demand window.',
      whyNow: 'Decision window closes in 42 hours before the next prolonged high-demand dispatch period begins. Inspecting now minimizes disruption cost.',
      consequenceOfInaction: 'If this is a developing blade distress issue, operating through the next high-demand window presents a 12% probability of catastrophic blade failure, risking $14M in damages and 6 months downtime.',
      confidence: 68,
      uncertaintyDrivers: [
        'Vibration signature matches both stage 3 blade distress and loose instrumentation casing.',
        'Thermal profile remains stable, which is atypical for advanced aerodynamic stall.'
      ],
      missingInformation: [
        'Visual confirmation of stage 3 compressor blades.',
        'Lubrication oil debris analysis (results pending in 12 hours).'
      ]
    },
    alternatives: [
      {
        id: 'alt-1',
        title: 'Derate GT-04 to 80% Load',
        description: 'Reduce operating load to minimize aerodynamic stress on the compressor while continuing to generate power.',
        riskProfile: 'Medium',
        costImpact: 'High',
        tradeOffs: [
          'Reduces risk of failure without immediate shutdown.',
          'Incurs $45k/day in lost generation revenue.',
          'Does not resolve the uncertainty; delays inevitable inspection.'
        ]
      },
      {
        id: 'alt-2',
        title: 'Continue Baseload Operation (Monitor)',
        description: 'Maintain current load profile but increase vibration sampling rate to 100Hz.',
        riskProfile: 'High',
        costImpact: 'Low',
        tradeOffs: [
          'No immediate dispatch penalty.',
          'Accepts risk of catastrophic failure if vibration is caused by mechanical degradation.',
          'Relies entirely on threshold alarms catching a sudden escalation.'
        ]
      }
    ],
    evidence: [
      {
        id: 'ev-1',
        type: 'Sensor',
        title: 'Vibration Step Change',
        description: 'Radial vibration at Bearing 2 increased from 2.1 mm/s to 4.8 mm/s over a 3-hour window.',
        timestamp: '2026-08-15T08:00:00Z',
        impactOnConfidence: 'Positive'
      },
      {
        id: 'ev-2',
        type: 'Historical',
        title: 'Similar Fleet Failure (GT-11)',
        description: 'A similar vibration step change on GT-11 preceded a stage 3 blade failure by 72 hours.',
        timestamp: '2025-03-12T00:00:00Z',
        impactOnConfidence: 'Positive'
      },
      {
        id: 'ev-3',
        type: 'Sensor',
        title: 'Stable Exhaust Temperature Spread',
        description: 'Exhaust temperature spreads remain within 5 degrees of baseline, indicating clean combustion and airflow.',
        timestamp: '2026-08-16T12:00:00Z',
        impactOnConfidence: 'Negative'
      }
    ],
    informationGaps: [
      {
        id: 'ig-1',
        description: 'Current blade-root condition and actual crack dimensions',
        expectedValue: 'High',
        valueReasoning: 'Direct observation could materially change the choice between continued operation, repair, and replacement.'
      },
      {
        id: 'ig-2',
        description: 'Material degradation rate over the last 14 days',
        expectedValue: 'Medium',
        valueReasoning: 'Helps refine failure timing estimates, though secondary to direct visual confirmation.'
      }
    ],
    technicalAnalysis: 'Based on the NASA-93 turbofan degradation model. Features a hidden Markov model correlating the bearing 2 radial vibration delta (2.7mm/s) to advanced stage 3 distress. P(Failure | Vibration, Thermal=Stable) = 0.12 within 42h. Assumptions: Sensor baseline is properly calibrated; thermal stability is not due to exhaust thermocouple drift.',
    reasoningTimeline: [
      {
        id: 'rt-1',
        timestamp: '2026-08-15T08:15:00Z',
        event: 'Vibration Alert Triggered',
        type: 'Observation',
        details: 'Bearing 2 radial vibration crossed standard deviation threshold.'
      },
      {
        id: 'rt-2',
        timestamp: '2026-08-15T08:30:00Z',
        event: 'Historical Match Found',
        type: 'Belief Update',
        details: 'Pattern matched to GT-11 failure mode. Confidence in mechanical degradation increased to 45%.'
      },
      {
        id: 'rt-3',
        timestamp: '2026-08-16T12:00:00Z',
        event: 'Thermal Analysis Completed',
        type: 'Evidence',
        details: 'Lack of thermal deviation observed. Confidence in blade failure reduced. Instrumentation error probability increased.'
      },
      {
        id: 'rt-4',
        timestamp: '2026-08-16T14:00:00Z',
        event: 'Recommendation Generated',
        type: 'Recommendation Change',
        details: 'Issued recommendation for borescope inspection due to closing dispatch window.'
      }
    ],
    createdAt: '2026-08-15T08:15:00Z',
    updatedAt: '2026-08-16T14:05:00Z'
  },
  {
    id: 'dec-002',
    title: 'Hydraulic Pressure Fluctuation',
    asset: 'Main Hydraulic Pump',
    missionContext: 'Routine Operation',
    missionImpact: 'Low',
    whyRequiresAttention: 'Minor pressure fluctuations observed outside baseline',
    priorityDrivers: [{ name: 'System Pressure', trend: 'down' }],
    attentionBucket: 'Watch',
    state: 'Historical' as any,
    priority: 'Low',
    decisionWindowHours: 168,
    createdAt: '2026-07-20T10:00:00Z',
    updatedAt: '2026-08-05T14:00:00Z',
    recommendation: {
      id: 'rec-2',
      action: 'Replace primary seal',
      whyNow: 'Fluctuations typically precede seal failure.',
      consequenceOfInaction: 'Eventual loss of system pressure.',
      confidence: 65,
      uncertaintyDrivers: ['Fluctuations are intermittent', 'No fluid level drop observed'],
      missingInformation: ['Visual inspection of seal housing']
    },
    alternatives: [
      {
        id: 'alt-3',
        title: 'Continue monitoring',
        description: 'Wait for stronger failure indicators before intervening.',
        tradeOffs: ['Reduced immediate maintenance cost', 'Risk of unplanned downtime later'],
        riskProfile: 'Medium',
        costImpact: 'Low'
      }
    ],
    evidence: [
      {
        id: 'ev-6',
        type: 'Sensor',
        title: 'Pressure Fluctuation',
        description: 'Intermittent 5% pressure drops observed over 48 hours.',
        timestamp: '2026-07-20T08:00:00Z',
        impactOnConfidence: 'Positive'
      }
    ],
    informationGaps: [],
    reasoningTimeline: [],
    engineerFeedback: {
      action: 'Override',
      reasonCategory: 'Engineering experience',
      reasonText: 'These minor fluctuations on this specific pump model under partial load are normal and do not indicate seal wear. Monitoring is sufficient.',
      timestamp: '2026-07-20T11:00:00Z',
      engineerName: 'David Okoye'
    },
    outcome: {
      status: 'Expected',
      description: 'Pump continued to operate for 30 days without failure or fluid loss. Pressure stabilized when load increased.',
      timestamp: '2026-08-05T10:00:00Z',
      actualCondition: 'Seal integrity maintained. No degradation.'
    },
    review: {
      evaluation: 'Engineer override was appropriate. The model overestimated the risk of seal failure based on pressure fluctuations that are normal for this operating condition (partial load).',
      decisionQuality: 'Optimal',
      outcomeQuality: 'Expected',
      learningCandidate: {
        id: 'lc-001',
        status: 'Needs Validation',
        level: 'Asset Class',
        title: 'Pressure Fluctuation Interpretation under Partial Load',
        description: 'Current model interprets 5% pressure fluctuations as early seal wear regardless of load. Evidence suggests this is normal behaviour under partial load for this pump model.',
        potentialExplanation: 'Training data likely lacked sufficient representation of partial-load steady-state operation.',
        evidenceStrength: 'Moderate',
        supportingCases: 4,
        validationDetails: 'Reviewing historical telemtry for 12 similar pumps to confirm correlation between partial load and intermittent pressure drops without subsequent seal failure.',
        beforeState: 'Inspect seal (Confidence: 65%)',
        afterState: 'Continue monitoring (Confidence: 85%)',
        disagreementIdentified: true
      }
    }
  },
  {
    id: 'dec-003',
    title: 'Lube Oil Cooler Delta-T Degradation',
    asset: 'Generator Aux Skid 2',
    missionContext: 'Thermal Management',
    missionImpact: 'Medium',
    whyRequiresAttention: 'Cooling efficiency has dropped 15% over the last 30 days, suggesting progressive fouling.',
    priorityDrivers: [
      { name: 'Lifecycle Consequence', trend: 'up' }
    ],
    attentionBucket: 'Watch',
    state: 'Emerging',
    priority: 'Low',
    decisionWindowHours: 720,
    recommendation: {
      id: 'rec-003',
      action: 'Schedule routine heat exchanger chemical cleaning during next scheduled maintenance window.',
      whyNow: 'Condition is deteriorating but remains well within operational safety margins. Action can be deferred to standard maintenance.',
      consequenceOfInaction: 'If left for >6 months, oil temperatures may approach high-alarm limits during peak summer ambient conditions.',
      confidence: 92,
      uncertaintyDrivers: ['Rate of biological fouling accumulation.'],
      missingInformation: []
    },
    alternatives: [],
    evidence: [],
    informationGaps: [],
    reasoningTimeline: [],
    createdAt: '2026-08-01T10:00:00Z',
    updatedAt: '2026-08-16T09:00:00Z'
  }
];
