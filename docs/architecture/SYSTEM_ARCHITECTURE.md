# Aegis System Architecture

## 1. Architecture objective

Migrate the current Vite application into a maintainable web product without coupling the Engineering Intelligence core to a specific UI framework, database, hosting provider or LLM.

## 2. Target topology

### Web application
- Next.js + TypeScript.
- Hosted on Vercel.
- Responsible for UI, server-side application endpoints and authenticated user workflows.

### Identity boundary
- Identity provider is configured separately by the project owner.
- Application must resolve user and organisation context.
- Authentication is not authorisation: every data operation must enforce organisation membership and role/permission rules (permission matrix: PRD §4; AEG-NFR-004).

### Application data and workflow backend
- Convex is the target for application records, queries, mutations, subscriptions and scheduled workflow tasks.
- Keep domain calculations out of Convex mutations where they need to run as reusable, deterministic engines.
- Store immutable experiment and decision snapshots appropriately.

### Engineering Intelligence core
Independent packages/modules:
- domain models and contracts;
- simulation;
- evidence ingestion/normalisation;
- state estimation;
- prediction;
- epistemic reliability;
- decision evaluation;
- intervention/outcome evaluation;
- experiment orchestration;
- model adapter interfaces.

The core should be runnable in tests without React, Convex or Vercel.

### AI/ML services
- LLM adapter for document interpretation, structured extraction, explanations and knowledge retrieval.
- Python training/evaluation environment for scientific ML when needed.
- Versioned prediction model interface consumed by the prediction layer.
- Model registry/artefact storage and reproducible training metadata.

Do not force heavy training or long-running experiments into request-bound serverless functions.

## 3. Logical architecture

1. **Mission layer:** mission objectives, policy, constraints and decision context.
2. **Decision layer:** decision records, alternatives, authority and decision windows.
3. **Cognition layer:** reasoning over evidence, predictions, uncertainty and alternatives.
4. **Prediction layer:** future-state and risk forecasts.
5. **Understanding layer:** current state estimation and evidence interpretation.
6. **Perception layer:** observations, sensors, inspections and external data.
7. **Learning vertical:** datasets, feedback, evaluation, model training, approval and monitoring across all layers.

This preserves the established Aegis stack: Mission → Decision → Cognition → Prediction → Understanding → Perception, with Learning across all layers.

## 4. Data flow

1. Data sources produce observations or records.
2. Ingestion validates schema, unit, timestamp, source identity and quality.
3. Evidence normalisation creates canonical evidence records.
4. State estimator consumes evidence, never simulation GroundTruth.
5. Prediction engine consumes estimated state and relevant operating context.
6. Epistemic reliability evaluates trustworthiness of evidence and prediction.
7. Decision engine evaluates alternatives against mission context and constraints.
8. Human decision owner selects/defers/requests information.
9. Intervention is executed or simulated.
10. Outcome evaluator compares observed results with expected/counterfactual results.
11. Reviewed outcomes may be admitted into learning datasets.

## 5. Key architectural boundaries

### Domain core versus infrastructure
Domain entities and algorithms must not import UI components or database SDKs.

### Operational inference versus evaluation
GroundTruth, future outcomes and labels must not be accessible to operational inference functions.

### LLM versus deterministic engineering logic
LLMs can interpret and explain. Deterministic/validated engineering models perform numerical calculations and enforce constraints. An LLM response must not override hard safety constraints.

### Data persistence versus event history
Current state can be materialised for fast access, but evidence, decisions, interventions and outcomes need immutable historical records.

### Simulation versus real-world data
Use explicit environment/source labels. Never merge simulated and operational records without an explicit dataset and provenance boundary.

## 6. Suggested package boundaries

- `packages/domain`
- `packages/engineering-core`
- `packages/simulation`
- `packages/estimation`
- `packages/prediction`
- `packages/cognition`
- `packages/decision`
- `packages/evaluation`
- `packages/experiments`
- `packages/model-contracts`
- `apps/web`
- `convex`
- `ml/`

The exact monorepo layout can be decided during implementation. Do not create empty packages merely to match this proposal.

## 7. Reliability and safety

- All calculations should be deterministic where inputs/configuration are fixed.
- Record algorithm/model version and configuration.
- Use explicit units and validated ranges.
- Handle missing data explicitly.
- Make uncertainty and limitations first-class.
- Keep human approval for consequential actions.
- Log decisions and changes (spec: §9 Observability).
- Support model rollback and fallback.
- Test tenant isolation and permission boundaries.

## 8. Interfaces and contracts (Proposed)

### Application data plane
- Convex functions are the API.
- Contract pattern: every query/mutation takes organisation-scoped access via `convex/auth.ts` helpers (`requireUserIdentity`, `requireMembership`, `listUserOrganisationIds`); unauthenticated → rejected; cross-organisation access impossible by construction.
- Current deployed functions: `organizations:listMine`, `organizations:getWithContext`, `organizations:create`.

### Contract rules
- All functions validate args (Convex validators).
- Errors are explicit typed failures, never silent nulls.
- Responses never include other tenants' data or GroundTruth.
- Contracts are versioned by schema version (DOMAIN_MODEL); additive changes preferred, breaking changes require migration note.

### Auth boundary
- Next.js routes (`src/proxy.ts` `clerkMiddleware`) protect pages.
- Convex enforces data authorisation server-side.
- JWT provider `applicationID: "convex"` (`convex/auth.config.ts`).

### Model interface
- `AI_ML_LEARNING_SPEC.md` §6 is the prediction model contract (model identity/version, feature schema, horizon, distribution, uncertainty, limitations, inference timestamp); the Aegis prediction layer consumes it.
- LLM adapter interface: planned provider-independent adapter (prompt + output schema, retries, cost limits) — status Proposed / Not verified.

### Wire payload schemas
- Per-function wire payload schemas are to be documented during domain migration — status pending.

## 9. Observability (Proposed)

### Logging
- Structured logs with correlation fields (organisationId, userId, requestId, entity IDs).
- Must log: authorisation denials, ingestion rejections, estimator runs, decision/intervention/audit events, model promotions/rollbacks.
- Must never log: secrets, GroundTruth, full evidence/decision payloads (IDs only at info level).

### Metrics
- Availability/error rate, p95 latency (AEG-NFR-008), ingestion accept/reject rate, staleness of newest observation per channel, active sessions.
- Dashboards per deployment (Proposed).

### Alerting
- Severity taxonomy: P1 outage/data-integrity; P2 threshold breach (drift/override-rate/missing channels — PRD §4 Operational thresholds); P3 degradation.
- Audit-log write failures alert as P1.
- Dedup and escalation rules apply.
- Alert thresholds live in config, not code (AEG-NFR-013).

### Audit log
- Append-only; queryable in the Administration area (INFORMATION_ARCHITECTURE); retention per DATA_STRATEGY §10 (AEG-NFR-005 / AEG-NFR-011).

### Model monitoring
- Lives in `EVALUATION_AND_MODEL_GOVERNANCE.md` §6 — cross-reference only, not duplicated here.

### Distributed tracing
- Deferred; single-tenant-scale request correlation via correlation IDs is sufficient initially (Proposed).

## 10. Deployment responsibility

Vercel hosts the web application and suitable lightweight server functions. Convex provides application data and reactive workflows. Long-running simulation batches, scientific training and heavy inference may require a separate worker or service. The architecture should support this separation without requiring it on day one.
