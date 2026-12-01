# Aegis User Journeys and Core Flows

This document defines target workflows based on the existing application areas and established Aegis research. Where the source export only contains a screen or partial workflow, the flow is labelled as a target rather than an already-complete capability.

## 1. First-time user and organisation context

1. User arrives at Aegis.
2. User authenticates through the configured identity provider.
3. User selects or joins an organisation.
4. User completes profile and engineering context onboarding.
5. User provides role, responsibilities, decision authority and preferred technical depth.
6. User enters the Aegis Centre.

**Product rules**
- Organisation context must be explicit.
- User role does not automatically grant decision authority.
- Onboarding answers are profile/context data, not engineering evidence.
- The exported app contains welcome/auth/org-context/onboarding screens and profile preferences; durable persistence is a migration task.

## 2. Mission review

1. User opens Mission Centre.
2. Reviews mission objective, status, priority and operating constraints.
3. Reviews assets contributing to the mission.
4. Opens an asset or active decision.
5. Confirms mission context and decision window when creating/reviewing a decision.

**Key information:** mission objective, criticality, constraints, policy, time window, responsible decision owner.

## 3. Asset condition review

1. User opens Asset Explorer.
2. Selects an asset.
3. Reviews estimated condition and trend.
4. Opens sensor/evidence details.
5. Checks data freshness, sensor coverage, missing channels and conflicts.
6. Reviews prediction horizons and uncertainty.
7. Opens or creates a decision context if action may be required.

**Key principle:** the asset's physical condition and confidence in the evidence must be shown separately.

## 4. Evidence investigation

1. User opens Evidence Workspace.
2. Reviews evidence grouped by source/channel/time.
3. Filters by source type, sensor, time window or quality status.
4. Opens a measurement to inspect provenance, unit, calibration, confidence and validity.
5. Compares telemetry with inspection evidence.
6. Sees unresolved contradictions and unavailable channels.
7. Requests an inspection or additional information if needed.

**Key principle:** preserve disagreement; do not silently overwrite evidence.

## 5. Reasoning and prediction review

1. User opens Reasoning Workspace.
2. Reviews the current estimated state.
3. Reviews evidence supporting and contradicting the estimate.
4. Reviews forecast horizons and uncertainty drivers.
5. Reviews epistemic reliability and its contributing factors.
6. Reviews action posture and why it was assigned.
7. Proceeds to Decision Centre.

**Key principle:** action posture is guidance, not the selected action.

## 6. Decision workflow

The established decision workflow is:

**Understand → Explore → Compare → Decide → Record**

### Understand
- Review mission and decision context.
- Review estimated state, evidence, reliability and predictions.
- Identify the decision window and constraints.

### Explore
- Inspect candidate alternatives.
- Request information or inspection where useful.
- Review assumptions and missing evidence.

### Compare
- Compare alternatives across mission alignment, safety, continuity, cost, time, information sufficiency, reversibility and uncertainty.
- Distinguish hard infeasibility from soft trade-offs.
- Review expected consequences and limitations.

### Decide
- Select a feasible alternative, defer, request information or use another supported disposition.
- Human decision owner confirms the choice.

### Record
- Capture rationale, actor, timestamp, selected option and context snapshot.
- Preserve immutable decision record.

## 7. Inspection / information-gathering loop

1. A decision owner selects an information-gathering alternative.
2. A linked intervention is created.
3. The inspection is scheduled/performed.
4. Inspection result is recorded with instrument, method, measurements, uncertainty, confidence, channel verification and provenance.
5. Evidence provider makes the new inspection evidence available.
6. Estimator combines new inspection evidence with valid online/historical evidence.
7. Epistemic reliability is recalculated from the updated state and prediction.
8. A subsequent decision cycle can use the updated evidence.

**Important:** the inspection evidence loop is implemented in simulation in the export, but a complete operational inspection service and the next-decision cycle are not assumed to be complete.

## 8. Intervention and outcome loop

1. A human decision is recorded.
2. An intervention is created and linked to the decision.
3. The intervention is executed or simulated.
4. Physical effects and information effects are recorded separately.
5. Follow-up observations are collected.
6. Outcome evaluation links results to the original decision and intervention.
7. Decision quality and outcome quality are assessed separately.
8. Findings can enter a reviewed learning dataset.

## 9. Experiment workflow

1. Researcher selects a scenario or defines an approved configuration.
2. Sets seed, asset parameters, policy/model version and experiment conditions.
3. Runs experiment in an isolated simulation.
4. Reviews run integrity and completed/failed counts.
5. Compares estimation, prediction, reliability, decision and outcome metrics.
6. Exports or archives results with full configuration.
7. Creates a new experiment version rather than editing historical baselines.

## 10. Learning workflow

1. Researcher selects a candidate dataset version.
2. Reviews provenance, quality, label completeness and leakage checks.
3. Defines training/validation/test split by asset and time.
4. Trains candidate model offline.
5. Evaluates against baseline and relevant subgroups.
6. Reviews calibration, uncertainty, failure cases and operational limits.
7. Engineer/model owner approves or rejects.
8. Approved model is versioned and deployed.
9. Monitor performance and drift.
10. Roll back if acceptance criteria fail.

## 11. Exception flows

- **Insufficient evidence:** display gaps and recommend investigation; do not fabricate a confident estimate.
- **Conflicting evidence:** widen uncertainty or flag unresolved conflict according to validated estimator rules.
- **Expired inspection:** stop treating it as current authoritative evidence; preserve it historically.
- **Sensor fault:** flag source quality and exclude only the invalid observations, not unrelated valid historical evidence.
- **No feasible action:** communicate infeasibility and escalation path; do not choose a prohibited option.
- **Model unavailable:** use an explicitly approved fallback or show unavailable status; do not silently substitute an unvalidated model.
- **Outcome unavailable:** keep decision outcome pending; do not create synthetic labels.
