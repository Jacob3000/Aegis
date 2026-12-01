# Aegis Product Requirements Document (PRD)

**Status:** Product baseline for migration. Some requirements describe existing research capabilities; others are target product requirements.

**Requirement identifiers:** functional requirements are `AEG-REQ-nnn`; acceptance criteria are `AEG-ACC-nnn`; cross-cutting/non-functional requirements are `AEG-NFR-nnn`. Identifiers are stable — never renumber or reuse. Tracked in `delivery/REQUIREMENTS_TRACEABILITY.md`. Status labels follow `README.md` (Existing in export / Research-defined / Proposed / Not verified / Deferred).

## 1. Objective

Deliver a web-based Engineering Intelligence System that helps engineering teams understand asset condition, interpret uncertainty, evaluate possible futures, compare interventions, record accountable decisions and learn from outcomes.

## 2. Users and jobs to be done

| User | Role code | Job to be done |
|---|---|---|
| Reliability Engineer | RE | Understand asset condition and determine what evidence supports it. |
| Operations Manager | OM | Understand operational risk and choose actions aligned with mission continuity. |
| Decision Owner | DO | Compare feasible alternatives and record an accountable decision. |
| Inspection Specialist | IS | Complete inspections and submit measured findings with provenance and quality. |
| Researcher | RS | Run reproducible simulations and compare models or decision policies. |
| Administrator | AD | Maintain organisation context, users, assets and operational configuration. |

## 3. Product modules and requirements

### 3.1 Mission Centre

**Purpose:** Establish the mission and operating context against which asset and intervention decisions are evaluated.

Requirements:
- **AEG-REQ-001** Display mission objective, status, criticality and relevant operating constraints.
- **AEG-REQ-002** Show associated assets and their mission contribution.
- **AEG-REQ-003** Capture decision context: mission, policy, constraints, risk appetite and decision window.
- **AEG-REQ-004** Make the active context visible when reviewing recommendations.

Acceptance:
- **AEG-ACC-001** A decision cannot be interpreted without its mission/context snapshot.
- **AEG-ACC-002** Changes to mission context do not silently rewrite historical decision records.

**Status:** Mission Centre UI and mission context structures exist in the export; durable production workflows need validation.

### 3.2 Asset Explorer

**Purpose:** Provide an asset-centred view of condition and evidence.

Requirements:
- **AEG-REQ-005** List and search assets.
- **AEG-REQ-006** Show asset identity, type, operational context and status.
- **AEG-REQ-007** Show current estimated state, condition band and uncertainty.
- **AEG-REQ-008** Show sensor coverage, evidence freshness, missing channels and conflicts.
- **AEG-REQ-009** Link to evidence, predictions, decisions, interventions and outcomes.

Acceptance:
- **AEG-ACC-003** Every displayed estimate identifies its timestamp and evidence window.
- **AEG-ACC-004** Missing or stale data is visible; it is not silently rendered as healthy.
- **AEG-ACC-005** Asset condition is not conflated with epistemic reliability.

**Status:** Asset Explorer UI and simulated asset are present; production asset registry/integration is not established by the export.

### 3.3 Evidence Workspace

**Purpose:** Make the evidence behind Aegis's understanding inspectable.

Requirements:
- **AEG-REQ-010** Display observations with channel, value, unit, timestamp and source.
- **AEG-REQ-011** Display source provenance and quality.
- **AEG-REQ-012** Distinguish online telemetry, inspection measurements, historical observations and derived estimates.
- **AEG-REQ-013** Display unavailable, stale, faulty/drifted and conflicting evidence.
- **AEG-REQ-014** Show inspection validity and evidence expiry.
- **AEG-REQ-015** Preserve contradictory observations rather than silently overwriting them.

Acceptance:
- **AEG-ACC-006** Users can trace a state estimate to its contributing evidence.
- **AEG-ACC-007** Correlated measurements from one inspection are not represented as independent sources.
- **AEG-ACC-008** GroundTruth is never displayed as operational evidence.

**Status:** Evidence Workspace UI and evidence-provider concepts exist; full source-level auditability is a target requirement.

### 3.4 State Estimation

**Purpose:** Estimate the current asset state from available evidence.

Requirements:
- **AEG-REQ-016** Estimate degradation/condition from evidence in a defined window.
- **AEG-REQ-017** Track uncertainty range, confidence, evidence agreement and information gaps.
- **AEG-REQ-018** Track source provenance and independent source count.
- **AEG-REQ-019** Handle missing, noisy, faulty, drifted and contradictory evidence.
- **AEG-REQ-020** Expire inspection evidence after its validity window.
- **AEG-REQ-021** Preserve valid historical observations when a channel becomes unavailable.
- **AEG-REQ-022** Prevent correlated inspection sub-measurements from being counted as independent sources.

Acceptance:
- **AEG-ACC-009** Estimator consumes evidence, not GroundTruth.
- **AEG-ACC-010** A single inspection cannot establish high confidence by agreeing with itself.
- **AEG-ACC-011** Unresolved contradiction cannot be classified as Strong or Moderate merely because pooled values dilute disagreement.
- **AEG-ACC-012** Uncertainty may widen; inspection completion does not automatically narrow uncertainty.
- **AEG-ACC-013** The 0.08 uncertainty floor in the current research implementation remains until explicitly re-evaluated.

**Status:** Estimator exists; exported source is pre-Stage 4E.1a.2 correction and must not be accepted as final.

### 3.5 Prediction

**Purpose:** Estimate plausible future asset states over relevant horizons.

Requirements:
- **AEG-REQ-023** Produce forecasts for configured horizons (current research uses 7, 14 and 30 days).
- **AEG-REQ-024** Communicate forecast uncertainty and drivers.
- **AEG-REQ-025** Distinguish physical trend changes from epistemic revisions caused by new evidence.
- **AEG-REQ-026** Preserve model version and prediction timestamp.
- **AEG-REQ-027** Avoid false instability when an inspection corrects a previously biased state estimate.

Acceptance:
- **AEG-ACC-014** Each prediction identifies horizon, model version and uncertainty.
- **AEG-ACC-015** A state-estimate correction is not automatically interpreted as a sudden physical degradation event.
- **AEG-ACC-016** Prediction performance is evaluated separately by horizon.

**Status:** Prediction engine exists. Epistemic-revision versus physical-trend coupling is a known deferred issue.

### 3.6 Epistemic Reliability and Action Posture

**Purpose:** Assess how trustworthy the available evidence and prediction are for the current decision.

Requirements:
- **AEG-REQ-028** Calculate reliability from evidence coverage, agreement, state uncertainty, prediction uncertainty/stability and recency, as supported by the current implementation.
- **AEG-REQ-029** Display reliability score and level with contributing factors.
- **AEG-REQ-030** Map urgency and reliability to an action posture (Observe, Investigate, Prepare, Act, Escalate).
- **AEG-REQ-031** Explain why a posture was assigned.
- **AEG-REQ-032** Keep posture separate from the action ultimately selected by the decision engine.

Acceptance:
- **AEG-ACC-017** Reliability is not the same as physical condition.
- **AEG-ACC-018** A severely degraded asset may have unreliable evidence; a healthy asset may have highly reliable evidence.
- **AEG-ACC-019** Action posture does not automatically execute an action.
- **AEG-ACC-020** The selected action and posture are separately recorded.

**Status:** Reliability and posture modules exist; calibration limitations remain.

### 3.7 Decision Centre and Decision Workspace

**Purpose:** Support a human decision-maker through understanding, exploration, comparison, decision and recording.

Requirements:
- **AEG-REQ-033** Present decision context, current state, evidence, uncertainty and predictions.
- **AEG-REQ-034** Present feasible alternatives and explain trade-offs.
- **AEG-REQ-035** Evaluate alternatives against mission alignment, safety, continuity, cost, time, information sufficiency, reversibility and uncertainty.
- **AEG-REQ-036** Enforce hard constraints and represent infeasible options clearly.
- **AEG-REQ-037** Support selecting an action, deferring, requesting information or recording another supported decision disposition.
- **AEG-REQ-038** Capture decision rationale and actor.
- **AEG-REQ-039** Preserve an immutable snapshot of context and alternatives at decision time.

Acceptance:
- **AEG-ACC-021** The user can inspect why an option is recommended.
- **AEG-ACC-022** Hard constraints cannot be overridden by a soft score.
- **AEG-ACC-023** A recorded decision cannot be silently rewritten when later evidence changes.
- **AEG-ACC-024** Human accountability remains explicit.

**Status:** Decision engine and decision UI/workflows exist in the export/research; persistence and complete workflow behaviour need migration validation.

### 3.8 Interventions and Inspections

**Purpose:** Represent actions taken in response to decisions and their effects on evidence or the physical asset.

Requirements:
- **AEG-REQ-040** Represent information gathering, monitoring, inspection and maintenance interventions.
- **AEG-REQ-041** Record requested, scheduled, started, completed, cancelled or failed status as applicable.
- **AEG-REQ-042** Link intervention to originating decision and asset.
- **AEG-REQ-043** Record inspection result, method, instrument, measured values, uncertainty, confidence, sensor verification and contradiction status.
- **AEG-REQ-044** Distinguish informational effects from physical effects.
- **AEG-REQ-045** Record downtime and simulated/actual physical consequences separately.

Acceptance:
- **AEG-ACC-025** Monitoring does not silently change physical condition.
- **AEG-ACC-026** Inspection creates evidence; it does not automatically repair an asset.
- **AEG-ACC-027** Maintenance effects are recorded as physical consequences.
- **AEG-ACC-028** Every intervention is traceable to its decision.

**Status:** Intervention, inspection and outcome simulation concepts exist; real-world execution integrations are not established.

### 3.9 Outcome Evaluation

**Purpose:** Evaluate what happened after a decision and intervention.

Requirements:
- **AEG-REQ-046** Link outcome to decision, intervention and asset.
- **AEG-REQ-047** Capture follow-up state, downtime, cost, failure/maintenance event and observation window.
- **AEG-REQ-048** Compare observed outcome with relevant baseline/counterfactual where methodologically justified.
- **AEG-REQ-049** Separate prediction accuracy, decision quality and outcome quality.
- **AEG-REQ-050** Preserve evaluation method and limitations.

Acceptance:
- **AEG-ACC-029** No outcome is attributed to an intervention without a traceable link.
- **AEG-ACC-030** Counterfactual estimates are labelled as estimates, not observed facts.
- **AEG-ACC-031** Delayed or missing outcomes remain explicitly unresolved.

**Status:** Outcome engine and simulation evaluation are present; production outcome collection is proposed.

### 3.10 Experiment and Research Workspace

**Purpose:** Support reproducible research into estimation, prediction, epistemic reliability and decision policies.

Requirements:
- **AEG-REQ-051** Configure scenario, asset parameters, seed, policy and model versions.
- **AEG-REQ-052** Run isolated experiments.
- **AEG-REQ-053** Record input configuration, seeds, run results and evaluation metrics.
- **AEG-REQ-054** Compare policies under equivalent conditions.
- **AEG-REQ-055** Preserve archived experiments and baseline results.
- **AEG-REQ-056** Display sample size, uncertainty and limitations.

Acceptance:
- **AEG-ACC-032** Runs are reproducible from recorded configuration and seed.
- **AEG-ACC-033** Policies are compared on equivalent scenarios.
- **AEG-ACC-034** Archived Experiment A remains immutable.
- **AEG-ACC-035** No universal Aegis score or superiority claim is made without evidence.

**Status:** Scenario library, runner, policy modules, research screens and Experiment A tests exist.

### 3.11 Learning Workspace

**Purpose:** Make model performance, learning data and improvement lifecycle inspectable.

Requirements:
- **AEG-REQ-057** Show model versions, datasets, evaluation status and deployment status.
- **AEG-REQ-058** Track prediction errors, calibration, drift and failure cases.
- **AEG-REQ-059** Collect expert feedback with provenance and rationale.
- **AEG-REQ-060** Distinguish training, validation, test and operational data.
- **AEG-REQ-061** Require approval before a model becomes operational.
- **AEG-REQ-062** Support rollback to a prior model version.

Acceptance:
- **AEG-ACC-036** A model cannot be promoted without passing its defined evaluation gates.
- **AEG-ACC-037** Training data and model versions are traceable.
- **AEG-ACC-038** User feedback is not automatically treated as ground truth.
- **AEG-ACC-039** No silent online model update occurs.

**Status:** Learning Workspace UI exists in the export; full training pipeline/model registry is not present or verified.

## 4. Cross-cutting requirements

Cross-cutting requirements carry `AEG-NFR-nnn` identifiers. Numeric targets marked **Proposed** are defaults pending validation against real deployment data and the open decisions in `delivery/REQUIREMENTS_TRACEABILITY.md`.

### AEG-NFR-001 Traceability
Every estimate, prediction, recommendation, decision, intervention and outcome must be traceable to its inputs and versions.

### AEG-NFR-002 Time
Store event time and record/ingestion time where they differ. Use explicit timezone handling. Preserve the time window used for calculations.

### AEG-NFR-003 Units
Every physical measurement must carry a unit. Unit conversion must be explicit and testable.

### AEG-NFR-004 Multi-organisation separation
Operational data must be isolated by organisation/tenant. Authorisation must be enforced at the data boundary, not only in the UI.

### AEG-NFR-005 Auditability
Record who changed what, when, and why for consequential configuration and decision events. Audit events are append-only and immutable (retention: see DATA_STRATEGY §10).

### AEG-NFR-006 Reliability
Handle unavailable dependencies, stale observations, partial failures and invalid data without silently inventing healthy defaults.

### AEG-NFR-007 Accessibility and usability
Use clear hierarchy, readable charts, keyboard-accessible controls and text explanations for visual status. Target: WCAG 2.1 AA for all operational screens (**Proposed**; conformance not yet audited).

### AEG-NFR-008 Performance (**Proposed**)
- Static/marketing pages served from CDN edge cache; p95 time-to-first-byte < 500 ms.
- Application queries (Convex) p95 response < 1 s for dashboard-scale reads (≤ 50,000 documents per organisation).
- Heavy computation (estimation runs, experiments, training) runs out of the interactive request path.
- Page interaction feedback (loading/progress state) shown within 100 ms of user input.

### AEG-NFR-009 Availability and recovery (**Proposed**)
- Read-path availability target: 99.9% monthly, excluding provider-announced incidents.
- Recovery point objective (RPO): ≤ 24 hours for operational data; recovery time objective (RTO): ≤ 4 hours.
- Degraded dependency behaviour: continue serving last-known state with explicit staleness indicators (never silent healthy defaults — AEG-NFR-006).

### AEG-NFR-010 Security
- Identity via Clerk; sessions and tokens verified server-side on every data operation.
- Authorisation enforced at the data boundary (`convex/auth.ts`), not only in the UI (AEG-NFR-004).
- Secrets stored only in platform secret stores (Vercel/Clerk/Convex env); never in the repository, client bundle, logs or error reports.
- Transport security: TLS enforced (HSTS) on all routes.
- GroundTruth data never enters operational stores, logs or product telemetry.

### AEG-NFR-011 Retention and deletion
Data retention follows the schedule in `data-and-learning/DATA_STRATEGY.md` §10 (**Proposed**). Retention rules must reconcile deletion rights with append-only research and audit records before production deployment (open decision).

### AEG-NFR-012 Product telemetry and privacy
See “Product telemetry” below. Terminology: elsewhere in this pack “telemetry” means asset/sensor data; this section covers application usage and diagnostics only.

### AEG-NFR-013 Operational thresholds
Operational thresholds are explicit, versioned configuration — never hard-coded surprises. Current values: see “Operational thresholds” below and `EVALUATION_AND_MODEL_GOVERNANCE.md` §5 for model/evaluation thresholds.

### Permission matrix (**Proposed**)

Roles are assigned per membership in an organisation; one person may hold multiple roles. **A role never automatically grants decision authority** — recording a decision additionally requires explicit `decisionAuthority` for the mission (DOMAIN_MODEL, USER_JOURNEYS §1). Enforcement point: server-side data boundary (`convex/auth.ts`), not only the UI.

| Capability | RE | OM | DO | IS | RS | AD |
|---|---|---|---|---|---|---|
| View missions, assets, evidence, estimates, predictions | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Create/edit missions and mission context | – | ✓ | ✓ | – | – | ✓ |
| Create/edit asset registry entries | ✓ | ✓ | – | – | – | ✓ |
| Submit inspections and measured evidence | ✓ | – | – | ✓ | – | – |
| Record/author a decision (requires granted decisionAuthority) | – | ✓ | ✓ | – | – | – |
| Approve interventions and maintenance work | – | ✓ | ✓ | – | – | – |
| Configure policies, constraints, risk appetite | – | ✓ | ✓ | – | – | ✓ |
| Run experiments; create new experiment versions | – | – | – | – | ✓ | – |
| Archive experiments / modify baselines | – | – | – | – | ✓ | ✓ |
| Request model promotion; approve promotion / rollback | ✓ | – | – | – | ✓ | ✓ |
| Manage members, roles and invitations | – | – | – | – | – | ✓ |
| View audit log | – | – | ✓ | – | – | ✓ |
| Configure retention, telemetry and threshold settings | – | – | – | – | – | ✓ |

Cells marked ✓ require the role (and any additional authority noted); “–” means no capability by role alone. Approval authority for models (“engineering review and approval”, EVALUATION §6) is **Proposed** as RE+RS+AD and must be confirmed with the authority model open decision.

### Product telemetry (**Proposed**)

Scope: application usage and diagnostics. Asset/sensor telemetry is defined separately in `DATA_STRATEGY.md` §3.

Collected by default:
- Error/crash reports and application performance timings (via the hosting platform, Vercel).
- Aggregate page/feature usage counts per deployment, without evidence or decision content (**Proposed** — enablement is a per-deployment setting).
- Audit-log events: operational record of who changed what, when, why (AEG-NFR-005) — not analytics.

Never collected:
- Asset telemetry values, evidence content, mission/decision content in product analytics.
- Credentials, tokens or secrets (platform secret stores only).
- Advertising identifiers; session replay on evidence/decision screens.

Controls and processors:
- Per-deployment kill switch for usage analytics (**Proposed**).
- Processors: Vercel (hosting/logs), Convex (application data), Clerk (identity), LLM provider (only when LLM features are enabled). Data residency/contracts: open decision.

### Retention

Retention is the cross-cutting rule; the full schedule (operational data, audit events, logs, model artefacts, datasets, backups, residency) lives in `DATA_STRATEGY.md` §10 (**Proposed**). Minimum rules regardless of schedule:
- Archived experiments and baselines (e.g. Experiment A) are never deleted or rewritten (AEG-ACC-034).
- Audit events are append-only for their full retention period (AEG-NFR-005).
- User-initiated deletion must not corrupt immutable research audit records (DATA_STRATEGY §10).

### Operational thresholds (**Proposed** unless marked otherwise)

| Threshold | Proposed value | Status |
|---|---|---|
| Estimator uncertainty floor | 0.08 | Research-defined (AEG-ACC-013) |
| Prediction horizons | 7, 14, 30 days | Research-defined (AEG-REQ-023) |
| Inspection validity window | 90 days default, per inspection type, org-configurable | Proposed |
| Evidence freshness (sensor channels) | warn when latest sample is older than 2× expected sampling period; stale after 24 h | Proposed |
| Missing-channel alert | > 20% of required channels missing for > 6 h | Proposed |
| Ingestion rejection alert | > 5% of ingested records rejected within 1 h | Proposed |
| Model drift alert (feature PSI) | PSI > 0.2 over 2 consecutive evaluation windows | Proposed |
| Human override-rate alert | > 2× the rolling 30-day baseline for 7 days | Proposed |
| Condition-band cut-points (Strong/Moderate/Weak) | per task and asset class — no universal values | Deferred (EVALUATION §5) |
| Prediction/decision acceptance thresholds | per use case, set before first production use | Open decision |

## 5. Non-goals

- Fully autonomous safety-critical control.
- LLM-only asset diagnosis.
- Unreviewed online learning.
- Hiding uncertainty to simplify the interface.
- Replacing engineering standards or professional judgement.

## 6. Release acceptance

A release is acceptable only when:
- requirements implemented in that release have tests, and tests and code cite the relevant `AEG-REQ-`/`AEG-ACC-`/`AEG-NFR-` identifiers;
- type check and production build pass;
- domain engine tests pass independently of UI;
- no GroundTruth leakage exists;
- data provenance and tenant boundaries are verified where applicable;
- known limitations are documented;
- no archived research baseline is unintentionally changed.
