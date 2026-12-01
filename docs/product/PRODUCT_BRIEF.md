# Aegis Product Brief

## 1. Product definition

**Aegis is an Engineering Intelligence System for critical infrastructure.**

It helps engineering teams make better decisions under uncertainty by continuously interpreting asset evidence, estimating current condition, forecasting possible futures, evaluating intervention choices, recording human decisions, observing consequences and learning from experience.

The product's central value is not prediction accuracy alone. It is improved engineering decision quality.

## 2. Problem

Critical infrastructure decisions are made using incomplete, noisy, delayed, conflicting and sometimes unreliable evidence. Engineering teams must decide whether to monitor, investigate, inspect, prepare, intervene or escalate while balancing safety, continuity, cost, time, mission requirements and uncertainty.

Traditional monitoring and predictive systems often provide measurements, alerts or forecasts without adequately connecting them to:
- the reliability and independence of evidence;
- the uncertainty surrounding the current asset state;
- the mission and decision context;
- the time window in which action remains meaningful;
- alternative actions and their consequences;
- the quality of the decision given what was knowable at the time;
- learning from actual outcomes.

Aegis addresses this gap by connecting evidence to engineering reasoning and accountable decisions.

## 3. Product vision

Build a system that can continuously improve engineering decisions under uncertainty while keeping human experts accountable for consequential decisions.

## 4. Product objectives

1. Build a traceable representation of asset condition from heterogeneous evidence.
2. Make uncertainty, evidence gaps, disagreement and provenance visible.
3. Produce forecasts with explicit horizons and uncertainty.
4. Evaluate candidate actions against mission objectives, constraints and decision context.
5. Support human understanding, comparison, selection, deferral and information requests.
6. Record immutable decision context and the rationale available at decision time.
7. Link interventions to observed outcomes and counterfactual evaluation where appropriate.
8. Improve models and decision policies through controlled, reproducible evaluation.
9. Preserve a clear boundary between operational evidence, simulation truth and evaluation labels.

## 5. Primary users

These are proposed product roles; detailed permissions should be finalised during implementation.

- **Asset / Reliability Engineer:** interprets condition evidence, forecasts and maintenance options.
- **Operations Manager:** balances continuity, mission priorities, time and operational constraints.
- **Engineering Decision Owner:** reviews alternatives, records decisions and accepts accountability.
- **Maintenance / Inspection Specialist:** performs inspections and interventions and records findings.
- **Researcher / Model Evaluator:** configures simulations, runs experiments and assesses model/policy performance.
- **Organisation Administrator:** manages organisation context, users, assets and configuration.

One person may hold multiple roles in an early deployment.

## 6. Core value proposition

Aegis connects the complete engineering decision loop:

**Observe → Interpret → Predict → Evaluate → Decide → Act → Observe Outcome → Reflect → Learn → Improve**

The product should make it possible to answer:
- What do we currently believe about the asset?
- What evidence supports that belief?
- How reliable, recent and independent is that evidence?
- What could happen over relevant future horizons?
- What decisions are available and feasible?
- What is the cost of waiting or gathering more information?
- What did the human decision-maker choose and why?
- What actually happened?
- What should the system learn from the experience?

## 7. Product scope

### Core product
- Organisation and mission context.
- Asset registry and asset overview.
- Evidence and sensor observations.
- State estimation and uncertainty.
- Prediction and forecast horizons.
- Epistemic reliability and action posture.
- Decision centre and alternative comparison.
- Human decision records.
- Interventions and inspection workflow.
- Outcome evaluation.
- Experiment and research workspace.
- Model/data learning governance.

### Initial research asset
The existing simulation uses a wind turbine-like asset (`ast-sim-001`) and six sensor channels: vibration, temperature, speed, load, stress and power. This is a research/simulation baseline, not proof of a production wind-turbine integration.

### Out of scope for initial migration
- Autonomous physical actuation.
- Unsupervised online model updates in production.
- Claiming universal superiority over existing maintenance policies.
- Treating an LLM as the source of truth for engineering calculations.
- Supporting every asset class before one asset class is validated.

## 8. Success measures

Product and research measures must be distinguished.

### Product adoption and workflow
- Percentage of decisions with complete decision context.
- Percentage of recommendations reviewed by a human.
- Time from evidence availability to decision.
- Inspection/intervention completion rate.
- Percentage of outcomes linked to originating decisions.
- User ability to identify evidence gaps and uncertainty.

### Engineering intelligence
- Estimation error and bias.
- Prediction MAE/RMSE by horizon and asset class.
- Prediction interval coverage and calibration.
- Evidence provenance completeness.
- False alarm and missed-degradation rates.
- Decision feasibility and constraint violations.
- Decision quality under the information available at decision time.
- Outcome quality and intervention effectiveness, reported separately.

No single composite Aegis score should be introduced without a defensible definition and validation.

## 9. Product boundaries

Aegis is a decision-support system. It may explain, compare, recommend, request information and record decisions. Human operators retain accountability for safety-critical decisions and physical actions.

## 10. Assumptions requiring validation

- Initial operational asset class and customer segment.
- Actual telemetry integrations and sampling rates.
- Applicable engineering standards and regulatory requirements.
- Organisation roles and approval authority.
- Data rights, privacy, retention and hosting requirements.
- Which models are suitable for each asset and failure mode.
