# Aegis Product and Engineering Principles

These principles are product constraints, not decorative statements.

## 1. Engineering Intelligence

Engineering Intelligence is the capability to continuously improve engineering decisions under uncertainty.

## 2. Engineering Cognition

Engineering Cognition is the reasoning mechanism through which Aegis interprets evidence, evaluates possibilities and supports decisions.

## 3. Four laws of Aegis

1. Every engineering decision is made under uncertainty.
2. Information is valuable only when it can change a decision.
3. Prediction is valuable only when connected to action.
4. Intelligence must improve through experience.

## 4. Three spaces

- **Physical Space:** the real asset, its condition, operating environment and physical consequences.
- **Information Space:** observations, measurements, records, models, evidence quality and uncertainty.
- **Decision Space:** missions, objectives, constraints, alternatives, authority, choices and actions.

Aegis must preserve the distinction between these spaces.

## 5. Mission over asset alone

Aegis optimises for the mission, not merely the isolated asset. Asset condition is evaluated in the context of mission objectives, safety, continuity, cost, time, regulation and organisational policy.

## 6. Decision quality versus outcome quality

- **Decision Quality:** whether the decision was reasonable given the evidence, uncertainty, constraints and context available at decision time.
- **Outcome Quality:** what happened after the decision.

A good decision can have a bad outcome due to uncertainty. A poor decision can have a favourable outcome by chance. Never use outcome alone as the label for decision quality.

## 7. Decision Window

A Decision Window is the finite period during which an intervention or choice remains meaningful. The value of information and cost of delay must be considered in relation to this window.

## 8. Decision Context

Decision Context includes:
- mission and operational objective;
- organisational policy and authority;
- safety and regulatory constraints;
- risk appetite;
- operating conditions;
- available resources and cost;
- decision window;
- evidence available at the time.

## 9. Human accountability

Aegis recommends and explains. It does not silently assume authority to perform safety-critical physical actions. Human decisions and overrides must be recorded with context.

## 10. Evidence discipline

Evidence must carry source identity, timestamp, unit, quality, provenance, validity and uncertainty where applicable. Correlated measurements must not be counted as independent evidence.

## 11. GroundTruth isolation

Simulation GroundTruth is for simulation internals and evaluation only. It must not enter operational evidence, estimation, prediction, epistemic reliability or decision logic.

## 12. Learning discipline

Models are trained and evaluated against controlled datasets. Model changes are versioned, compared with baselines, reviewed and approved before operational deployment.

## 13. Confidence language

Use the project's established confidence labels where applicable: **Established**, **Emerging**, **Exploratory**. Do not communicate hypotheses as established facts.
