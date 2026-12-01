# Aegis — Cursor Product Documentation Pack

**Purpose:** Product and implementation reference for continuing Aegis development in Cursor.

This pack is grounded in:
- The uploaded `aegis.zip` source export.
- The Aegis research and architecture decisions established in the project conversations.
- Explicitly labelled recommendations where the source export does not yet implement a capability.

## How Cursor should use these documents

1. Read `CURSOR_GUIDE.md` first.
2. Read the product brief and PRD before implementing user-facing functionality.
3. Read the architecture and domain model before changing core logic or persistence.
4. Read the data and learning documents before creating datasets, training pipelines, or model integrations.
5. Treat `delivery/IMPLEMENTATION_ROADMAP.md` as the staged delivery plan.
6. Do not assume a proposed capability is already implemented. Each document distinguishes **Existing**, **Research-defined**, **Proposed**, and **Not yet verified**.
7. Requirements carry stable identifiers (`AEG-REQ-`, `AEG-ACC-`, `AEG-NFR-`) defined in `product/PRD.md` and registered in `delivery/REQUIREMENTS_TRACEABILITY.md`. Cite the relevant identifier in tests, commits and change reports; never renumber or reuse identifiers.

## Document index

| Document | Purpose |
|---|---|
| `CURSOR_GUIDE.md` | Rules for AI-assisted implementation and source-of-truth hierarchy |
| `product/PRODUCT_BRIEF.md` | Product vision, problem, users, value and scope |
| `product/PRD.md` | Product requirements, acceptance criteria, NFRs, permission matrix, telemetry/retention/thresholds (`AEG-REQ`/`AEG-ACC`/`AEG-NFR` IDs) |
| `product/PRODUCT_PRINCIPLES.md` | Non-negotiable Aegis principles |
| `experience/USER_JOURNEYS_AND_FLOWS.md` | Primary workflows and user journeys |
| `experience/INFORMATION_ARCHITECTURE.md` | Navigation and product areas |
| `architecture/SYSTEM_ARCHITECTURE.md` | Target application and intelligence architecture |
| `architecture/DOMAIN_MODEL.md` | Domain concepts, entities and relationships |
| `data-and-learning/DATA_STRATEGY.md` | Data sources, quality, provenance and governance |
| `data-and-learning/AI_ML_LEARNING_SPEC.md` | Prediction, knowledge reasoning and decision learning |
| `data-and-learning/EVALUATION_AND_MODEL_GOVERNANCE.md` | Evaluation, model approval, monitoring and rollback |
| `delivery/IMPLEMENTATION_ROADMAP.md` | Migration and delivery stages |
| `delivery/REQUIREMENTS_TRACEABILITY.md` | Requirement status and evidence register |

## Status vocabulary

- **Existing in export:** found in the uploaded source archive.
- **Research-defined:** established in Aegis project research/conversation, but not necessarily fully implemented in the export.
- **Proposed:** recommended product capability or implementation direction.
- **Not verified:** cannot be confirmed from the source archive.
- **Deferred:** intentionally excluded from the current implementation stage.

## Important baseline warning

The uploaded ZIP is a pre-correction source snapshot. It does not include the later Stage 4E.1a.2 correction for historical evidence preservation and unresolved inspection contradictions. Do not treat the ZIP as a validated final estimator baseline. Resolve and validate those defects before declaring the migrated estimator accepted.

The export is a React + TypeScript + Vite application. The target product direction is Next.js + TypeScript, Vercel for hosting, Convex for application data and workflows, and a separate Python environment/service for substantial model training when needed. Authentication setup is intentionally outside this documentation pack.
