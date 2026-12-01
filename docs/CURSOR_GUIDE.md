# Cursor Guide — Aegis

## Mission

Continue building Aegis as an Engineering Intelligence System: a system that improves engineering decisions under uncertainty by combining engineering evidence, state estimation, prediction, epistemic reasoning, decision evaluation, human judgement and learning from outcomes.

Aegis is not merely a chatbot, predictive-maintenance dashboard, or generic asset-management application.

## Required reading order

1. `README.md`
2. `product/PRODUCT_BRIEF.md`
3. `product/PRODUCT_PRINCIPLES.md`
4. `product/PRD.md`
5. `architecture/SYSTEM_ARCHITECTURE.md`
6. `architecture/DOMAIN_MODEL.md`
7. `experience/USER_JOURNEYS_AND_FLOWS.md`
8. `data-and-learning/DATA_STRATEGY.md`
9. `data-and-learning/AI_ML_LEARNING_SPEC.md`
10. `data-and-learning/EVALUATION_AND_MODEL_GOVERNANCE.md`
11. `delivery/REQUIREMENTS_TRACEABILITY.md`
12. `delivery/IMPLEMENTATION_ROADMAP.md`

## Source-of-truth hierarchy

When information conflicts, use this order:

1. Explicit user instruction in the current task.
2. Accepted Aegis research decisions and validated experiment records.
3. Current source code and tests for what is actually implemented.
4. These product documents for intended product behaviour.
5. Cursor assumptions or generic framework conventions.

Do not silently reconcile contradictions. Identify them and ask for a decision or document the discrepancy.

## Implementation rules

- Before changing code, inspect the relevant modules, tests and callers.
- Prefer small, reversible changes over broad rewrites.
- Do not rewrite the engineering intelligence core merely to fit a UI or database framework.
- Keep domain engines independent of React, Convex, Vercel and any LLM provider.
- Keep deterministic calculations deterministic.
- Preserve seeded simulation behaviour and random-number-generator isolation.
- Preserve provenance, timestamps, units, uncertainty and source identity.
- Never pass GroundTruth into operational estimation, prediction, epistemic reliability or decision logic. GroundTruth is simulation/evaluation-only.
- Never treat synthetic simulation data as real-world operational data.
- Never treat a recommendation as an executed action.
- Never treat a decision as successful solely because the outcome was favourable; assess decision quality using information available at decision time.
- Do not make the system autonomously execute safety-critical physical actions.
- Do not introduce model training or online learning without an explicit dataset, evaluation protocol, approval gate and rollback plan.
- Do not weaken or delete tests to make a change pass.
- Do not modify archived Experiment A definitions/results while implementing unrelated functionality.
- Implement requirements against their stable identifiers: cite `AEG-REQ-`/`AEG-ACC-`/`AEG-NFR-` (PRD) in tests and change reports, and update `delivery/REQUIREMENTS_TRACEABILITY.md` when status changes.

## Work protocol

For every substantial task:

1. State the intended scope and affected modules.
2. Inspect current implementation and relevant tests.
3. Identify assumptions and unresolved product decisions.
4. Propose a concise implementation plan.
5. Implement only the approved scope.
6. Add or update tests.
7. Run tests, type checks and build.
8. Report files changed, behaviour changed, test evidence, limitations and follow-up work.

If a requested capability is not supported by current code or documentation, state that explicitly. Do not invent an implementation and describe it as existing.

## Current migration constraints

- Current exported app: React + TypeScript + Vite.
- Target direction: Next.js + TypeScript.
- Hosting target: Vercel.
- Application data/workflow backend target: Convex.
- Authentication setup is managed separately by the project owner; do not spend implementation time on account setup unless explicitly requested.
- Heavy training and scientific experiments should not be forced into request-bound web functions. Use a separate worker or Python runtime where appropriate.
