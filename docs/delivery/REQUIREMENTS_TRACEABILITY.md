# Aegis Requirements Traceability and Status Register

Status is based on the uploaded source export and established Aegis research context. It is not a certification of production readiness.

Requirement identifiers (`AEG-REQ-`, `AEG-ACC-`, `AEG-NFR-`) are defined in `product/PRD.md` and are stable: never renumber or reuse.

## Capability register

| ID(s) | Capability | Status | Evidence / note | Next action |
|---|---|---|---|---|
| — | React + TypeScript application | Existing in export | Vite app and React 19 dependencies | Port UI incrementally to target app |
| AEG-REQ-001–004, AEG-ACC-001–002 | Mission Centre | Existing UI / partial workflow | MissionCentre component and mission types | Define persistence and acceptance |
| AEG-REQ-005–009, AEG-ACC-003–005 | Asset Explorer | Existing UI / simulated data | AssetExplorer and simulated asset | Define operational asset registry |
| AEG-REQ-010–015, AEG-ACC-006–008 | Evidence Workspace | Existing UI / partial evidence model | EvidenceWorkspace and provider abstractions | Strengthen provenance and audit trace |
| — | Simulation engine | Existing in export | `src/simulation/` | Preserve seeds and simulation contracts |
| AEG-REQ-016–022, AEG-ACC-009–013 | State estimation | Existing, known correction required | `src/estimation/estimator.ts` | Apply and validate Stage 4E.1a.2 |
| AEG-REQ-023–027, AEG-ACC-014–016 | Prediction engine | Existing in export | `src/prediction/engine.ts` | Address epistemic revision vs physical trend as separate work |
| AEG-REQ-033–039, AEG-ACC-021–024 | Decision engine | Existing in export | `src/decision/engine.ts` | Preserve deterministic rules and constraints |
| AEG-REQ-028–031, AEG-ACC-017–020 | Epistemic reliability | Existing in export | `src/evaluation/epistemicReliability.ts` | Further calibration research |
| AEG-REQ-032 | Action posture | Existing in export | `src/evaluation/actionPosture.ts` | Preserve distinction from selected action |
| — | Human decision workflow | Existing UI / domain flow | Decision Centre and Workspace components | Verify persistence and immutable snapshot |
| AEG-REQ-040–042, AEG-ACC-025–028 | Intervention simulation | Existing research implementation | intervention/outcome domain and simulation | Separate simulated from operational execution |
| AEG-REQ-043–045 | Inspection evidence loop | Existing but pre-correction snapshot | inspection tests and simulation | Fix Stage 4E.1a.2 before acceptance |
| AEG-REQ-046–050, AEG-ACC-029–031 | Outcome evaluation | Existing research implementation | outcome engine and evaluation UI | Add real outcome collection only with data source |
| AEG-REQ-051–056, AEG-ACC-032–035 | Experiment framework | Existing in export | experiment and research modules | Preserve archived baselines |
| — | Experiment A | Archived research baseline | 120 runs; 8 conditions × 3 policies × 5 seeds | Never overwrite; create new experiment versions |
| — | Stage 4E.1a.2 correction | Corrected in working tree | validated separately; not in uploaded ZIP | Covered — no further fix required |
| AEG-REQ-057–062, AEG-ACC-036–039 | Learning Workspace | Implemented (Stages 6–7) | Next.js Learning Centre + Convex datasets/reviews/training runs/model registry; governed inference provenance, shadow evaluation and monitoring | Add reviewer workflow polish and load operational data |
| — | Production data ingestion | Offline pipeline + governed bulk loader implemented | `packages/ingestion` (`aegis-ingest ingest/load`) safely extracts authorised zips, validates/quarantines, curates telemetry, and loads via admin-guarded `convex/ingestion.ts` mutations with checksum-matched manifest | Monitor accept/reject rate; scale curated subset |
| AEG-NFR-004, AEG-NFR-010 | Convex persistence | Implemented (Stage 2) | `apps/web/convex/` schema, auth, orgs on `beaming-labrador-464` | Extend to full domain model |
| — | Next.js application | Implemented (Stage 2) | `apps/web/` Next.js 16 shell, deployed to Vercel | Migrate remaining UI from Vite app |
| — | Python training pipeline | Implemented (Stage 6) | `packages/training`: stdlib offline pipeline with canonical checksums, leakage-safe splits, baselines, metrics/calibration/subgroups and Convex-ready run metadata | Extend adapters/registry in Stage 7 |
| — | LLM/RAG service | Not verified | SDK dependency exists; active source call not confirmed | Implement provider adapter and retrieval evaluation |
| AEG-REQ-061, AEG-REQ-062 | Model registry | Implemented (Stage 7) | `modelVersions.ts` evaluate → approve → deploy → rollback lifecycle; governed inference, shadow evaluation and monitoring in Convex | Validate against real operational data |
| — | Real operational wind-turbine data | Ingested + subset loaded | Hill of Towie 2024 SCADA + shutdown (21 Siemens turbines): full bundle generated; T01–T03 Jan-2024 subset (35,664 obs) loaded into Convex with checksum `fnv1a32:b7e1084d` and 25 pending label reviews | Review label candidates; expand loaded window |
| — | Autonomous actuation | Out of scope | Human accountability principle | No implementation planned |

## Documentation completeness

| Element | Status | Location | Note |
|---|---|---|---|
| Requirement IDs | Documented | PRD §3 (`AEG-REQ-001–062`, `AEG-ACC-001–039`) | Cite in tests and code changes |
| NFRs | Documented | PRD §4 (`AEG-NFR-001–013`) | Numeric targets Proposed, pending validation |
| Permission matrix | Documented (Proposed) | PRD §4 “Permission matrix” | Awaiting authority-model decision below |
| API contracts | Documented (Proposed) | SYSTEM_ARCHITECTURE §8 Interfaces and contracts | Function-level; extend with payload schemas during migration |
| Observability | Documented (Proposed) | SYSTEM_ARCHITECTURE §9 Observability | Model monitoring in EVALUATION §6 |
| Retention | Documented (Proposed) | DATA_STRATEGY §10 + PRD §4 Retention | Legal/residency input still required |
| Product telemetry | Documented (Proposed) | PRD §4 “Product telemetry” | Disambiguated from asset telemetry (DATA_STRATEGY §3) |
| Thresholds | Partial (Proposed) | PRD §4 Operational thresholds; EVALUATION §5 | Per-use-case acceptance values still open |

## Open product decisions

- Initial customer and deployment context.
- First real operational asset class.
- Required telemetry integrations and protocols — *product telemetry policy drafted (PRD §4); asset integrations still open*.
- Mission and decision authority model — *permission matrix drafted (PRD §4), proposed; confirm approval authority*.
- Required engineering standards and compliance scope.
- Data ownership, licensing, retention and residency — *retention schedule drafted (DATA_STRATEGY §10); residency/legal input open*.
- Exact model targets and label definitions.
- Acceptance thresholds for each prediction and decision-support use case — *operational thresholds drafted (PRD §4, EVALUATION §5); per-use-case values open*.
