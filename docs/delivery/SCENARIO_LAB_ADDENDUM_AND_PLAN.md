# Scenario Lab — Specification Addendum & Implementation Plan

**Companion to:** `docs/Aegis_Scenario_Lab_Feature_Document.docx` (Product Feature Specification, Status: Proposed)
**Related requirements:** AEG-REQ-051–056, AEG-ACC-032–035
**Related architecture:** `docs/architecture/SYSTEM_ARCHITECTURE.md`, `docs/architecture/DOMAIN_MODEL.md`, `docs/data-and-learning/EVALUATION_AND_MODEL_GOVERNANCE.md`
**Status:** Proposed additions, grounded in the current implementation (`apps/web/convex/scenarioLab.ts`, `apps/web/src/app/scenarios/page.tsx`, `packages/core/src/experiment/*`, `packages/core/src/{simulation,estimation,prediction,decision,evaluation}/*`).

This document fills the implementation gaps identified in the review of the feature specification. It is organised as:

1. Scope decisions that must be made before building
2. Gap register
3. Specification addenda to insert into the feature document
4. Phased implementation plan mapped to the existing codebase
5. Risks and recommended order of work

## Implementation status

- **Phase 2 — completed.** `ScenarioSession` (step/advance/pause/cancel/actions/checkpoint/snapshot/evaluate), `SimulationEngine` serialize/restore, session lifecycle in `scenarioLab.ts`, replay checkpoints, and lifecycle tests.
- **Phase 3 — completed.** Operational directives (`reduce-load`, `shut-down`) applied by the simulation engine; `HumanAction`/`ScenarioActionEffect` contracts; operator-safe `ScenarioAssessment` generated with `DecisionEngine`, epistemic reliability and action posture (no GroundTruth); assessments/actions persisted in `scenarioAssessments` and `scenarioActions`; legacy batch `run` and `advanceSession` return Aegis assessments.
- **Phase 4 — completed.** Recorded decisions are reconstructed into `DecisionRecord`s and fed to `EvaluationEngine`; state metrics now use the estimator's day timestamp; `scenarioEvaluationRecords` persists evaluation-only results behind runner-role checks; `scenarioComparisons` persists two-session comparisons with validity mismatches surfaced and aggregate metrics only. Fixed legacy state-evaluation day matching that previously produced zero samples.
- **Phase 5 — completed.** Scenario Lab restructured into Overview (`/scenarios`), Library (`/scenarios/library`), Session history (`/scenarios/sessions`), Session detail (`/scenarios/sessions/[sessionId]`) and Evaluation &amp; comparison (`/scenarios/compare`). Session detail separates Simulation / Decision moment / Outcome phases, wires lifecycle controls, applies pending recorded decisions, renders operator-safe assessments, action/decision/lifecycle logs and runner-only evaluation metrics. Comparison surfaces configuration/seed/model mismatches explicitly and persists history.
- **Phase 6 — completed.** Data-driven scenario authoring (`scenarioDefinitions`, `/scenarios/authoring`) with server-validated simulator primitives, immutable `draft → published → archived` versioning, single active published version, reserved seeded ids, and role-gated create/update/publish/archive. Published definitions flow into the library and session engine without engine changes. Completed sessions can be exported to governed dataset versions with `sourceDomain: 'Simulation'`, pinned scenario/session/engine/model versions, no GroundTruth, and explicit limitations. Existing model lifecycle gates (evaluation → explicit approval → deploy/rollback) and the Experiment A guard remain enforced by their suites.
- **Phase 7 — completed.** Cursor-based pagination for session history, comparison history and scenario definitions, wired into the UI with bounded page sizes; legacy recent-slice queries retained for dashboards. Audit coverage tests cover lifecycle, decision, action, evaluation and comparison operations; tenant-isolation tests cover sessions, definitions, evaluations, datasets and libraries. Scenario/authoring modules expose no destructive delete/replace operations (archive/retain instead), and each interactive advance is bounded to exactly one simulated day. Run events and operator payloads remain GroundTruth-free.
- **All phases complete.** Verification: core typecheck clean and 84 tests pass; web typecheck clean, ESLint clean on touched files, and 202 tests pass.

---

## 1. Scope decisions required before building

These are product/architecture decisions the feature document currently leaves ambiguous. They change the engineering scope significantly.

| ID | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Domain scope | (a) Single wind-turbine asset lab (matches current `SimulationConfig`/`Scenario`); (b) multi-stage factory digital twin as in `docs/Scenorio_image.jpeg` | **(a) for v1**, extend to multi-asset/process-line as a later phase. The current simulation, estimator, predictor and evaluation models are single-asset. The reference image is a *visual language* reference, not a domain spec, unless a factory domain is explicitly approved. |
| D2 | Execution model | (a) Batch run to completion, decisions recorded afterwards; (b) steppable/pausable session with decisions injected at a simulation day | **(b)**. Required by §3.3, §4, §5, §10. |
| D3 | Product boundary | Scenario Lab vs. Experiments vs. Research vs. Sandbox | Scenario Lab = **interactive evaluation + human decision lab**; Experiments/Research = **batch policy/model comparison** (AEG-REQ-051–056). Share the runner/evaluation core; do not duplicate. |
| D4 | Scenario source | (a) Hard-coded TypeScript array; (b) data-driven scenario definitions (JSON/Convex) with validated schema and versioning | **(b)** with seeded built-ins. §3.1 requires adding scenarios without changing the engine. |
| D5 | Model/policy version pinning | (a) Hard-coded constants in `scenarioLab.ts`; (b) resolve versions from execution config / model registry and persist them per run | **(b)**. Required by §6.2, §9, §10. |
| D6 | Reference image interpretation | (a) Visual direction only; (b) target UI layout for Scenario Lab; (c) target product for a factory domain | **(a)/(b)**: reuse layout and dark command-centre language; do not import factory metrics (OEE, throughput, quality, downtime) or the factory process map unless D1 changes. |

---

## 2. Gap register

| ID | Gap in the feature document | Impact if unresolved | Resolution section |
|---|---|---|---|
| G1 | No interactive execution lifecycle; current runner is batch-only and decisions are post-hoc | §4/§5/§10 cannot be implemented | §3.1 |
| G2 | Scenario schema fields (mission context, constraints, decision window, evaluation objective) have no engine representation | Most §3.1 categories cannot be simulated | §3.2, §3.3 |
| G3 | Decision model mismatch: doc has 9 actions + posture; schema has 4 postures only | Decision separation and outcome simulation cannot be modeled | §3.4 |
| G4 | No field-level contracts/APIs/tables for executions, evidence, decisions, actions, outcomes, evaluations, comparisons | Implementation will diverge and drift; provenance untestable | §3.2 |
| G5 | Evaluation (§7) has no metric definitions, formulas, labels, aggregation or comparison rules | Evaluation module can't be built or verified | §3.5 |
| G6 | Learning governance (§9) has no workflow/schema | Cannot enforce no-auto-promotion or traceability | §3.6 |
| G7 | Evidence provenance is only `provenance: 'simulated'` at row level | §11.1 five-class evidence model not enforceable | §3.7 |
| G8 | No NFRs (timeouts, concurrency, storage, pagination, observability, a11y) | Unreliable/expensive behavior; no way to accept | §3.8 |
| G9 | No permission matrix or audit event list | Authorization gaps; untraceable operations | §3.9 |
| G10 | Acceptance criteria are untestable prose, unmapped to requirements | No objective completion criteria | §3.10 |
| G11 | UX §12 is 9 bullets; no screens, states, visualisation or provenance conventions | UI will not match intent; image has domain mismatches | §3.11 |
| G12 | No worked example validating contracts end-to-end | Contract errors found late | §3.12 |
| G13 | Ambiguous relationship to Experiment A and existing research workspaces | Duplication/regression risk | §1 D3, §3.6 |
| G14 | Scenario authoring/versioning mechanism undefined | New scenarios require engine edits | §3.3 |

---

## 3. Specification addenda

### 3.1 Execution lifecycle and state machine

Replace the implicit "trigger → run" model with an explicit, event-sourced session lifecycle.

**States**

```
created → configured → running ⇄ paused
                         ├─→ awaiting_decision → action_simulated → running
                         ├─→ completed
                         └─→ failed
configured/paused/awaiting_decision → cancelled
```

**Rules**

- A run advances in discrete simulation days (or configurable time steps), persisting `simulationState`, estimator state and predictor state after each step or checkpoint. No in-memory-only 100-day loop for interactive runs.
- A run enters `awaiting_decision` when a decision checkpoint is reached (configured day, event trigger, or user-triggered "pause & decide").
- A human decision is recorded while the run is paused. The selected action is validated against the run's constraints, then mapped to an explicit simulation effect (`ActionEffect`) applied at the decision day.
- After an action is applied, the run continues from the saved state so subsequent days reflect the action's effect.
- The batch runner (`ExperimentRunner.runExperiment`) remains for Experiment A and batch research; it must not be used to implement the interactive loop.
- `simulationSpeed` is a UI/transport concern (how fast the client steps/auto-advances), not a physical simulation parameter; it must never change the physical outcome.
- Reproducibility holds across pause/resume: persisted state + seed + configuration must reproduce identical days whether stepped manually or continuously.
- Limits: max duration (current 120 days), max steps per action call, explicit timeout handling, idempotency key per execution step.

**Mapping to code**

- `packages/core/src/experiment/runner.ts` currently loops all days in `runExperiment` and calls `EvaluationEngine` immediately. Extract the per-day step (`SimulationEngine.step()`, `StateEstimator.estimateState`, `PredictionEngine.predictState`) into a `ScenarioSession` abstraction with `step()`, `snapshot()`, `restore()`, `applyAction()`, `evaluate()`.
- `apps/web/convex/scenarioLab.ts` `run` action becomes `start`, plus `advance`, `pause`, `resume`, `submitDecision`, `applyAction`, `cancel` functions, or a state-machine mutation that the client invokes per step.

**Convex tables to add**

- `scenarioRuns` (or extend `scenarioExecutions` additively with `status` union expanded, `pauseReason`, `currentDay`, `checkpoint`, `sessionVersion`)
- `scenarioRunEvents` — append-only `{ runId, seq, day, type, payload }`
- `scenarioCheckpoints` — persisted simulation/estimator/predictor state (must remain GroundTruth-free at the API boundary)

---

### 3.2 Domain contracts and persistence model

These are the minimum types/tables the document is missing. Names are proposals; align with `DOMAIN_MODEL.md` conventions.

```ts
// ---- Scenario definition ----
type ScenarioCategory =
  | 'asset-degradation'
  | 'sensor-evidence'
  | 'operational'
  | 'mission-constraints'
  | 'combined';

type ScenarioDifficulty = 'introductory' | 'intermediate' | 'advanced';

type EvidenceProvenance =
  | 'simulated'
  | 'historical'
  | 'real-world'
  | 'user-provided'
  | 'evaluation-only'; // GroundTruth / labels — never exposed to operational reasoning

interface ScenarioDefinition {
  scenarioId: string;
  version: string;
  name: string;
  description: string;
  category: ScenarioCategory;
  tags: string[];
  difficulty: ScenarioDifficulty;
  assetType: string;
  assetId: string;
  durationDays: number;
  defaultSeed: number;
  initialConditions: ScenarioInitialConditions;
  evidenceConditions: ScenarioEvidenceConditions;
  progressionRules: ScenarioProgressionRules;
  missionContext?: MissionContext;
  constraints?: ScenarioConstraint[];
  decisionWindowDays?: number;
  evaluationObjective: string;
  configuration: SimulationConfig; // validated subset supported by the engine
  supportedActions: HumanActionType[];
  createdAt: string;
  status: 'draft' | 'published' | 'archived';
}

// ---- Run / Aegis outputs ----
interface ScenarioRun {
  runId: string;
  organisationId: string;
  scenarioId: string;
  scenarioVersion: string;
  seed: number;
  configurationSnapshot: ScenarioDefinition;
  configurationHash: string;
  engineVersion: string;
  estimatorVersion: string;
  predictorVersion: string;
  decisionEngineVersion: string;
  policyVersion?: string;
  modelVersions: string[];
  status: RunStatus;
  currentDay: number;
  startedAt: string;
  completedAt?: string;
  createdBy: string;
  provenance: 'simulated';
}

interface AegisAssessment {
  assessmentId: string;
  runId: string;
  day: number;
  estimatedState: {
    condition: string;
    degradation: number | null;
    range: { lowerBound: number; upperBound: number } | null;
    confidence: 'High' | 'Moderate' | 'Low' | 'Insufficient';
  };
  evidenceUsed: string[]; // EvidenceRecord ids
  evidenceGaps: string[];
  contradictions: string[];
  predictions: Array<{
    horizonDays: number;
    centralEstimate: number;
    range: [number, number];
    confidence: string;
  }>;
  actionPosture: ActionPosture;
  postureRationale: string;
  recommendation: {
    action: HumanActionType;
    rationale: string;
    confidence: number;
  };
  decisionEvaluation: Record<string, unknown>; // DecisionEngine analysis snapshot
}

// ---- Human decision / action / outcome ----
type ActionPosture = 'observe' | 'investigate' | 'prepare' | 'act' | 'escalate';
type HumanActionType =
  | 'continue-operating'
  | 'inspect'
  | 'schedule-maintenance'
  | 'repair-component'
  | 'replace-component'
  | 'reduce-load'
  | 'shut-down'
  | 'escalate'
  | 'other';

interface HumanDecisionRecord {
  decisionId: string;
  runId: string;
  simulationDay: number;
  selectedAction: HumanActionType;
  rationale: string;
  additionalObservations?: string;
  decisionConfidence?: 'Low' | 'Moderate' | 'High';
  relevantConstraints?: string[];
  notes?: string;
  aegisRecommendationSnapshot: AegisAssessment['recommendation']; // immutable
  agreesWithAegis: boolean;
  createdAt: string;
  createdBy: string;
}

interface ActionTakenRecord {
  actionId: string;
  runId: string;
  decisionId: string;
  action: HumanActionType;
  appliedAtDay: number;
  effect: ActionEffect; // documented simulation rules, not arbitrary outcomes
  provenance: 'simulated';
}

interface OutcomeRecord {
  outcomeId: string;
  runId: string;
  decisionId?: string;
  actionId?: string;
  windowStartDay: number;
  windowEndDay: number;
  observedOutcome: string;
  classification: 'Improved' | 'Stable' | 'Deteriorated' | 'Failed' | 'Insufficient Follow-up';
  metrics: Record<string, number | boolean | null>;
  evidenceProvenance: EvidenceProvenance;
  createdAt: string;
}
```

**Convex schema proposals (additive)**

- `scenarioDefinitions` — published/validated scenario catalog, indexed by `category`, `status`, `scenarioId+version`.
- `scenarioRuns` — extend `scenarioExecutions` additively; keep old rows readable.
- `scenarioRunEvents` — append-only audit trail of lifecycle, evidence, prediction, decision and action events.
- `scenarioAssessments` — immutable Aegis assessment snapshots per day/checkpoint.
- `scenarioHumanDecisions` — extend with the §3.4 fields; keep existing additive semantics.
- `scenarioActions` — applied simulated actions.
- `scenarioOutcomes` — outcome and evaluation-ready records.
- `scenarioEvaluationRecords` — computed evaluation outputs with version metadata.
- `scenarioComparisons` — saved comparison definitions/results.

**Evidence record contract**

```ts
interface EvidenceRecord {
  evidenceId: string;
  runId?: string;
  assetId: string;
  channel: string;
  value: number | string | null;
  unit: string;
  timestamp: string;
  day: number;
  quality: 'High' | 'Medium' | 'Low' | 'Unavailable';
  provenance: EvidenceProvenance;
  source: string;
  isGroundTruth: false; // operational evidence must never carry labels
}
```

GroundTruth/label records must live in a separate evaluation-only namespace/table and be rejected by any operational query/type boundary.

---

### 3.3 Scenario capability matrix and authoring mechanism

Add a mandatory table mapping every scenario category in §3.1 to concrete engine primitives, and marking what is **supported today** vs **requires extension**.

Current `SimulationConfig` supports: `initialDegradation`, `baseLoad`, `k`, `p`, per-channel additive noise, `degradationProfile` (`Gradual | Accelerating | Sudden`), `suddenDegradationDay`, `loadProfile` (`Stable | High`), sensor `dropoutProbability` + prolonged dropout windows/target sensors, `conflictingEvidence`, simulation duration, inspection options.

| Spec category | Examples | Engine primitives today | Extension needed |
|---|---|---|---|
| A. Asset degradation | vibration/temperature/stress rise, bearing/gearbox degradation, performance decline | `initialDegradation`, `k`, `p`, `degradationProfile`, noise | Explicit per-channel degradation profiles / fault-type models; temperature/vibration-specific anomalies beyond noise |
| B. Sensor & evidence reliability | sensor failure, missing readings, noisy data, conflict, delay, unreliable source | `noiseLevels`, `sensorAvailability`, `conflictingEvidence` | Delayed data/staleness, unreliable-source quality metadata, per-channel failure schedules |
| C. Operational conditions | increased load, reduced capacity, repeated stress, unexpected shutdown | `loadProfile`, `baseLoad` | Capacity limits, event scheduling, shutdown events, recurring stress patterns |
| D. Mission/decision constraints | critical mission, budget, personnel, multi-asset, access, conflicting priorities | None (decision domain has `MissionModel`/`Constraint` types, not wired to scenarios) | `MissionContext`/`ScenarioConstraint` on scenario definitions + decision engine wiring; budget/personnel models; multi-asset cardinality |
| E. Combined scenarios | combinations of A–D | Partial composition via config object | Composition DSL/validation; multi-asset; interaction rules |

**Authoring mechanism (address §3.1 "support adding scenarios without engine changes")**

- Scenario definitions are data validated against a schema; the simulation engine reads only documented primitives.
- Adding a scenario that only recombines supported primitives requires **no code change**.
- Adding a scenario needing a new physical primitive requires an **engine extension** (new schema field + documented rule + tests); the doc must state this boundary rather than implying all §3.1 examples are config-only.
- Add validation: ranges, required fields, supported actions compatible with effect rules, unique `scenarioId+version`, immutable published versions, archive not delete.

---

### 3.4 Decision model (resolve the mismatch)

Add separate, non-interchangeable enums and records:

- **Action posture** (Aegis's epistemic stance): `observe | investigate | prepare | act | escalate` — must not be conflated with a recommendation.
- **Aegis recommendation**: `HumanActionType` + rationale + confidence.
- **Human decision**: `HumanActionType` + rationale fields + agreement flag.
- **Action taken**: `HumanActionType` + `ActionEffect` + day applied.
- **Outcome**: post-action simulated result with provenance.

**Validation rules**

- Human decision must be recorded before its action can be applied.
- The user's decision never overwrites the Aegis recommendation snapshot; both are persisted.
- Human decisions are not automatically training labels.
- `decisionWindowDays` enforced: decisions after the window are marked late/rejected per policy.
- Confidence, constraints, observations optional but typed; rationale minimum length retained (10 chars), max 2,000.

**Action effect mapping (explicit, documented)**

| HumanActionType | Simulated effect contract |
|---|---|
| `continue-operating` | No change; progression continues |
| `inspect` | Adds inspection evidence at/after day; findings subject to quality/validity |
| `schedule-maintenance` | Applies scheduled degradation/condition change at future day; subject to resources/decision window |
| `repair-component` | Applies configured repair delta and restores relevant variables |
| `replace-component` | Resets relevant component state; applies replacement assumptions |
| `reduce-load` | Changes operating regime/load per rule |
| `shut-down` | Stops asset operation; changes availability/downtime |
| `escalate` | Creates escalation event; may pause/await further input |
| `other` | Requires explicit description; limited or no physical effect unless documented |

Each effect must be represented as data in the scenario/engine rule set, not hard-coded thresholds in UI/actions.

---

### 3.5 Evaluation metric definitions

The document requires prediction/decision/outcome/learning quality without defining them. Add the following minimum definitions and computation sources:

**Prediction quality** (already partially computable from `EvaluationEngine` in `packages/core/src/evaluation/engine.ts`):
- MAE, bias, max error, median error over valid samples (by horizon and confidence band).
- Interval coverage = covered intervals / valid intervals; mean interval width.
- Detection metrics only where reliable labels exist (state false positives/negatives, crossing-day response delay).
- Report valid sample counts and insufficient-follow-up counts; never present metrics without sample size.

**State understanding quality** (existing):
- MAE/bias/max error/classification accuracy/coverage between estimated state and GroundTruth.
- GroundTruth is evaluation-only and never returned in operational payloads.

**Decision quality** (requires wiring human decisions into evaluation; currently `runner.ts` passes `[]` to `evaluate`):
- Justification rubric: evidence available at decision time, mission alignment, safety, continuity, cost, proportionality, respect for decision window.
- Human–Aegis agreement/divergence, decision latency vs window, feasibility/constraint violations.
- Never infer decision quality solely from outcome; report rubric dimensions and limitations.

**Outcome quality**:
- Observed vs expected outcome, failure occurrence/day, operational days, downtime, availability ratio, cost where measurable, counterfactual effect where defined (`OutcomeRecord`/`InterventionOutcome` types exist in `packages/core/src/domain/outcome.ts`).
- Classification must include insufficient follow-up / attribution ambiguity.

**Learning quality**:
- Compare candidate vs baseline under matched scenario version/seed/config; report per-scenario and aggregate; include regression cases; require shadow evaluation; no single composite "intelligence score".

**Comparison correctness (§10)**:
- Executions are comparable only if scenarioId+version, seed, configurationHash, and relevant model/policy/engine versions match or differences are explicitly shown.
- Comparison must surface every differing field; never auto-rank non-equivalent runs as better/worse.
- Minimum sample size/seed strategy documented for any aggregate claim.

---

### 3.6 Learning governance workflow

Add an explicit lifecycle with persisted state:

```
candidate → shadow-evaluated → review-pending → approved → promoted → (rolled back)
```

- Requirements: reason for change, supporting evidence refs, evaluation record, baseline comparison, approver identity, rollback target, version history.
- Promotion is blocked without a completed evaluation and explicit approval; no automatic retraining/promotion from scenario outcomes.
- Scenario-derived data used for learning must carry `provenance: 'simulated'` and dataset role; human decisions are never automatically ground truth.
- Executions pin policy/model/dataset versions so comparisons remain valid.
- Experiment A guardrail: an automated test asserting archived Experiment A artifacts/results are unchanged and immutable.

---

### 3.7 Evidence provenance and GroundTruth isolation

- Every evidence record carries `provenance` from the five-class enum plus source, quality, timestamp and channel.
- GroundTruth/labels stored/queried separately; operational pipeline types must not include them.
- Enforce at three layers: type/domain boundary, API response shape, and automated tests:
  - no `groundTruth`/label keys in operator timeline/assessment payloads;
  - operational queries reject `evaluation-only`;
  - simulated evidence is never silently merged into real-world/training datasets;
  - no simulation path can invoke real-world actuation (also an architectural/negative test).

---

### 3.8 Non-functional requirements

Add measurable targets (mark as Proposed if not yet validated):

| Area | Requirement |
|---|---|
| Performance | Interactive step returns within an explicit p95 budget; bounded max steps per request; batch runs off interactive path; page loads paginated. |
| Timeouts | Per-action timeout handling; resumable checkpoint on timeout; clear failed state with recoverable checkpoint. |
| Concurrency/idempotency | One active step per run (optimistic version/sequence check); duplicate submit decision/action rejected; idempotency keys for step/advance. |
| Storage | Checkpoint retention policy; raw telemetry in appropriate storage not unbounded Convex docs; list pagination (current `list` caps at 20). |
| Security | Org-scoped queries/mutations via `requireMembership`; role checks per operation; tenant-isolation tests. |
| Observability | Audit events for run start/step/decision/action/outcome/evaluation/governance; structured logs with IDs; no GroundTruth or secrets logged; metrics/error rates. |
| Accessibility | Keyboard operation, focus management, non-color-only status encoding, reduced-motion support, contrast targets. |
| Responsive | Isometric/canvas view has a list/timeline fallback on small screens. |
| Data governance | Immutable snapshots; versioning; explicit retention/archive behavior. |

---

### 3.9 Permissions and audit matrix

Define roles × operations. Current `scenarioLab.ts` uses ad-hoc sets (`RUNNER_ROLES`, `DECISION_ROLES`) and existing roles include admin, engineer, researcher, operator, decision_owner, viewer. Provide a table and enforce in one helper.

| Operation | admin | engineer | researcher | operator | decision_owner | viewer |
|---|---|---|---|---|---|---|
| View library/runs/evaluations | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Configure/run/step scenarios | ✓ | ✓ | ✓ | — | — | — |
| Introduce user-provided evidence | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| Record human decision/action | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| Approve/promote model or policy | ✓ | — (or per policy) | — | — | — | — |
| Manage scenario definitions | ✓ | ✓ (if authoring approved) | ✓ (draft) | — | — | — |

Audit events: `scenario.run.start`, `scenario.run.step`, `scenario.run.pause|resume|cancel|fail`, `scenario.decision.record`, `scenario.action.apply`, `scenario.outcome.record`, `scenario.evaluation.create`, `scenario.comparison.save`, `scenario.governance.approve|promote|rollback`.

---

### 3.10 Testable acceptance criteria

Replace §13 checkboxes with Given/When/Then criteria carrying IDs and linked to `AEG-REQ-051–056` / `AEG-ACC-032–035`. Minimum set:

**AC-SL-01 (access)** Given an authenticated member, When they open Scenario Lab, Then the library loads organisation-scoped and shows simulation-only labelling.

**AC-SL-02 (reproducibility)** Given identical scenario version, configuration and seed, When run twice (stepped and continuous), Then day-by-day estimated states and outcomes are identical and configuration hashes match.

**AC-SL-03 (interactive decision)** Given a run paused at a decision day, When the user records a decision and applies it, Then the action effect is applied from that day and subsequent simulated outcomes reflect it; the Aegis recommendation snapshot remains unchanged.

**AC-SL-04 (decision separation)** Given a human decision differing from Aegis's recommendation, When persisted, Then both are retrievable unaltered and marked divergent.

**AC-SL-05 (provenance)** Given any evidence in the workspace, Then it carries one of the five provenance labels, and simulated vs user-provided vs real-world vs historical are distinguishable in UI and API.

**AC-SL-06 (ground-truth isolation)** Given any operational query/response, Then no GroundTruth/label fields appear; evaluation-only records are rejected by operational APIs; automated negative test passes.

**AC-SL-07 (no actuation)** Given any simulated action, Then no real-world asset command path is reachable; architecture/test guard passes.

**AC-SL-08 (evaluation separation)** Given a completed run with human decisions, When evaluated, Then state, prediction, decision and outcome quality are reported separately with sample sizes and definitions; a good outcome does not automatically mark the decision good.

**AC-SL-09 (comparison validity)** Given two runs with differing configuration/version/seed, When compared, Then differences are explicitly listed and runs are not represented as equivalent; matching hashes indicate equivalent config only.

**AC-SL-10 (Experiment A)** Given the existing Experiment A suite/baseline, When tests run after Scenario Lab changes, Then archived Experiment A artifacts/results are unchanged.

**AC-SL-11 (permissions/audit)** Given each role in the matrix, Then allowed operations succeed, disallowed operations reject, and each mutating operation writes an audit event.

**AC-SL-12 (limits/errors)** Given invalid seed/duration, oversized payload, timeout, duplicate step, or failed simulation, Then the system rejects or reports an explicit typed error state without corrupting persisted run records.

---

### 3.11 UX specification

#### Screen inventory

1. **Overview** — active simulation status, recent runs, key metrics, simulation-only banner.
2. **Scenario Library** — cards/table with category, difficulty, tags, duration, version, supported actions; filters.
3. **Configure** — drawer/left panel with grouped parameters (asset/sensor/operational/progression), defaults, validation, reset.
4. **Active Simulation** — centre canvas/timeline, play/pause/step/speed, day indicator, provenance legend; right panel Aegis understanding/predictions/confidence/uncertainty.
5. **Decision Moment** — side-by-side Aegis recommendation vs human decision form; rationale, confidence, constraints, additional observations; explicit "you are not overriding Aegis's recommendation" semantics.
6. **Outcome** — post-action continuation, observed vs expected, outcome classification, timeline of events.
7. **Decision History** — immutable records, filters, provenance.
8. **Performance Evaluation & Compare** — separate sections for state/prediction/decision/outcome/learning quality; comparison with differing-field highlighting.

#### Layout aligned to the reference image (adapted)

- Keep: dark command-centre theme (already in `apps/web/src/app/globals.css`), left controls panel, centre isometric/flow visualisation (mapped to evidence → understanding → prediction → decision → action → outcome, or asset condition journey), right KPI cards, legend, status pill, zoom/pan.
- Add: persistent **"SIMULATION — NOT LIVE ASSET DATA"** banner/watermark; provenance badges on every value; uncertainty/confidence shown alongside point values; source/timestamp for evidence.
- Replace/define image metrics that don't exist in the spec/engine: OEE, throughput, quality %, downtime, training ops, materials, compliance, bottleneck, shift, maintenance toggle. Either define their scenario/engine data source and meaning or replace with document metrics (estimated condition, degradation, confidence/uncertainty, risk, evidence gaps, decision window, prediction horizon).
- Fix readability/accessibility: avoid truncated/overlapping labels; sufficient text size; non-color-only encoding (icons/labels/shapes) for the 7-category palette; hover/focus detail; keyboard navigation; reduced-motion for animated flows; responsive list/timeline fallback for the isometric view; SVG/Canvas 2D isometric rather than heavy WebGL unless justified.
- Component states: loading, empty, running, paused, awaiting decision, completed, failed, permission-denied, simulation-only.
- Avoid duplicate panel titles and competing bottom-left "Latest Dashboards" unless contextually needed.

#### Visualisation conventions

- Distinct encoding for evidence provenance (simulated / historical / user-provided / real-world; evaluation-only never shown as operational).
- Confidence/uncertainty displayed as ranges/bands, not just a percentage.
- Timelines show simulation day, decision day, action day, outcome window and evidence gaps.
- Every chart/number has an accessible text alternative and engineering interpretation.

---

### 3.12 Worked end-to-end example

Add as a golden-path fixture and test:

1. Select `Gradual Degradation` (scenario version, seed 1002, 100 days).
2. Advance to a checkpoint where Aegis estimates moderate degradation (e.g., day 40), showing evidence, gaps, uncertainty, prediction horizons, posture and recommendation.
3. Human chooses a different action (e.g., `continue-operating`) with rationale and constraints; record decision; confirm Aegis snapshot unchanged and divergence flagged.
4. Apply action effect at day 40; continue simulation; persist events and evidence provenance.
5. Observe outcome window; classify outcome; compute state/prediction/decision/outcome metrics separately.
6. Rerun identically with same seed/config and once with a different model/policy version; verify reproducibility and comparison rules.
7. Verify no GroundTruth in any operational payload and no real-world actuation path.

This fixture should be an automated integration test plus the canonical demo script for the UI.

---

## 4. Phased implementation plan (mapped to current code)

### Phase 0 — Scope decisions and baseline guard
- Get D1–D6 approved and recorded in the feature doc/index.
- Add a regression test asserting Experiment A remains unchanged (`packages/core/src/evaluation/__tests__/experimentAMatrix.test.ts` and related).
- **Exit:** decisions recorded; baseline tests green.

### Phase 1 — Contracts, scenario schema and additive persistence
- Add domain types (proposed §3.2) in `packages/core/src/experiment/` (e.g., `contracts.ts`) or `packages/core/src/domain/`.
- Add scenario schema validation + versioned catalog; extend `packages/core/src/experiment/scenarioLibrary.ts` to include category/tags/difficulty/supportedActions/evaluationObjective while preserving existing seeded scenarios.
- Additively extend `apps/web/convex/schema.ts`: `scenarioDefinitions`, `scenarioRunEvents`, `scenarioAssessments`, `scenarioActions`, `scenarioOutcomes`, `scenarioEvaluationRecords`, `scenarioComparisons`; extend `scenarioExecutions`/`scenarioHumanDecisions` fields without breaking existing rows/tests.
- Add validation/convex validators for all new functions.
- **Exit:** schema/type tests; existing `scenarioLab.test.ts` still passes; migration/back-compat note.

### Phase 2 — Steppable execution engine (resolves G1)
- Refactor `ExperimentRunner` to expose a `ScenarioSession` (step/snapshot/restore/applyAction/evaluate) while keeping `runExperiment` behavior identical for batch/Experiment A.
- Persist checkpoints and run events; add lifecycle state machine in Convex (`scenarioLab.ts` or new `scenarioRuns.ts`).
- Implement `start`, `advance/step`, `pause`, `resume`, `cancel`, `submitDecision`, `applyAction` with role checks, idempotency/sequence checks, timeouts.
- Decision injection at day N; action effect application via documented `ActionEffect` rules.
- **Exit:** determinism test (stepped vs continuous), pause/resume test, invalid-transition tests, timeout behavior.

### Phase 3 — Decision, action and outcome model (resolves G3/G7)
- Split `actionPosture` from `HumanActionType`; expand `scenarioHumanDecisions` with §3.4 fields; add `scenarioActions`.
- Implement action effect mapping in the simulation/session layer; persist outcomes with provenance.
- Wire `DecisionEngine` (`packages/core/src/decision/engine.ts`) instead of `assessmentFor` in `scenarioLab.ts:50`.
- Add evidence provenance records and GroundTruth isolation guards/tests.
- **Exit:** decisions never alter recommendation snapshot; action changes subsequent simulation; provenance tests; no-leak tests.

### Phase 4 — Evaluation and comparison (resolves G5)
- Wire recorded human decisions into `EvaluationEngine.evaluate(...)` (currently `[]` in `runner.ts`).
- Implement/extend evaluation records for state/prediction/decision/outcome quality with metric definitions from §3.5; persist `scenarioEvaluationRecords`.
- Implement comparison validity rules (hash/version/seed/config) and differing-field surfacing; add `scenarioComparisons`.
- **Exit:** evaluation tests, comparison-mismatch tests, worked-example golden path.

### Phase 5 — UI implementation (resolves G11, aligns image)
- Restructure `apps/web/src/app/scenarios/page.tsx` into routes/views matching §3.11 (Overview, Library, Active Simulation, Decision Moment, Outcome, History, Evaluation/Compare).
- Build config panel, simulation controls, timeline/canvas (start with SVG/Canvas 2D isometric/flow view), right metrics panel, provenance/uncertainty components, decision form, state handling.
- Add accessibility (keyboard, reduced motion, non-color encoding), responsive fallback, permission-aware controls.
- **Exit:** manual + component tests; all states covered; image-derived elements explicitly mapped to real data or replaced.

### Phase 6 — Learning governance + scenario authoring (resolves G6/G14)
- Implement governance state machine, gates, version pinning, rollback, dataset provenance linkage to existing learning workspace/APIs.
- Implement scenario authoring/validation flow and published/archived versioning; ensure new scenarios using existing primitives require no engine change.
- **Exit:** promo blocked without evaluation/approval; rollback works; Experiment A guard; authoring tests.

### Phase 7 — NFR, observability, hardening (resolves G8)
- Pagination, retention, observability events/metrics, audit coverage matrix, security/tenant tests, load/timeout tests, documentation.
- **Exit:** NFR targets verified and recorded; audit/permission matrix tests green.

---

## 5. Risks and recommended order

| Risk | Mitigation |
|---|---|
| Interactive execution refactor regresses Experiment A / batch research | Keep batch API stable; add characterization tests before refactoring; run Experiment A suite at every phase. |
| Scenario scope explodes beyond engine capability | Publish capability matrix; gate new scenario types on documented engine extensions; validate configs at authoring time. |
| UI image imposes a factory domain not backed by data | Confirm D1/D6 before Phase 5; never hard-code metrics without source; label placeholders clearly. |
| Performance/timeouts in Convex actions | Bounded step size, checkpointing, offload long batch work, explicit timeout/retry/idempotency. |
| GroundTruth or real-world actuation leak | Type boundaries + API shape tests + negative tests at every phase. |
| Evaluation claims without statistical validity | Require sample sizes, seeds, matched configs; forbid universal score; surface limitations. |

**Recommended immediate sequence:** Phase 0 (clarify D1/D2/D6) → Phase 1 contracts/schema → Phase 2 steppable session → Phase 3 decision/action/outcome → Phase 4 evaluation → Phase 5 UI → Phase 6 governance → Phase 7 hardening.

The single highest-priority technical change is **Phase 2**: without a steppable, checkpointed execution session, the defining features of Scenario Lab (mid-scenario human decisions, action consequence simulation, interactive controls) cannot be implemented regardless of UI work.
