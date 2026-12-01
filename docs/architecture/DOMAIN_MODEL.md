# Aegis Domain Model

This document defines conceptual entities for product and data design. It is not a claim that every entity already exists as a persistent database table.

## 1. Core entities

### Organisation
A tenant/customer boundary.
- organisationId
- name
- status
- settings
- createdAt

### User / Membership
A person and their membership in an organisation.
- userId
- organisationId
- role
- responsibilities
- decisionAuthority
- preferences
- membershipStatus

### Mission
A mission objective that gives meaning to asset and operational decisions.
- missionId
- organisationId
- name
- objective
- priority/criticality
- status
- constraints
- riskAppetite
- decisionWindow
- ownerId

### Asset
A physical or simulated asset.
- assetId
- organisationId
- assetType
- manufacturer/model
- configuration
- installationDate
- operatingContext
- missionRelationships
- criticality
- lifecycleStatus
- sourceType (Operational / Simulation / Research)

### Sensor
A measurement source associated with an asset.
- sensorId
- assetId
- channel
- unit
- location
- calibration metadata
- status
- validity period

### Observation
A time-stamped measurement or event.
- observationId
- assetId
- sensorId (optional for non-sensor evidence)
- observedAt
- recordedAt
- value
- unit
- quality
- source/provenance
- uncertainty
- validity
- environment/sourceType

### Evidence Source
A traceable source or evidence-producing event.
- sourceId
- sourceType (OnlineSensor, Inspection, ManualRecord, Derived, Simulation)
- sourceReference
- producer
- independenceGroup
- provenance
- quality

`independenceGroup` is important: multiple measurements from the same inspection event must not be counted as independent confirmations.

### Inspection
An information-gathering activity.
- inspectionId
- assetId
- decisionId
- interventionId
- requestedAt
- completedAt
- method
- inspector/instrument
- qualityMode (simulation only where relevant)
- confidence
- uncertainty
- validityWindow
- status

### Inspection Result
The findings from an inspection.
- inspectionResultId
- inspectionId
- observedWear/condition
- measuredChannels
- sensorVerifications
- anomalyFindings
- contradictionStatus
- measurementUncertainty
- provenance
- model/version if simulated

### Estimated Asset State
A derived belief about current condition.
- stateId
- assetId
- asOf
- estimationWindow
- estimatedDegradation/condition
- uncertaintyRange
- confidenceLevel
- evidenceAgreement
- independentSourceCount
- informationGaps
- channelProvenance
- contributingEvidenceReferences
- estimatorVersion

### Prediction
A forecast of future state.
- predictionId
- assetId
- createdAt
- horizon
- predictedState/risk
- uncertainty
- uncertaintyDrivers
- modelVersion
- inputStateId

### Epistemic Reliability Assessment
An assessment of how trustworthy the current evidence/prediction is for a decision.
- assessmentId
- assetId
- decisionId
- score
- level
- componentScores
- assessedAt
- reliabilityModelVersion

Do not equate reliability with physical degradation.

### Decision Context
A snapshot of what matters for a decision.
- contextId
- missionId
- assetIds
- policyVersion
- constraints
- riskAppetite
- decisionWindow
- resources/cost context
- evidenceSnapshotId
- stateSnapshotId
- predictionSnapshotIds
- createdAt

### Alternative
A candidate action.
- alternativeId
- decisionId
- actionType
- description
- feasibility
- hardConstraintResults
- dimensionScores
- expectedConsequences
- assumptions

### Decision
A human-accountable choice.
- decisionId
- contextId
- assetId/missionId
- selectedAlternativeId
- disposition (Select, Defer, RequestInformation, Escalate or other explicitly supported state)
- rationale
- actorId
- decidedAt
- immutableSnapshot
- decisionEngineVersion

### Intervention
An action taken or requested.
- interventionId
- decisionId
- assetId
- type (Monitor, Inspect/InformationGathering, Maintenance, etc.)
- status
- scheduledAt
- startedAt
- completedAt
- physicalEffects
- informationEffects
- cost/downtime

### Outcome
What was observed after a decision/intervention.
- outcomeId
- decisionId
- interventionId
- assetId
- observationWindow
- observedCondition
- failure/maintenance events
- cost
- downtime
- evaluationMethod
- outcomeQuality
- recordedAt

### Experiment
A reproducible research configuration.
- experimentId
- name
- objective
- scenarioVersion
- seedSet
- policyVersions
- modelVersions
- configuration
- createdBy
- status

### Experiment Run
A single execution.
- runId
- experimentId
- seed
- scenario
- policyVersion
- modelVersion
- inputs/configurationHash
- metrics
- results
- integrityStatus
- completedAt

### Dataset Version
An immutable dataset snapshot for training/evaluation.
- datasetVersionId
- name
- sourceRecords
- schemaVersion
- labelDefinition
- inclusion/exclusion criteria
- time/asset split
- qualityReport
- createdAt

### Model Version
A trained or configured model.
- modelVersionId
- modelType
- target
- trainingDatasetVersionId
- featureSchemaVersion
- trainingConfig
- metrics
- calibrationReport
- approvalStatus
- deploymentStatus
- createdAt

## 2. Key relationships

- Organisation has Users, Missions and Assets.
- Mission relates to one or more Assets.
- Asset has Sensors, Observations, Inspections, Estimated States, Predictions, Decisions and Outcomes.
- Observation is produced by an Evidence Source.
- Inspection produces an Inspection Result and an Evidence Source.
- Decision references a Decision Context and Alternatives.
- Decision may create one or more Interventions.
- Intervention may produce new Observations and an Outcome.
- Experiment contains Experiment Runs.
- Dataset Version is built from selected, governed records and labels.
- Model Version is trained/evaluated against Dataset Versions.

## 3. Important invariants

1. All tenant-owned records have an organisation boundary.
2. All measurements carry units and timestamps.
3. Historical records are append-only or versioned; do not silently rewrite history.
4. Derived estimates identify estimator version and evidence inputs.
5. Predictions identify model version, horizon and input state.
6. Decision records preserve the context available at decision time.
7. Interventions are not equivalent to recommendations.
8. Outcomes are not equivalent to decision quality.
9. Simulation GroundTruth is not an operational evidence source.
10. Correlated evidence shares an independence group.
11. Missing values are not converted to zero or healthy defaults.
12. Data used for training has an explicit label definition and dataset version.
