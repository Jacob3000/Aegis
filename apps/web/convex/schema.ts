import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

/**
 * Stage 4A application data model — tenant boundary plus the inventory chain
 * (mission → asset → sensor → observation → inspection).
 * Invariants: every tenant-owned record carries organisationId (DOMAIN_MODEL.md §3.1);
 * measurements carry units and timestamps (§3.2); records are append-only (§3.3).
 */
export default defineSchema({
  organisations: defineTable({
    name: v.string(),
    status: v.union(v.literal('active'), v.literal('suspended')),
    settings: v.optional(v.any()),
    createdAt: v.number(),
  }),

  memberships: defineTable({
    organisationId: v.id('organisations'),
    userId: v.string(),
    role: v.union(
      v.literal('admin'),
      v.literal('engineer'),
      v.literal('operator'),
      v.literal('decision_owner'),
      v.literal('researcher'),
      v.literal('viewer')
    ),
    membershipStatus: v.union(v.literal('active'), v.literal('invited'), v.literal('revoked')),
    createdAt: v.number(),
  })
    .index('by_org', ['organisationId'])
    .index('by_user', ['userId'])
    .index('by_user_org', ['userId', 'organisationId']),

  auditEvents: defineTable({
    organisationId: v.id('organisations'),
    actorId: v.string(),
    action: v.string(),
    target: v.optional(v.string()),
    at: v.number(),
  }).index('by_org', ['organisationId']),

  missions: defineTable({
    organisationId: v.id('organisations'),
    name: v.string(),
    objective: v.string(),
    priority: v.union(v.literal('critical'), v.literal('high'), v.literal('medium'), v.literal('low')),
    status: v.union(v.literal('draft'), v.literal('active'), v.literal('completed'), v.literal('archived')),
    constraints: v.optional(v.array(v.string())),
    riskAppetite: v.optional(v.string()),
    decisionWindowDays: v.optional(v.number()),
    ownerId: v.optional(v.string()),
    createdAt: v.number(),
    createdBy: v.string(),
    updatedAt: v.optional(v.number()),
    updatedBy: v.optional(v.string()),
  }).index('by_org', ['organisationId']),

  assets: defineTable({
    organisationId: v.id('organisations'),
    missionId: v.optional(v.id('missions')),
    name: v.string(),
    assetType: v.string(),
    manufacturer: v.optional(v.string()),
    model: v.optional(v.string()),
    configuration: v.optional(v.any()),
    installationDate: v.optional(v.number()),
    operatingContext: v.optional(v.any()),
    criticality: v.union(v.literal('critical'), v.literal('high'), v.literal('medium'), v.literal('low')),
    lifecycleStatus: v.union(
      v.literal('planned'),
      v.literal('operational'),
      v.literal('maintenance'),
      v.literal('decommissioned')
    ),
    sourceType: v.union(v.literal('Operational'), v.literal('Simulation'), v.literal('Research')),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_org_mission', ['organisationId', 'missionId']),

  sensors: defineTable({
    organisationId: v.id('organisations'),
    assetId: v.id('assets'),
    channel: v.string(),
    unit: v.string(),
    location: v.optional(v.string()),
    calibrationAt: v.optional(v.number()),
    calibrationValidUntil: v.optional(v.number()),
    status: v.union(v.literal('active'), v.literal('inactive'), v.literal('faulty'), v.literal('retired')),
    validFrom: v.optional(v.number()),
    validUntil: v.optional(v.number()),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_asset', ['assetId']),

  observations: defineTable({
    organisationId: v.id('organisations'),
    assetId: v.id('assets'),
    sensorId: v.optional(v.id('sensors')),
    observedAt: v.number(),
    recordedAt: v.number(),
    value: v.union(v.number(), v.null()),
    unit: v.string(),
    quality: v.union(v.literal('high'), v.literal('medium'), v.literal('low'), v.literal('unavailable')),
    provenance: v.object({
      sourceType: v.union(
        v.literal('OnlineSensor'),
        v.literal('Inspection'),
        v.literal('ManualRecord'),
        v.literal('Derived'),
        v.literal('Simulation')
      ),
      source: v.string(),
      sourceReference: v.optional(v.string()),
      producer: v.optional(v.string()),
      independenceGroup: v.optional(v.string()),
    }),
    uncertainty: v.optional(v.number()),
    environment: v.optional(v.string()),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_asset', ['assetId'])
    .index('by_asset_observedAt', ['assetId', 'observedAt'])
    .index('by_sensor', ['sensorId']),

  inspections: defineTable({
    organisationId: v.id('organisations'),
    assetId: v.id('assets'),
    decisionId: v.optional(v.id('decisions')),
    interventionId: v.optional(v.id('interventions')),
    requestedAt: v.number(),
    completedAt: v.optional(v.number()),
    method: v.string(),
    inspector: v.optional(v.string()),
    instrument: v.optional(v.string()),
    qualityMode: v.optional(v.string()),
    confidence: v.optional(v.number()),
    uncertainty: v.optional(v.number()),
    // AEG-REQ-043: measured values with per-value uncertainty.
    measurements: v.optional(
      v.array(
        v.object({
          channel: v.string(),
          value: v.union(v.number(), v.null()),
          unit: v.string(),
          uncertainty: v.optional(v.number()),
        })
      )
    ),
    // AEG-REQ-043: sensor verification and contradiction status recorded
    // with the inspection, not inferred later.
    sensorVerification: v.optional(
      v.array(
        v.object({
          sensorType: v.string(),
          verifiedWorking: v.boolean(),
          note: v.optional(v.string()),
        })
      )
    ),
    contradictionStatus: v.optional(
      v.union(v.literal('none'), v.literal('detected'), v.literal('resolved'))
    ),
    validityWindowDays: v.optional(v.number()),
    status: v.union(v.literal('requested'), v.literal('in_progress'), v.literal('completed'), v.literal('cancelled')),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_asset', ['assetId']),

  estimatedStates: defineTable({
    organisationId: v.id('organisations'),
    assetId: v.id('assets'),
    asOf: v.number(),
    estimatedDegradation: v.number(),
    condition: v.string(),
    uncertaintyLower: v.optional(v.number()),
    uncertaintyUpper: v.optional(v.number()),
    confidenceLevel: v.optional(v.string()),
    evidenceAgreement: v.optional(v.string()),
    independentSourceCount: v.optional(v.number()),
    informationGaps: v.optional(v.array(v.string())),
    channelProvenance: v.optional(v.any()),
    contributingEvidenceReferences: v.array(v.string()),
    estimatorVersion: v.string(),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_asset', ['assetId'])
    .index('by_asset_asOf', ['assetId', 'asOf']),

  predictions: defineTable({
    organisationId: v.id('organisations'),
    assetId: v.id('assets'),
    createdAt: v.number(),
    inputStateId: v.optional(v.id('estimatedStates')),
    modelVersion: v.string(),
    horizons: v.array(
      v.object({
        horizonDays: v.number(),
        centralEstimate: v.union(v.number(), v.literal('Unknown')),
        lowerBound: v.optional(v.number()),
        upperBound: v.optional(v.number()),
        predictedCondition: v.string(),
      })
    ),
    uncertaintyDrivers: v.optional(v.array(v.string())),
    // Stage 7 governed inference: predictions produced by an approved,
    // deployed model carry the model version and provenance, plus the
    // uncertainty that the decision layer must surface (AI_ML_LEARNING_SPEC §6).
    modelVersionId: v.optional(v.id('modelVersions')),
    target: v.optional(v.string()),
    provenance: v.optional(
      v.object({
        modelId: v.string(),
        modelVersion: v.string(),
        modelType: v.string(),
        target: v.string(),
        featureSchemaVersion: v.string(),
        source: v.union(v.literal('registry'), v.literal('local'), v.literal('simulation')),
        trainingRunId: v.optional(v.string()),
        trainingDatasetChecksum: v.optional(v.string()),
        artefactChecksum: v.optional(v.string()),
      })
    ),
    uncertainty: v.optional(
      v.object({
        kind: v.union(v.literal('point'), v.literal('distribution')),
        stdDev: v.optional(v.number()),
        interval: v.optional(
          v.object({ lower: v.number(), upper: v.number(), level: v.number() })
        ),
      })
    ),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_asset', ['assetId']),

  // Pre-decision candidate options for the Decision Workspace. Alternatives
  // are editable until a decision freezes them into an immutable snapshot.
  decisionAlternatives: defineTable({
    organisationId: v.id('organisations'),
    assetId: v.id('assets'),
    name: v.string(),
    description: v.optional(v.string()),
    actionType: v.union(
      v.literal('Physical Intervention'),
      v.literal('Information Gathering'),
      v.literal('Monitor')
    ),
    estimatedCost: v.union(
      v.literal('Low'),
      v.literal('Moderate'),
      v.literal('High'),
      v.literal('Very High'),
      v.literal('Unknown')
    ),
    estimatedDowntime: v.number(),
    safetyImpact: v.union(v.literal('High'), v.literal('Moderate'), v.literal('Low')),
    continuityImpact: v.union(
      v.literal('Positive'),
      v.literal('Minimal Disruption'),
      v.literal('Moderate Disruption'),
      v.literal('High Disruption')
    ),
    lifecycleImpact: v.optional(v.string()),
    informationImpact: v.union(v.literal('High'), v.literal('Moderate'), v.literal('Low')),
    reversibility: v.union(
      v.literal('High'),
      v.literal('Moderate'),
      v.literal('Low'),
      v.literal('Unknown')
    ),
    timeRequirementDays: v.number(),
    prerequisites: v.optional(v.array(v.string())),
    predictedOutcomes: v.optional(v.array(v.string())),
    uncertainties: v.optional(v.array(v.string())),
    assumptions: v.optional(v.array(v.string())),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_asset', ['assetId'])
    .index('by_org', ['organisationId']),

  decisions: defineTable({
    organisationId: v.id('organisations'),
    assetId: v.id('assets'),
    missionId: v.optional(v.id('missions')),
    disposition: v.union(
      v.literal('Select'),
      v.literal('Defer'),
      v.literal('RequestInformation'),
      v.literal('Escalate')
    ),
    selectedAlternativeId: v.optional(v.string()),
    rationale: v.string(),
    contextSnapshot: v.any(),
    actorId: v.string(),
    decidedAt: v.number(),
    decisionEngineVersion: v.string(),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_asset', ['assetId']),

  interventions: defineTable({
    organisationId: v.id('organisations'),
    assetId: v.id('assets'),
    decisionId: v.id('decisions'),
    type: v.union(v.literal('Monitor'), v.literal('Inspect'), v.literal('InformationGathering'), v.literal('Maintenance')),
    status: v.union(
      v.literal('requested'),
      v.literal('scheduled'),
      v.literal('in_progress'),
      v.literal('completed'),
      v.literal('cancelled'),
      v.literal('failed')
    ),
    scheduledAt: v.optional(v.number()),
    startedAt: v.optional(v.number()),
    completedAt: v.optional(v.number()),
    physicalEffects: v.optional(v.string()),
    informationEffects: v.optional(v.string()),
    cost: v.optional(v.number()),
    downtimeDays: v.optional(v.number()),
    // AEG-REQ-045: downtime is classified as simulated or actual, never blended.
    downtimeKind: v.optional(v.union(v.literal('simulated'), v.literal('actual'))),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_asset', ['assetId'])
    .index('by_decision', ['decisionId']),

  outcomes: defineTable({
    organisationId: v.id('organisations'),
    assetId: v.id('assets'),
    decisionId: v.id('decisions'),
    interventionId: v.optional(v.id('interventions')),
    observationWindowStart: v.number(),
    observationWindowEnd: v.number(),
    observedCondition: v.string(),
    failureEvents: v.optional(v.array(v.string())),
    maintenanceEvents: v.optional(v.array(v.string())),
    cost: v.optional(v.number()),
    downtimeDays: v.optional(v.number()),
    evaluationMethod: v.string(),
    outcomeQuality: v.union(v.literal('high'), v.literal('medium'), v.literal('low')),
    // AEG-REQ-045: physical consequences are labelled simulated or actual.
    consequenceMode: v.optional(v.union(v.literal('simulated'), v.literal('actual'))),
    // AEG-REQ-048/ACC-030: baseline comparison is an estimate, never an
    // observed fact — isEstimate is pinned to true by the schema.
    counterfactual: v.optional(
      v.object({
        label: v.string(),
        estimatedOutcome: v.string(),
        method: v.string(),
        isEstimate: v.literal(true),
      })
    ),
    // AEG-REQ-050: evaluation limitations are preserved with the method.
    limitations: v.optional(v.array(v.string())),
    // AEG-REQ-049: prediction accuracy is assessed separately from outcome
    // quality and decision quality.
    predictionComparison: v.optional(
      v.object({
        predictionSummary: v.string(),
        observedSummary: v.string(),
        accuracy: v.union(
          v.literal('better-than-predicted'),
          v.literal('as-predicted'),
          v.literal('worse-than-predicted'),
          v.literal('not-assessable')
        ),
        notes: v.optional(v.string()),
      })
    ),
    recordedAt: v.number(),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_asset', ['assetId'])
    .index('by_decision', ['decisionId'])
    .index('by_intervention', ['interventionId']),

  experiments: defineTable({
    organisationId: v.id('organisations'),
    name: v.string(),
    objective: v.string(),
    scenarioVersion: v.string(),
    seedSet: v.array(v.number()),
    policyVersions: v.array(v.string()),
    modelVersions: v.array(v.string()),
    configuration: v.any(),
    // AEG-REQ-056: limitations travel with the experiment configuration.
    limitations: v.optional(v.array(v.string())),
    status: v.union(
      v.literal('draft'),
      v.literal('ready'),
      v.literal('running'),
      v.literal('completed'),
      v.literal('archived')
    ),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId']),

  experimentRuns: defineTable({
    organisationId: v.id('organisations'),
    experimentId: v.id('experiments'),
    seed: v.number(),
    scenario: v.any(),
    policyVersion: v.string(),
    modelVersion: v.optional(v.string()),
    configurationHash: v.string(),
    metrics: v.optional(v.any()),
    results: v.optional(v.any()),
    integrityStatus: v.union(v.literal('pending'), v.literal('verified'), v.literal('failed')),
    completedAt: v.number(),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_experiment', ['experimentId']),

  // Scenario Lab executions are append-only operational learning records.
  // The configuration snapshot makes an execution reproducible while the
  // persisted result deliberately excludes simulator ground truth.
  scenarioExecutions: defineTable({
    organisationId: v.id('organisations'),
    scenarioId: v.string(),
    scenarioVersion: v.string(),
    scenarioName: v.string(),
    scenarioType: v.string(),
    seed: v.number(),
    durationDays: v.number(),
    configurationSnapshot: v.any(),
    configurationHash: v.string(),
    engineVersion: v.string(),
    modelVersions: v.array(v.string()),
    provenance: v.literal('simulated'),
    status: v.union(v.literal('completed'), v.literal('failed')),
    result: v.optional(v.any()),
    error: v.optional(v.string()),
    startedAt: v.number(),
    completedAt: v.number(),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_org_scenario', ['organisationId', 'scenarioId']),

  // Human judgement is additive: a recorded decision never alters the
  // execution, simulated evidence, or its configuration snapshot.
  scenarioHumanDecisions: defineTable({
    organisationId: v.id('organisations'),
    executionId: v.id('scenarioExecutions'),
    posture: v.union(
      v.literal('monitor'),
      v.literal('inspect'),
      v.literal('plan-intervention'),
      v.literal('defer')
    ),
    rationale: v.string(),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_execution', ['executionId'])
    .index('by_org', ['organisationId']),

  // Data-driven scenario authoring. Published versions are immutable and a
  // scenario has at most one active published version; archives are retained
  // for provenance rather than deleted. Only engine-supported primitives and
  // action capabilities validate (§3.3).
  scenarioDefinitions: defineTable({
    organisationId: v.id('organisations'),
    scenarioId: v.string(),
    scenarioVersion: v.string(),
    name: v.string(),
    description: v.string(),
    type: v.string(),
    assetId: v.string(),
    durationDays: v.number(),
    seed: v.number(),
    decisionWindowDays: v.optional(v.number()),
    configuration: v.any(),
    supportedActions: v.array(v.string()),
    category: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    status: v.union(v.literal('draft'), v.literal('published'), v.literal('archived')),
    publishedAt: v.optional(v.number()),
    archivedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
    createdBy: v.string(),
    updatedBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_org_scenario', ['organisationId', 'scenarioId'])
    .index('by_org_status', ['organisationId', 'status']),

  // Interactive Scenario Lab sessions. Unlike `scenarioExecutions` (which is a
  // batch, immutable record) a session is stepped, pausable and may receive
  // human decisions and simulated actions before it completes. The full
  // scenario snapshot plus the action log make every checkpoint replayable.
  // GroundTruth is never persisted here.
  scenarioSessions: defineTable({
    organisationId: v.id('organisations'),
    scenarioId: v.string(),
    scenarioVersion: v.string(),
    scenarioName: v.string(),
    scenarioType: v.string(),
    seed: v.number(),
    durationDays: v.number(),
    configurationSnapshot: v.any(),
    configurationHash: v.string(),
    scenarioSnapshot: v.any(),
    engineVersion: v.string(),
    modelVersions: v.array(v.string()),
    provenance: v.literal('simulated'),
    status: v.union(
      v.literal('configured'),
      v.literal('running'),
      v.literal('paused'),
      v.literal('awaiting_decision'),
      v.literal('completed'),
      v.literal('failed'),
      v.literal('cancelled')
    ),
    currentDay: v.number(),
    predictionIntervalDays: v.number(),
    actions: v.array(v.any()),
    sessionVersion: v.number(),
    result: v.optional(v.any()),
    error: v.optional(v.string()),
    startedAt: v.number(),
    updatedAt: v.number(),
    completedAt: v.optional(v.number()),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_org_status', ['organisationId', 'status']),

  // Append-only lifecycle/event trace for an interactive session.
  scenarioRunEvents: defineTable({
    organisationId: v.id('organisations'),
    sessionId: v.id('scenarioSessions'),
    seq: v.number(),
    day: v.number(),
    type: v.string(),
    payload: v.optional(v.any()),
    at: v.number(),
  })
    .index('by_session', ['sessionId', 'seq'])
    .index('by_org', ['organisationId']),

  // Human decisions are additive and never overwrite the Aegis assessment.
  scenarioSessionDecisions: defineTable({
    organisationId: v.id('organisations'),
    sessionId: v.id('scenarioSessions'),
    simulationDay: v.number(),
    action: v.string(),
    posture: v.optional(v.string()),
    rationale: v.string(),
    additionalObservations: v.optional(v.string()),
    decisionConfidence: v.optional(v.string()),
    constraints: v.optional(v.array(v.string())),
    aegisRecommendation: v.optional(v.any()),
    agreesWithAegis: v.optional(v.boolean()),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_session', ['sessionId'])
    .index('by_org', ['organisationId']),

  // One operator-safe DecisionEngine assessment per simulated day. The payload
  // is derived from estimates/predictions/evidence only and never GroundTruth.
  scenarioAssessments: defineTable({
    organisationId: v.id('organisations'),
    sessionId: v.id('scenarioSessions'),
    assessmentId: v.string(),
    simulationDay: v.number(),
    provenance: v.literal('simulated'),
    payload: v.any(),
    createdAt: v.number(),
  })
    .index('by_session', ['sessionId', 'simulationDay'])
    .index('by_org', ['organisationId']),

  // Append-only log of simulated effects chosen by a human or Aegis-in-loop.
  scenarioActions: defineTable({
    organisationId: v.id('organisations'),
    sessionId: v.id('scenarioSessions'),
    simulationDay: v.number(),
    actionId: v.string(),
    action: v.string(),
    decisionId: v.optional(v.id('scenarioSessionDecisions')),
    rationale: v.optional(v.string()),
    applyAtDay: v.number(),
    effect: v.string(),
    appliedAt: v.string(),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_session', ['sessionId'])
    .index('by_org', ['organisationId']),

  // Evaluation-only record. The payload may contain GroundTruth-derived error
  // metrics and must only be returned to authorised runner/evaluator roles.
  scenarioEvaluationRecords: defineTable({
    organisationId: v.id('organisations'),
    sessionId: v.id('scenarioSessions'),
    evaluationId: v.string(),
    evaluatorVersion: v.string(),
    simulationStartDay: v.number(),
    simulationEndDay: v.number(),
    provenance: v.literal('simulated'),
    payload: v.any(),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_session', ['sessionId'])
    .index('by_org', ['organisationId']),

  // A persisted two-session comparison. Mismatches are surfaced, not rejected:
  // comparing different scenarios is allowed but explicitly non-equivalent.
  scenarioComparisons: defineTable({
    organisationId: v.id('organisations'),
    sessionIds: v.array(v.id('scenarioSessions')),
    status: v.union(v.literal('matched'), v.literal('mismatched')),
    mismatches: v.array(v.string()),
    provenance: v.literal('simulated'),
    payload: v.any(),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId']),

  datasetVersions: defineTable({
    organisationId: v.id('organisations'),
    name: v.string(),
    sourceRecords: v.array(v.string()),
    schemaVersion: v.string(),
    labelDefinition: v.string(),
    // AEG-REQ-060: training, validation, test and operational data are
    // explicitly distinguished — never mixed silently.
    dataRole: v.union(
      v.literal('training'),
      v.literal('validation'),
      v.literal('test'),
      v.literal('operational')
    ),
    inclusionCriteria: v.optional(v.string()),
    exclusionCriteria: v.optional(v.string()),
    split: v.optional(v.any()),
    qualityReport: v.optional(v.any()),
    // Stage 6 dataset manifest (DATA_STRATEGY §4/§7): explicit source domain,
    // lineage, feature schema, row count and a content checksum over the
    // immutable snapshot. Optional for records created before Stage 6.
    manifest: v.optional(
      v.object({
        sourceDomain: v.union(
          v.literal('Operational'),
          v.literal('Simulation'),
          v.literal('Research')
        ),
        sourceVersions: v.array(v.string()),
        featureSchema: v.array(v.string()),
        rowCount: v.number(),
        generationMethod: v.string(),
        generatedAt: v.number(),
        checksum: v.string(),
        split: v.optional(v.any()),
        limitations: v.optional(v.array(v.string())),
      })
    ),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId']),

  // Stage 6 data-quality review (DATA_STRATEGY §4): append-only evidence that
  // a dataset was checked for schema, missingness, duplicates, units, leakage
  // and label validity. No update/delete path exists.
  datasetQualityReviews: defineTable({
    organisationId: v.id('organisations'),
    datasetVersionId: v.id('datasetVersions'),
    checks: v.array(
      v.object({
        kind: v.union(
          v.literal('schema'),
          v.literal('missingness'),
          v.literal('duplicates'),
          v.literal('unit_range'),
          v.literal('leakage'),
          v.literal('label')
        ),
        status: v.union(v.literal('pass'), v.literal('warn'), v.literal('fail')),
        detail: v.string(),
      })
    ),
    status: v.union(v.literal('pass'), v.literal('warn'), v.literal('fail')),
    notes: v.optional(v.string()),
    reviewerId: v.string(),
    reviewedAt: v.number(),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_dataset', ['datasetVersionId']),

  // Stage 6 label review (DATA_STRATEGY §6): proposed label changes are
  // reviewed explicitly and never auto-accepted as ground truth.
  labelReviews: defineTable({
    organisationId: v.id('organisations'),
    datasetVersionId: v.id('datasetVersions'),
    recordRef: v.string(),
    previousLabel: v.optional(v.string()),
    proposedLabel: v.string(),
    status: v.union(v.literal('pending'), v.literal('confirmed'), v.literal('rejected')),
    confidence: v.number(),
    rationale: v.string(),
    reviewerId: v.string(),
    decisionNote: v.optional(v.string()),
    decidedAt: v.optional(v.number()),
    decidedBy: v.optional(v.string()),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_dataset', ['datasetVersionId']),

  // Stage 6 offline training-run metadata (AI_ML_LEARNING_SPEC §5). A run
  // records every input needed to reproduce it. Completing a run records
  // results only — it never promotes, approves or deploys a model (Stage 6
  // acceptance: no automatic production promotion).
  trainingRuns: defineTable({
    organisationId: v.id('organisations'),
    name: v.string(),
    modelType: v.string(),
    targetDefinition: v.string(),
    trainingDatasetVersionId: v.id('datasetVersions'),
    validationDatasetVersionId: v.optional(v.id('datasetVersions')),
    testDatasetVersionId: v.optional(v.id('datasetVersions')),
    datasetChecksums: v.array(v.string()),
    featureSchemaVersion: v.string(),
    splitStrategy: v.any(),
    seed: v.number(),
    codeVersion: v.string(),
    hyperparameters: v.any(),
    libraryVersions: v.array(v.string()),
    limitations: v.array(v.string()),
    status: v.union(v.literal('draft'), v.literal('completed'), v.literal('failed')),
    failureReason: v.optional(v.string()),
    metrics: v.optional(v.any()),
    baselineComparison: v.optional(
      v.object({
        name: v.string(),
        metrics: v.any(),
      })
    ),
    subgroupMetrics: v.optional(v.any()),
    calibrationReport: v.optional(v.any()),
    artefact: v.optional(
      v.object({
        location: v.string(),
        checksum: v.string(),
        byteSize: v.optional(v.number()),
      })
    ),
    failureCases: v.optional(v.array(v.string())),
    reproducibilityHash: v.string(),
    completedAt: v.optional(v.number()),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_training_dataset', ['trainingDatasetVersionId']),

  modelVersions: defineTable({
    organisationId: v.id('organisations'),
    modelType: v.string(),
    target: v.string(),
    trainingDatasetVersionId: v.id('datasetVersions'),
    featureSchemaVersion: v.string(),
    trainingConfig: v.optional(v.any()),
    metrics: v.optional(v.any()),
    calibrationReport: v.optional(v.any()),
    // AEG-REQ-058: drift and failure cases tracked alongside metrics and
    // calibration; AEG-REQ-061/ACC-036: promotion walks evaluation → approval.
    driftReport: v.optional(v.any()),
    failureCases: v.optional(v.array(v.string())),
    evaluationStatus: v.union(
      v.literal('not_evaluated'),
      v.literal('passed'),
      v.literal('failed')
    ),
    evaluationGates: v.optional(
      v.array(
        v.object({
          name: v.string(),
          comparator: v.union(v.literal('gte'), v.literal('lte')),
          threshold: v.number(),
          actual: v.number(),
          passed: v.boolean(),
        })
      )
    ),
    evaluatedAt: v.optional(v.number()),
    approvalStatus: v.union(v.literal('pending'), v.literal('approved'), v.literal('rejected')),
    approvalDecidedAt: v.optional(v.number()),
    approvalDecidedBy: v.optional(v.string()),
    deploymentStatus: v.union(
      v.literal('not_deployed'),
      v.literal('deployed'),
      v.literal('retired')
    ),
    deployedAt: v.optional(v.number()),
    deployedBy: v.optional(v.string()),
    retiredAt: v.optional(v.number()),
    retiredBy: v.optional(v.string()),
    // Rollback lineage (AEG-REQ-062): set when this version replaced or was
    // replaced by another through an explicit rollback action.
    rollbackOfModelVersionId: v.optional(v.id('modelVersions')),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId']),

  // AEG-REQ-059: expert feedback with provenance and rationale.
  // AEG-ACC-038: isGroundTruth is pinned to false — feedback is advisory
  // and never automatically becomes ground truth.
  // AEG-REQ-062 / AI_ML_LEARNING_SPEC §8: shadow evaluations observe a
  // candidate model on live assets without writing to `predictions`, so no
  // decision can consume them. Outcomes are recorded once and compared to
  // the incumbent for monitoring and rollback evidence.
  shadowEvaluations: defineTable({
    organisationId: v.id('organisations'),
    assetId: v.id('assets'),
    candidateModelVersionId: v.id('modelVersions'),
    incumbentModelVersionId: v.optional(v.id('modelVersions')),
    target: v.string(),
    horizon: v.object({
      value: v.number(),
      unit: v.union(v.literal('hours'), v.literal('days'), v.literal('cycles')),
    }),
    predicted: v.union(
      v.object({ kind: v.literal('point'), value: v.number() }),
      v.object({ kind: v.literal('distribution'), mean: v.number(), stdDev: v.number() })
    ),
    interval: v.optional(
      v.object({ lower: v.number(), upper: v.number(), level: v.number() })
    ),
    provenance: v.object({
      modelId: v.string(),
      modelVersion: v.string(),
      modelType: v.string(),
      target: v.string(),
      featureSchemaVersion: v.string(),
      source: v.union(v.literal('registry'), v.literal('local'), v.literal('simulation')),
      trainingRunId: v.optional(v.string()),
      trainingDatasetChecksum: v.optional(v.string()),
      artefactChecksum: v.optional(v.string()),
    }),
    limitations: v.array(v.string()),
    inferredAt: v.number(),
    status: v.union(v.literal('pending_outcome'), v.literal('observed')),
    observation: v.optional(
      v.object({
        value: v.number(),
        observedAt: v.number(),
        error: v.number(),
        absoluteError: v.number(),
        intervalCovered: v.optional(v.boolean()),
        leadTime: v.number(),
        recordedAt: v.number(),
        recordedBy: v.string(),
      })
    ),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_model', ['candidateModelVersionId'])
    .index('by_asset', ['assetId'])
    .index('by_org_status', ['organisationId', 'status']),

  modelFeedback: defineTable({
    organisationId: v.id('organisations'),
    modelVersionId: v.id('modelVersions'),
    predictionId: v.optional(v.id('predictions')),
    expertId: v.string(),
    expertRole: v.string(),
    category: v.union(
      v.literal('disagreement'),
      v.literal('context'),
      v.literal('label_correction'),
      v.literal('other')
    ),
    rationale: v.string(),
    isGroundTruth: v.literal(false),
    disposition: v.optional(
      v.object({
        status: v.union(v.literal('accepted'), v.literal('rejected')),
        by: v.string(),
        at: v.number(),
        note: v.optional(v.string()),
      })
    ),
    createdAt: v.number(),
    createdBy: v.string(),
  })
    .index('by_org', ['organisationId'])
    .index('by_model', ['modelVersionId']),
});
