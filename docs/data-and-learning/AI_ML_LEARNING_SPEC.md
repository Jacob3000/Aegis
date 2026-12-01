# Aegis AI/ML Learning Specification

## 1. Purpose

Improve Aegis's engineering understanding, prediction capability and decision support through distinct, measurable learning systems.

Do not describe all of this as "training the AI". Different capabilities require different methods and evidence.

## 2. Three learning tracks

### Track A — Engineering prediction

Objective: predict asset state, degradation, failure risk or remaining useful life.

Candidate model families:
- linear and regularised regression;
- Random Forest;
- Gradient Boosting;
- time-series models;
- survival analysis for time-to-event;
- physics-informed or hybrid models where justified.

Model choice depends on the target, data volume, censoring, operating context and validation requirements.

Inputs may include:
- telemetry features and trends;
- load/operating regime;
- asset configuration and age;
- maintenance history available before prediction time;
- valid inspection evidence available at prediction time.

Targets may include:
- measured degradation at a defined future horizon;
- failure within a defined time window;
- time to a confirmed event;
- condition band at follow-up.

Each target needs a formal label definition.

### Track B — Engineering knowledge and reasoning

Objective: help users and Aegis interpret engineering documentation and explain evidence.

Initial approach:
- document ingestion and extraction;
- source-aware retrieval (RAG);
- engineering ontology/structured concepts;
- citations to source documents and page/section;
- structured output schemas;
- expert review for high-impact interpretations.

Potential knowledge:
- asset manuals;
- inspection standards and procedures;
- engineering standards with appropriate licensing;
- failure analysis reports;
- maintenance procedures;
- technical research papers;
- approved internal engineering guidance.

LLM boundaries:
- LLM can summarise, extract, classify and explain with citations.
- LLM must not invent missing measurements or standards.
- Numerical engineering calculations should use validated deterministic code or validated domain models.
- LLM output must not override hard constraints or human authority.
- If evidence is insufficient, the model should say so.

Fine-tuning is not the first step. Establish a curated knowledge base, retrieval quality evaluation and task-specific test set first.

### Track C — Decision and outcome learning

Objective: understand which decision approaches work under different contexts and constraints.

Initial approach:
- immutable decision-context snapshots;
- alternative and selected-action records;
- intervention execution status;
- outcome linkage;
- expert decision-quality review;
- comparative policy experiments;
- sensitivity analysis.

Later research options:
- contextual bandits;
- offline reinforcement learning;
- causal inference;
- counterfactual evaluation.

These methods require careful treatment of selection bias, confounding, unobserved alternatives and safety. Do not use online reinforcement learning to control real assets without a separate safety case and approval.

## 3. Learning lifecycle

1. Define the engineering target and intended use.
2. Define the label and observation horizon.
3. Identify authorised data sources.
4. Build a versioned dataset.
5. Validate quality and leakage.
6. Establish a simple baseline.
7. Train candidate models.
8. Evaluate overall and subgroup performance.
9. Calibrate uncertainty/probability estimates.
10. Review failure cases and operational limitations.
11. Obtain engineering approval.
12. Deploy as a versioned model.
13. Monitor drift and performance.
14. Roll back if acceptance criteria fail.
15. Add reviewed new outcomes to a future dataset version.

## 4. First research model recommendation

Start with a bounded degradation-estimation/forecasting task for the existing wind-turbine simulation.

A first model experiment can compare:
- simple persistence or linear-trend baseline;
- Random Forest;
- Gradient Boosting.

Do not start with a complex deep-learning model before a reliable dataset and baseline exist.

For failure prediction, define the failure event and time horizon before training. If failure labels are sparse or censored, consider survival analysis rather than treating every row as a binary label.

## 5. Training metadata

Every training run records:
- experiment ID;
- dataset version;
- source-data versions;
- target definition;
- feature schema;
- split strategy;
- random seed;
- code commit/version;
- hyperparameters;
- software/library versions;
- metrics and subgroup results;
- calibration report;
- artefact location/checksum;
- reviewer and approval state.

## 6. Model interface

Prediction models should implement a provider-independent contract conceptually equivalent to:

- model identity and version;
- supported asset types and targets;
- input feature schema;
- prediction horizon;
- predicted value/distribution;
- uncertainty or confidence interval;
- known limitations;
- inference timestamp.

The Aegis prediction layer consumes this contract. It should not be coupled to a particular vendor API or model framework.

## 7. Model learning is not automatic self-improvement

Aegis must not automatically retrain or promote models simply because new data arrives. Data must be validated, labels reviewed, model candidates evaluated and promotion approved.

## 8. Research progression

1. Validate simulation behaviour and baseline metrics.
2. Establish a clean synthetic dataset and data-generation manifest.
3. Acquire authorised real-world data.
4. Compare models with time/asset-aware splits.
5. Evaluate calibration and uncertainty.
6. Evaluate whether model improvements change engineering decisions beneficially.
7. Conduct shadow deployment before operational use.
8. Promote only after approval.
