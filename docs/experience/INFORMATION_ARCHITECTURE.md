# Aegis Information Architecture

## 1. Primary navigation

The exported application includes navigation/views corresponding to:
- Centre
- Mission
- Decisions
- Assets
- Evidence / Epistemic
- Reasoning
- Learning
- Sandbox
- Experiments
- Research

The target information architecture groups these into user-facing areas:

## 2. Proposed navigation

### Aegis Centre
Purpose: overview of current decision priorities, mission status, key assets and items requiring attention.

### Operations
- Mission Centre
- Asset Explorer
- Evidence Workspace

### Intelligence
- Reasoning Workspace
- Predictions
- Epistemic Reliability

### Decisions
- Decision Centre
- Decision Workspace
- Decision History
- Interventions
- Outcomes

### Research
- Sandbox
- Experiments
- Comparative Analysis
- Multi-seed Research
- Adaptive Policy Research
- Epistemic Research

### Learning
- Datasets
- Model Versions
- Training Runs
- Evaluation
- Feedback Review
- Deployment / Rollback

### Administration
- Organisation
- Members and roles
- Asset configuration
- Policies and constraints
- Integrations
- Audit log

Administration and full dataset/model management are target capabilities, not all verified in the current export.

## 3. Navigation rules

- Keep operational workflows separate from research/simulation workflows.
- Make it clear when a user is viewing simulated data versus operational data.
- Provide contextual links between asset, evidence, reasoning, decision, intervention and outcome.
- Preserve the selected asset/mission/decision context when navigating between related views.
- Do not mix model training controls into the everyday asset monitoring experience.
- Do not expose GroundTruth in operational views.
