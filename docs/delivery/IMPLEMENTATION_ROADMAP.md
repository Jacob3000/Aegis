# Aegis Implementation and Migration Roadmap

## Guiding strategy

Migrate in controlled increments. Preserve the validated engineering intelligence core and research baselines. Avoid combining research corrections, framework migration, data modelling and ML training in one change.

## Stage 0 — Source baseline and audit

Deliverables:
- source archive preserved;
- source inventory;
- dependency inventory;
- known defects and research limitations;
- baseline test/type/build results captured.

Acceptance:
- original export remains unchanged and recoverable;
- exact source version is identified.

## Stage 1 — Research integrity correction

Scope:
- implement the Stage 4E.1a.2 historical evidence preservation and unresolved-contradiction safety corrections;
- reproduce reported failure seeds 3, 5 and 7;
- rerun multi-seed conflicting inspection scenario;
- preserve GroundTruth isolation and PRNG invariance;
- keep Experiment A unchanged.

Acceptance:
- no unresolved contradiction is treated as resolved solely through pooled evidence;
- valid non-faulty historical observations are not erased by failed current inspection verification;
- no double-counting;
- tests, type check and build pass;
- validation report and source version are archived.

## Stage 2 — Target application shell

Scope:
- create Next.js + TypeScript app;
- establish Vercel deployment;
- establish Convex data/backend integration;
- configure identity separately;
- establish environment and secret management;
- create basic app shell and organisation context.

Acceptance:
- deploy succeeds;
- authenticated tenant context can be resolved;
- tenant data access is enforced server-side/data-boundary;
- no secrets are exposed in client bundle.

## Stage 3 — Domain core extraction

Scope:
- extract domain types and deterministic engines from Vite app;
- remove UI and infrastructure dependencies from core modules;
- port simulation, evidence, estimation, prediction, reliability, decision and evaluation modules;
- preserve public contracts where possible.

Acceptance:
- domain core tests run independently of web app;
- fixed-seed simulation behaviour is reproducible;
- no GroundTruth leakage;
- Experiment A baseline is preserved.

## Stage 4 — Application data model

Scope:
- organisation, user membership, mission, asset, sensor, observation, inspection, decision, intervention, outcome, experiment and model/dataset metadata.
- implement ingestion validation, provenance and audit history.

Acceptance:
- tenant boundaries tested;
- schema and units validated;
- immutable decision and experiment snapshots preserved.

## Stage 5 — Product workflows

Suggested order:
1. Centre and Mission Centre.
2. Asset Explorer.
3. Evidence Workspace.
4. Reasoning and Prediction.
5. Decision Centre / Decision Workspace.
6. Inspection and intervention workflow.
7. Outcome evaluation.
8. Research and Experiment workspace.
9. Learning workspace.

Acceptance:
- workflows satisfy PRD and user journeys;
- demo/simulation data is clearly labelled;
- errors and unavailable states are explicit.

## Stage 6 — Data and learning foundation

Scope:
- dataset manifests and versioning;
- data quality and label review;
- offline Python training/evaluation pipeline;
- baseline prediction models;
- model artefact/version metadata.

Acceptance:
- reproducible training;
- leakage-safe splits;
- baseline comparison;
- calibration and subgroup reporting;
- no automatic production promotion.

## Stage 7 — Controlled model integration

Scope:
- model adapter interface;
- model registry/approved versions;
- inference integration;
- shadow evaluation;
- monitoring and rollback.

Acceptance:
- model output has provenance/version/uncertainty;
- model can be rolled back;
- engineering approval is recorded;
- decision engine still enforces constraints and human accountability.

## Delivery discipline

For each stage:
- agree scope;
- inspect current code;
- write tests first where practical;
- implement a small vertical slice;
- run test/type/build;
- document changes and limitations;
- do not begin the next stage until acceptance criteria are met.
