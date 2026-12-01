# Aegis Evaluation and Model Governance

## 1. Why evaluation is central

Aegis is intended to improve engineering decisions under uncertainty. Model accuracy is necessary for some tasks but is not sufficient to establish decision value.

Evaluate separate layers separately.

## 2. Evaluation layers

### State estimation
- MAE / RMSE against independent reference measurements.
- Bias.
- Error by condition band and operating regime.
- Uncertainty interval coverage and width.
- Evidence agreement and provenance integrity.
- Performance under missing, noisy, faulty and conflicting evidence.

### Prediction
- MAE / RMSE by forecast horizon.
- Bias by horizon.
- Prediction interval coverage.
- Calibration of event probabilities.
- Performance by asset/failure mode/operating regime.
- Drift and uncertainty-driver analysis.

### Epistemic reliability
- Whether reliability tracks evidence quality and predictive trustworthiness.
- Behaviour under independent corroboration, missing data and contradictions.
- Reliability calibration against defined correctness/trust targets.
- Sensitivity to component scores and thresholds.
- Avoid conflating asset degradation with evidence reliability.

### Decision quality
Assess whether the choice was reasonable using only information available at decision time:
- mission alignment;
- safety and hard-constraint compliance;
- continuity;
- cost and time;
- information sufficiency;
- reversibility;
- uncertainty;
- decision window and cost of delay;
- rationale and authority.

### Outcome quality
Evaluate observed consequences:
- asset condition;
- failure/near miss;
- downtime;
- maintenance cost;
- mission disruption;
- intervention effectiveness.

Decision quality and outcome quality must be reported separately.

## 3. Experiment integrity

Each experiment must preserve:
- objective and hypothesis;
- scenario definition/version;
- seeds;
- initial conditions;
- model and policy versions;
- configuration;
- run count and failures;
- evaluation metrics;
- analysis method;
- known limitations.

Comparisons must use equivalent initial conditions and seeds where appropriate. Do not cherry-pick seeds or omit failed runs without explanation.

## 4. Aegis Experiment A

Experiment A is an archived research baseline: 8 urgency × reliability conditions, 3 policies, 5 seeds, 120 runs.

The three policy definitions and historical results must be preserved. Do not edit the archived experiment to accommodate new features. New experiments receive new IDs/versions.

## 5. Model promotion gates

A candidate model must pass:
1. Data quality and leakage review.
2. Baseline comparison.
3. Overall performance threshold defined for the use case.
4. Subgroup performance review.
5. Calibration and uncertainty review.
6. Robustness and edge-case testing.
7. Engineering review and approval.
8. Shadow deployment where appropriate.
9. Rollback readiness.

Thresholds must be defined per task and asset class; do not invent universal thresholds.

### Proposed numeric gates (defaults — must be calibrated per task/asset class)

All values below are Proposed defaults only; they do not replace the per-task requirement above.

| Gate | Proposed threshold |
| --- | --- |
| Point-forecast MAE | ≤ baseline (champion) MAE, with statistical test |
| Interval empirical coverage (90% interval) | within [0.85, 0.95] |
| Calibration slope | within [0.8, 1.2] |
| False-alarm rate | ≤ use-case limit |
| Missed-degradation rate | ≤ use-case limit |
| Minimum test samples before gate evaluation | n ≥ 200 |
| Feature drift (PSI) | ≤ 0.2 |

- Uncertainty floor 0.08 (AEG-ACC-013) and horizons 7/14/30 days (AEG-REQ-023) are Research-defined and out of scope for these gates.
- Condition-band cut-points remain Deferred.
- Per-use-case acceptance values are an open decision (REQUIREMENTS_TRACEABILITY).

## 6. Monitoring

Monitor:
- feature/data drift;
- missingness and sensor quality;
- prediction error when labels arrive;
- calibration;
- subgroup performance;
- model availability/latency;
- rate of human overrides;
- recommendation acceptance and rationale;
- outcome linkage completeness.

Human overrides are valuable feedback but are not automatically correct labels.

### Alert rules (Proposed)

Monitoring signals become the alert rules below. All thresholds are Proposed. Alerting never auto-executes actions; every action is human. Alerting home: PRD §4 Operational thresholds and SYSTEM_ARCHITECTURE §9 Observability (§9 added in parallel).

| Signal | Proposed alert condition | Severity | Action |
| --- | --- | --- | --- |
| Feature/data drift | PSI > 0.2 | P2 | Human review; never automatic rollback unless pre-approved — rollback remains a human action per AEG-REQ-062. |
| Missingness / sensor quality | missingness > 20% over 6h | P2 | Human review of affected assets and channels. |
| Human override rate | override rate > 2× rolling baseline | P3 | Human review of override rationale; overrides are not auto-accepted labels. |
| Outcome linkage completeness | linkage completeness < 95% | P3 | Human review of labelling pipeline. |
| Model latency | p95 model latency SLO breach | P2 | Human review; degrade/rollback decision stays human per AEG-REQ-062. |
| Prediction error / calibration drift | gated by §5 gates; breach of any Proposed gate | P2 | Human review before any promotion or rollback. |

## 7. Versioning

Version:
- dataset;
- feature schema;
- estimator;
- prediction model;
- reliability method;
- decision policy;
- prompt/retrieval configuration where relevant;
- experiment and evaluation report.

A decision record must preserve the versions that generated its recommendation.

## 8. Rollback and safety

- Keep the previous approved model available.
- Do not overwrite model artefacts.
- Disable or roll back a model when acceptance criteria fail.
- Provide a transparent fallback state.
- Never silently fall back to an unvalidated model.
- Maintain human authority for consequential actions.
