# KEPLER REACH Unified World Architecture — Milestone Roadmap

**Date:** 2026-12-13  
**Repository:** `komfypools/KPR_Frontier`  
**Branch:** `main`  
**Architecture authority:** [Unified World Architecture Implementation Contract](KEPLER_REACH_UNIFIED_WORLD_ARCHITECTURE_2026-12-12.md)  
**Status (updated 2026-12-15):** M1–M2 accepted; M3 merged into `main` via PR #5; M4 core transactional lifecycle foundation accepted; M5 actual runtime bridge integration accepted with 321/321 repository tests, production collision/support/navigation/interaction checks, atomic replacement and true browser-reload resource reconstruction. PR #7 remains draft/unmerged and v0.6.194 remains unpublished. Runtime content changes remain milestone-gated.

## 1. Mission

Deliver one validated world architecture for KEPLER REACH / Haven Equatorial Frontier. All new natural and built features must use the existing One World runtime as the sole authority for logical identity, parentage, transforms, body context, spatial queries, gravity and physical simulation.

The work is milestone-gated. Each milestone has a concrete deliverable, verification evidence and an exit condition. A milestone is not complete because a document or schema exists; it is complete only when its acceptance evidence is recorded.

## 2. Operating rules

1. Keep the existing `main` branch. Do not create a parallel implementation branch unless a specific technical need is approved.
2. Preserve historical versioned JavaScript releases and existing surveys, reports, screenshots, manifests and runtime captures as immutable reference evidence.
3. No production-world demolition occurs during M0–M8 architecture and isolated-test work. M9 is now a clean-slate built-environment reset, governed by the reset decision record, a complete retirement manifest, a verified restore point and rollback plan.
4. Do not introduce a parallel entity registry, transform graph, gravity system, collision world, support solver, navigation world or lifecycle manager.
5. New runtime work must be isolated behind the approved WorldFeature integration boundary and must not be merged into a release until its relevant milestone gates pass.
6. AABB overlap is a broad-phase candidate, not proof of mesh penetration. Registered-inventory coverage is not complete render-scene coverage.
7. Every verification report uses `PASS`, `FAIL`, `NOT RUN` or `BLOCKED`, and identifies its evidence class: source/static, deterministic unit, headless browser integration, or live user-session observation.
8. No milestone may silently promote an inferred relationship or unverified field into a source-confirmed fact.

## 3. Milestone register

| ID | Milestone | Status | Deliverable |
|---|---|---|---|
| M0 | Architecture direction and evidence baseline | COMPLETE | Approved One World contract, canonical feature schema draft, existing survey and report baseline |
| M1 | Current-release source/API audit | COMPLETE — OWNER ACCEPTED | Release-aligned source map and architecture gap matrix |
| M2 | Canonical feature contract and semantic validator | COMPLETE — OWNER ACCEPTED | Schema, semantic validator, fixtures, CLI checks and CI report |
| M3 | Identity graph and coordinate/transform adapter | COMPLETE — MERGED TO MAIN (PR #5) | Stable ID, parent graph, body/frame conversion and browser/static acceptance evidence |
| M4 | Transactional construction and lifecycle | COMPLETE — CORE FOUNDATION ACCEPTED | Transactional construction/replacement/retirement, durable journal, retryable cleanup and concurrency safeguards |
| M5 | Physical registration and actor-context correctness | COMPLETE — ACCEPTED 2026-12-15 | Actual runtime ports, collision/support consumers, navigation/interaction discovery, atomic replacement and true reload reconstruction |
| M6 | Survey, evidence and performance acceptance | ACCEPTED — FUNCTIONAL SCOPE (LIMITATIONS RECORDED) | Stable Surveyor export identity/frame metadata, validated coverage safeguards, browser acceptance and preliminary frame-pacing comparison; spatial audit remains incomplete and representative device profiling remains outstanding |
| M7 | Complete vertical-slice feature | IN PROGRESS — FUNCTIONAL / EXACT-FIXTURE SURVEYOR GATES PASS; PERFORMANCE OPEN | Disposable Haven platform fixture with deterministic tests and production-browser traversal/interaction/replacement/reload/retirement evidence; exact-fixture Surveyor export is now verified; representative performance profile remains required |
| M8 | Haven master plan and content packages | PLANNED | Approved district/parcel/infrastructure plan and schema-valid content definitions |
| M9 | Clean-slate built-environment reset and rebuild | BLOCKED BY M7 + M8 + RESET PLAN | Retire existing built structures as a controlled batch; rebuild from approved new content packages |

### M0 — Architecture direction and evidence baseline

**Status: COMPLETE (documentation baseline exists).**

Existing evidence and decisions:
- `docs/architecture/KEPLER_REACH_UNIFIED_WORLD_ARCHITECTURE_2026-12-12.md`
- `docs/schemas/kepler-world-feature-v1.schema.json`
- `tests/unified-world-architecture.test.cjs`
- `docs/HAVEN_SPATIAL_REFERENCE_SYSTEM.md`
- `docs/HAVEN_SURVEYOR_SPECIFICATION.md`
- `docs/reports/spatial/` and `docs/audits/`

**Exit evidence:** the One World authority boundary, four-representation model, immutable identity rule, explicit parentage, physical-role separation, transactional lifecycle direction and no-demolition constraint are documented.

### M1 — Current-release source/API audit

**Status: COMPLETE — ACCEPTED BY ARCHITECTURE OWNER (2026-12-13).**

**Purpose:** reconcile the architecture contract with the actual current `main` runtime before implementing an adapter.

**Tasks**
1. Establish the exact current release and source blob on `main`; do not rely on older audit baselines without checking them against current source.
2. Map One World entity creation, identity lookup, parentage, transforms, body context and spatial query interfaces.
3. Map gravity resolution, actor support selection, collision discovery/registration, navigation obstacles and interaction registration.
4. Map object construction, event listeners, timers, render/GPU ownership and cleanup paths.
5. Identify APIs that are public, private, initialization-only, global-state-dependent or unsafe for multi-body use.
6. Trace the known Haven/Luna gravity-context question as a core world-system audit item; do not patch legacy railway content.
7. Compare the source/runtime inventory fields and explain the distinction between active entities, inspected objects, scene meshes, physical instances and supplemental collider/support entries.
8. Produce a gap matrix with exact file/function/line references, evidence class, impact, dependency and proposed adapter seam.

**Deliverables**
- `docs/architecture/KEPLER_REACH_WORLD_RUNTIME_GAP_MATRIX_2026-12-13.md`
- Updated source-reference section in the architecture contract, if required.

**Exit criteria**
- Every required architecture responsibility is mapped to a current source API or explicitly marked missing/unsafe.
- Current-release and historical evidence baselines are clearly distinguished.
- No live runtime behavior or world content is changed by this milestone.
- Every high-impact unknown has a specific verification plan.

### M2 — Canonical feature contract and semantic validator

**Dependencies:** M1 accepted.

**Tasks**
1. Review `kepler-world-feature-v1.schema.json` against the M1 gap matrix.
2. Keep JSON Schema validation for local shape and types; add semantic validation for rules JSON Schema cannot safely enforce.
3. Validate finite numeric values, normalized quaternions, ordered bounds, frame/unit compatibility and allowed root kinds.
4. Validate whole-catalog unique IDs, parent existence, acyclic parent graphs, owner references, stable component IDs and reference integrity.
5. Define immutable stable-ID syntax and uniqueness in M2; deterministic ID reservation/generation and persistence are M3 identity-adapter responsibilities. Never derive persistent IDs from array position or mutable coordinates.
6. Add positive and negative fixtures, including malformed, duplicate, cyclic, dangling-reference and valid nested examples.
7. Ensure validation is read-only and cannot mutate runtime state.

**Deliverables**
- Versioned validator module and CLI/test interface.
- Valid/invalid fixture catalog.
- Validation report format with path, rule ID, severity and actionable message.

**Exit criteria**
- All valid/invalid fixture catalogs produce expected outcomes.
- Duplicate IDs, missing/duplicate body roots, cycles, self-parenting, cross-body parentage, dangling owners, non-finite transforms, invalid quaternions and inverted bounds are rejected.
- CLI exit codes 0/1/2 and deterministic actionable JSON reports are tested.
- Stable IDs are immutable caller-supplied values in M2; deterministic reservation/generation is explicitly assigned to M3.
- Existing spatial-report validation remains separate from content-definition validation.

### M3 — Identity graph and coordinate/transform adapter

**Dependencies:** M1 and M2 accepted (both accepted 2026-12-13).

**Tasks**
1. Define the authoritative identity reservation and lookup path through One World.
2. Define logical parent/child relationships independently of render hierarchy.
3. Normalize legacy body aliases at input boundaries; persist canonical body IDs.
4. Define body-local, local-ENU, object-local and world-frame conversion boundaries.
5. Require immutable, versioned survey origins for persisted ENU placements.
6. Define transform composition through nested and rotating parents without persisting transient world-space placement as the durable planetary reference.
7. Add deterministic tests for round trips, nested transforms, rotating supports and insertion-order-independent generation.

**Exit criteria**
- No duplicate identity or orphan logical parent can be committed.
- Frame conversions round-trip within declared tolerances.
- World-space runtime transforms can be reconstructed from durable body-local definitions and authoritative parent transforms.

### M4 — Transactional construction and lifecycle

**Status: COMPLETE — CORE FOUNDATION ACCEPTED (2026-12-15).** The final core suite and browser acceptance passed; runtime-private resource wiring was deliberately handed to M5.

**Dependencies:** M2 and M3 accepted.

**Tasks**
1. Define one WorldFeature adapter as the only supported construction boundary.
2. Validate definitions and reserve identity before allocating runtime resources.
3. Create logical, render and physical representations with explicit ownership.
4. Track every allocated entity, mesh, geometry, material, collider, support surface, navigation entry, listener and timer.
5. Roll back all resources if any required stage fails.
6. Implement explicit removal policies: `cascade`, `reject-if-children` and `reparent`.
7. Make teardown idempotent and reverse dependency order.
8. Add failure injection at every construction stage.

**Exit criteria**
- Every injected failure returns the runtime to the pre-construction state.
- Repeated teardown is safe.
- No orphan entity, collider, support surface, navigation/interaction reference, listener, timer or owned GPU resource remains.

### M5 — Physical registration and actor-context correctness

**Status: COMPLETE — ACCEPTED (2026-12-15).** Final evidence: [321/321 release verification](https://github.com/komfypools/KPR_Frontier/actions/runs/49607453127), [SpaceTool/repository validation](https://github.com/komfypools/KPR_Frontier/actions/runs/49607453646), [production browser acceptance and true reload recovery](https://github.com/komfypools/KPR_Frontier/actions/runs/49607453136), artifact `16912106471`. The browser run restored One World/collider/support counts to 1,790/192/706 baselines and recorded no page errors. Detailed evidence is in `KEPLER_REACH_M5_RUNTIME_BRIDGE_INTEGRATION_REPORT_2026-12-15.md`.

**Dependencies:** M1, M3 and M4 accepted.

**Tasks**
1. Verify registration parity between One World metadata and actual gameplay collision/support consumers.
2. Separate visual meshes, collision proxies, support surfaces, navigation obstacles and interaction volumes.
3. Define explicit logical owner IDs and stable IDs for each physical role.
4. Make support and gravity resolution use the actor's body/context rather than stale global surface state.
5. Define moving-support behavior for rotating bodies, lifts, bridges, platforms and vehicle decks.
6. Define dynamic registration updates for doors, gates and movable structures.
7. Keep navigation clearance checks actor-profile-aware and distinguish `CLEAR`, `BLOCKED` and `UNVERIFIED`.

**Exit criteria**
- Tests prove that required physical roles reach their real consumers and are removed from all consumers.
- Multi-body and moving-support fixtures pass.
- A semantic tag alone cannot produce a false collision/support acceptance.

### M6 — Survey, evidence and performance acceptance

**Dependencies:** M2–M5 accepted.

**Tasks**
1. Align Surveyor selection and exported records with canonical feature IDs and frame labels.
2. Preserve the collaborative coordinate-based inspection workflow; do not reintroduce the retired guided-viewpoint-capture panel as the primary workflow.
3. Record definition version, runtime release/source blob, body/frame, camera pose, measurements, coverage and evidence references.
4. Distinguish registered inventory, full scene traversal, per-instance inventory, collider/support registration and mesh-level verification.
5. Add reproducible before/after comparisons with coverage-regression safeguards.
6. Measure frame time, draw calls, triangles, memory, active entities and collider/support counts on a representative scene.
7. Separate automated/static, deterministic, headless-browser and live-session acceptance.

**Exit criteria**
- A feature can be identified and measured by stable ID and exported as a reproducible evidence record.
- Reports never imply complete coverage from partial inventory.
- Performance budgets are recorded before and after the vertical slice.

### M7 — Complete vertical-slice feature

**Dependencies:** M2–M6 accepted.

**Scope:** one small, representative, disposable fixture. Do not select a production settlement or permanent landmark.

**Required demonstration**
1. Validate a feature definition.
2. Construct it through the single adapter.
3. Resolve its stable identity and parent chain.
4. Confirm body/frame placement and bounds.
5. Inspect render ownership and all physical roles.
6. Traverse it with a test actor; verify collision, support and navigation behavior.
7. Exercise one interaction or state transition.
8. Rebuild it deterministically.
9. Inject a failure and prove rollback.
10. Retire it and prove complete teardown.
11. Export a Surveyor/SpaceTool evidence record.
12. Record performance and regression results.

**Exit criteria**
- All automated and browser integration tests pass.
- Live-session checks are separately recorded as PASS, FAIL, NOT RUN or BLOCKED.
- No permanent world entity is introduced by the test fixture.
- Architecture owner review accepts the vertical slice before production content work.

### M8 — Haven master plan and content packages

**Dependencies:** M7 accepted.

**Tasks**
1. Review `HAVEN_MASTER_SITE_PLAN_2026-12-12.md` against the accepted architecture and current evidence.
2. Resolve district boundaries, parcels, circulation, terrain/shoreline datums, rail, port/spaceport interfaces and expansion reservations.
3. Separate source-confirmed facts, survey observations, planning inferences and approved design decisions.
4. Define coordinated infrastructure packages and shared clearance/access envelopes.
5. Convert approved structures and parcels into schema-valid definitions.
6. Preserve the existing register as a reference; do not inherit old coordinates or dimensions automatically.

**Exit criteria**
- The site plan and package interfaces are explicitly approved.
- Every planned feature has a stable ID, parent, body/frame, placement, bounds and required physical-role specification.
- Unknowns are marked rather than silently guessed.

### M9 — Clean-slate built-environment reset and rebuild

**Dependencies:** M7 and M8 accepted, plus the clean-slate reset decision record and a verified restore point.

**Tasks**
1. Inventory all legacy built structures and runtime dependencies; identify any explicitly retained exceptions.
2. Create a reset manifest recording each retirement target, legacy identifier, evidence references and retirement status.
3. Verify a recoverable snapshot/restore point and rollback procedure.
4. Retire the approved legacy built environment in a controlled batch; one-for-one replacements are not required.
5. Verify the clean baseline contains no unintended legacy built structures or orphaned registrations.
6. Populate the new world only from approved, schema-valid content packages with new stable IDs.

**Exit criteria**
- No required destination or gameplay interface is lost.
- Each replacement passes the same feature-level acceptance as the vertical slice.
- Migration is traceable and reversible until final acceptance.
- Retired IDs are never reused.

## 4. Active work queue

M1, M2 and M3 are accepted; M3 is merged to `main`. M4 transactional lifecycle work is in progress on PR #7 targeting `main`. The clean-slate reset decision is recorded in `KEPLER_REACH_CLEAN_SLATE_RESET_DECISION_2026-12-13.md`. M7 exact-fixture Surveyor evidence passed on 2026-12-15; representative performance profiling remains the active M7 exit gate.
- [x] Verify the current `main` release and source blob (package/runtime v0.6.192; source blob `4bdcd357e43fd6810c3ec2fb51025d13e4b51e6d`).
- [x] Map the initial One World identity, parentage and transform interfaces (static source pass; body-local/ENU and instance details remain open).
- [x] Map the initial gravity, collision, support, navigation and interaction registration seams (static source pass; actor/body-context gaps remain open).
- [x] Complete subsystem-level construction ownership and cleanup-path mapping (owner map, lexical census and confirmed teardown gaps recorded; detailed failure-injection tests are M4 acceptance work).
- [x] Reconcile inventory-count semantics against a fresh v0.6.192 live report (run #45; raw JSON SHA-256 recorded in the gap matrix).
- [x] Publish the initial runtime gap matrix.
- [x] Review and accept M1 (accepted by architecture owner on 2026-12-13).
- [x] Record clean-slate built-environment retirement direction; preserve evidence and gate actual reset behind M7/M8 and a verified restore plan.
- [x] Implement the initial semantic validator and focused tests; initial full-suite verification PASS on run #893 (211/211).
- [x] Complete M2 semantic validator, fixture catalogs, CLI checks and validation report; full-suite CI PASS on runs #903 and #905 (218/218).

### M1 progress record — 2026-12-13

- Initial source-grounded gap matrix: `KEPLER_REACH_WORLD_RUNTIME_GAP_MATRIX_2026-12-13.md`.
- Roadmap and milestone tracker issue: [#4](https://github.com/komfypools/KPR_Frontier/issues/4).
- Documentation, test and package-metadata commits; no runtime JavaScript or live-world structures changed.
- Current-release revalidation — v0.6.192 source blob `4bdcd357e43fd6810c3ec2fb51025d13e4b51e6d`: the audited One World registry/transform, actor-physics, collider discovery, support registration and entity-removal source ranges match v0.6.191 byte-for-byte. Changed Surveyor/spatial-inspection code was separately exercised in live browser acceptance.
- Static release verification PASS: [run #873](https://github.com/komfypools/KPR_Frontier/actions/runs/49114519583), tested commit `20b2cd376659e3c11148e1ea123f9e12209afa47`; package metadata and core current-release source tests are aligned to v0.6.192.
- SpaceTool report validation PASS: [run #293](https://github.com/komfypools/KPR_Frontier/actions/runs/49112222707), tested commit `cf340689fc5640a9f27af1f150cc2a31cd539ab9`.
- Surveyor live browser acceptance PASS: [run #45](https://github.com/komfypools/KPR_Frontier/actions/runs/49112222697), tested commit `cf340689fc5640a9f27af1f150cc2a31cd539ab9`. Navigation, invalid-input recovery, identify, measurement, field-note persistence, export, reset and spatial-inventory capture passed.
- Current v0.6.192 spatial report: [run #45 artifact](https://github.com/komfypools/KPR_Frontier/actions/runs/49112222697/artifacts/16675756921). Raw JSON SHA-256 `22327974e1e5bc0a120f8a5a15fe71e46a27928fa12c62e7bc5e267dc473648b`; 1,785 inspected registered entries, accounting complete; scene inventory 4,968 Mesh objects. Audit reports 113 broad-phase railway/spaceport AABB overlap candidates and 917 unclassified informational entries; coverage remains registered-inventory-only and mesh-level confirmation is false. Details and cautions are in the gap matrix.
- M1 inventory-count reconciliation is PASS. Identity/parentage, body-local geographic conversion, local/world transform, instanced-entity limitations, physical registration and actor-support context seams are mapped in the gap matrix. Core coordinate, navigation, astronomy, calendar, schedule, time-authority, Surveyor and spatial-inventory tests now target v0.6.192; `tests/current-release-source-coverage.test.cjs` prevents drift. Static verification PASS on run #870. Outstanding architecture gaps include parent graph validation, durable ENU/frame semantics, generic instanced transform mutation, explicit actor/body support context, the two documented teardown omissions and their M4 failure-injection tests, and architecture-owner acceptance. M1 was READY FOR OWNER REVIEW and was accepted by the architecture owner on 2026-12-13. The owner also directed a clean-slate rebuild of the existing built environment; see the reset decision record. No live structures were modified.

### M1 acceptance and clean-slate direction — 2026-12-13

- M1 accepted by architecture owner; M2 implementation may proceed.
- Existing built structures are designated legacy content for eventual clean-slate retirement, not permanent production content.
- Existing surveys, runtime captures, screenshots and reports remain immutable reference evidence.
- The reset is not immediate: M7/M8, a complete reset manifest, verified restore point and rollback procedure remain mandatory.
- M2 implementation: `tools/world-feature/semantic-validator.cjs`, `tests/world-feature-semantic-validator.test.cjs`, fixtures under `tests/fixtures/world-feature/`, and package scripts `world-feature:validate` / `test:world-feature`.
- M2 validation report: `KEPLER_REACH_WORLD_FEATURE_VALIDATION_REPORT_2026-12-13.md`.
- Full repository static verification PASS: [run #903](https://github.com/komfypools/KPR_Frontier/actions/runs/49171583780), 218 tests passed, 0 failed.
- Follow-up documentation verification PASS: [run #905](https://github.com/komfypools/KPR_Frontier/actions/runs/49171663631), 218 tests passed, 0 failed.
- M2 status: ACCEPTED by architecture owner on 2026-12-13. Deterministic ID reservation/generation and persistence are now authorized as M3 work; no live-world content was changed.

### M3 progress record — 2026-12-13

- M3 authorized after explicit M2 acceptance by the architecture owner.
- M1 audit baseline v0.6.192 remains preserved; M3 runtime baseline is v0.6.193, blob e832d5a59df809be3c8657332503e52670bbb421.
- Added deterministic identity reservation adapter: tools/world-feature/identity-adapter.cjs.
- Added body-local geographic, immutable survey-origin/ENU position and affine transform adapter: tools/world-feature/coordinate-adapter.cjs; includes handedness-safe quaternion conjugation, world/body-root conversion, and explicit frame-resolver boundaries.
- Added identity, coordinate and runtime-source tests: tests/world-feature-identity-adapter.test.cjs, tests/world-feature-coordinate-adapter.test.cjs and tests/world-feature-runtime-contract.test.cjs.
- Added M3 progress report: docs/architecture/KEPLER_REACH_M3_IDENTITY_COORDINATE_ADAPTER_REPORT_2026-12-13.md. Runtime release v0.6.193 separates logical parentId from renderParentId while preserving legacy inferred-parent fallback.
- First M3 full-suite run #916 FAIL: 241 passed, 5 failed; later source assertion failures in #930/#298 were also diagnosed and corrected. Clean runs #949/#950/#299 PASS with 266/266 tests. Earlier failures remain recorded, not acceptance evidence.
- Corrected follow-up verification PASS: static release verification [run #926](https://github.com/komfypools/KPR_Frontier/actions/runs/49176931123) and SpaceTool/repository test workflow [run #297](https://github.com/komfypools/KPR_Frontier/actions/runs/49176931089); each independently reports 255 passed, 0 failed, 0 cancelled, 0 skipped. MCP Inspector interoperability, accepted-condition, committed spatial-report and guided-viewpoint coverage checks also passed. Manual report validation was skipped because no manual report was supplied.
- Live Three.js/CyTube integration and generic instanced transform mutation remain open. ENU position and orientation conversions are implemented through explicit basis vectors and handedness-safe rotation conjugation. v0.6.193 is a narrow runtime release change; no live-world structures were changed. The CommonJS adapter modules are not yet bundled as a browser runtime service.

## 5. Release and change-control policy

- Keep the current repository branch and release-folder conventions.
- Do not rewrite or delete historical `v-0-6-XXX/` releases.
- Architecture documents, schemas, validators and tests may be committed independently of a gameplay release.
- Runtime JavaScript changes require the relevant milestone gate and must use the established release filename convention.
- A passing CI run proves only the checks actually executed. It does not prove live gameplay or visual correctness.
- Any change that affects live-world content, physics, transforms or lifecycle must identify its milestone, tests, rollback path and live acceptance plan.

## 6. Current baseline cautions

The repository contains architecture and design artifacts written against different historical runtime baselines. For example, the architecture contract cites v0.6.177, the built-environment register cites v0.6.179 and the current package/release is v0.6.192. M1 must reconcile these before any runtime adapter is designed.

The existing feature schema and architecture contract tests are valuable starting points, but their presence alone does not establish that a semantic catalog validator or runtime registration adapter exists.

The six-view spatial campaign establishes a completed capture-coverage campaign, not complete physical-world correctness. Inventory totals, AABB candidates, and feature metadata must retain their stated scope and limitations.

## 7. Definition of project completion

The Unified World Architecture effort is complete only when:
- M0–M8 are accepted;
- M9 clean-slate built-environment reset and rebuild has been executed for the approved scope;
- the world uses One World as its sole runtime authority;
- all persistent features conform to the canonical identity/frame/lifecycle contract;
- physical roles are registered and removed through one verifiable boundary;
- representative live content passes automated, browser and live-session acceptance;
- the final survey and performance evidence are archived.

Until then, report progress by milestone and evidence, not by percentage guesses.


### M2 acceptance and M3 authorization — 2026-12-13

- Architecture owner explicitly accepted the canonical World Feature v1 contract and semantic validator.
- Verification: [run #907](https://github.com/komfypools/KPR_Frontier/actions/runs/49175738795) PASS; 218 tests passed, 0 failed, 0 cancelled, 0 skipped. Release integrity and syntax checks passed.
- M3 identity graph and coordinate/transform adapter work is authorized and in progress.
- M3 source baseline remains runtime v0.6.192, blob `4bdcd357e43fd6810c3ec2fb51025d13e4b51e6d`.
- M3 work must use the existing One World registry as sole runtime authority; no parallel registry or transform graph, no production world edits.


### M3 hardening update — 2026-12-13

- Identity registration now validates the deterministic feature ID and confirms the logical parent is already registered in One World before persisting a new reservation. Failed preconditions no longer leave orphan `reserved` identity records.
- Added regression tests for mismatched IDs and unregistered parents; the existing test suite now passes 270/270 in static release verification [run #962](https://github.com/komfypools/KPR_Frontier/actions/runs/49178478824).
- Corrected the M3 report's ENU handedness wording: the left-handed basis itself is not a quaternion, while proper feature rotations are converted by basis conjugation and tested for round-trip/determinant invariants.
- Browser-runtime integration and live-session verification remain NOT RUN; M3 is not accepted.


### M3 technical acceptance update — 2026-12-15

- M3 technical acceptance passed on PR #5, head `4c038602717f61c3948fc3200d7e3e47b5614404`; PR #5 was subsequently marked ready and merged into `main`.
- Browser runtime acceptance PASS: [run #49503661697](https://github.com/komfypools/KPR_Frontier/actions/runs/49503661697).
- Static release verification PASS: [run #49503661845](https://github.com/komfypools/KPR_Frontier/actions/runs/49503661845).
- Merge commit: `8308133acfe2c3c986fefe3edd97846ae7c15c7d`. The M3 work has not been deployed to the live CyTube room.

### M4 initial implementation update — 2026-12-15

- M4 work is isolated on `m4-transactional-world-feature-lifecycle`; after M3 merged, PR #7 was retargeted to `main`.
- Added `tools/world-feature/lifecycle-adapter.cjs` with ordered construction, reverse-order compensation, One World removal verification, reservation reset, child-first cascade and idempotent retirement.
- Added `rollbackRegistration(id)` to the identity adapter; it only resets a reservation after One World confirms the entity is absent. `markRetired` now also refuses to tombstone a still-registered entity.
- Added lifecycle failure-injection tests and package scripts. CI has not yet verified this increment.
- Adapter-level staged replacement now exists with an atomic `swapResources` callback contract and failure compensation; production Three.js/physics swap integration, reload resource reconciliation and browser integration remain incomplete.
- Reparent retirement is deliberately rejected because the current reservation contract treats logical parentage as immutable. Do not silently bypass that invariant.
- Full details: `KEPLER_REACH_M4_TRANSACTIONAL_WORLD_FEATURE_LIFECYCLE_REPORT_2026-12-15.md`.


- Initial M4 CI rerun PASS: [static verification #49505697534](https://github.com/komfypools/KPR_Frontier/actions/runs/49505697534), 285 passed / 0 failed.
- Repository and SpaceTool validation PASS: [run #49505697319](https://github.com/komfypools/KPR_Frontier/actions/runs/49505697319); repository tests, MCP Inspector smoke test, accepted-condition register, committed spatial reports and guided-viewpoint coverage passed. Manual report validation was skipped because no manual report was supplied.
- M4 remains IN PROGRESS: adapter-level rebuild/replace is implemented, but production swap integration, reload resource reconciliation, reparent contract, actual runtime resource adapters and browser integration remain open.

### M4 recoverable-compensation hardening — 2026-12-15

- Audited the construction rollback path and found that a failed resource disposal could be followed by entity removal and reservation reset, losing the handle needed for cleanup.
- Added a `cleanup-required` record and `retryCleanup(id)`; One World entity and identity reservation remain intact until all owned resources are disposed and entity absence is verified.
- Added regression test for simultaneous construction and disposal failure, followed by successful cleanup retry.
- Static release verification PASS: [run #49506920578](https://github.com/komfypools/KPR_Frontier/actions/runs/49506920578).
- SpaceTool/repository validation [run #49506920538](https://github.com/komfypools/KPR_Frontier/actions/runs/49506920538): repository suite, MCP Inspector, accepted-condition, spatial-report and guided-viewpoint steps passed; manual report validation skipped because none was supplied; evidence upload completed successfully. Static suite passed 286/286.
- M4 remains IN PROGRESS. Rebuild/replace, reload reconciliation, real resource adapters, browser integration, storage/removal failure injection and concurrency remain open.

### M4 staged replacement and concurrency update — 2026-12-15

- Added `replace(id, input)` to the lifecycle adapter. It stages the full new resource set while preserving the existing feature, calls a required atomic `swapResources` handoff only after staging succeeds, and disposes the old resource set after the swap.
- Staging/swap failure preserves the previous active feature. Failed staged cleanup and post-swap old-resource teardown retain handles for `retryCleanup(id)`; completed disposals are not repeated.
- Per-feature operation guards prevent duplicate construction/replacement/cleanup. Parent cascade retirement locks its descendant tree to prevent races with child replacement.
- Regression suite covers replacement success, stage failure, swap failure, retry cleanup, failed One World removal, duplicate concurrent construction and parent/child concurrency.
- Latest static release verification PASS: [run #49509433713](https://github.com/komfypools/KPR_Frontier/actions/runs/49509433713), 294 passed / 0 failed.
- The first new concurrency test run exposed a test-fixture helper mismatch; fixed and rerun successfully. No runtime release, production feature or live CyTube setting was changed.
- M4 remains IN PROGRESS. Remaining: production One World/Three.js/collision/support/navigation/interaction adapters, browser integration, durable resource manifest/journal and reload reconstruction, storage-write failure injection, broader partial-allocation/concurrency tests, and live-session verification.


### M4 browser acceptance update — 2026-12-15

- Initial browser harness failure was traced to an incomplete API readiness predicate: the room exposed version `0.6.193` but not the full canonical API. The harness now validates `world.acceptanceCheck`, `world.identity.create`, `geography.tangentFrame`, and One World registry methods before accepting the loaded runtime; otherwise it injects the checked-out canonical release.
- Successful disposable browser integration: [run #49511683997](https://github.com/komfypools/KPR_Frontier/actions/runs/49511683997). Parent/child registration, staged replacement, staging/swap rollback, One World removal retry, failed compensation retry, child-first retirement, and complete cleanup passed. Registry size remained 1,790 before and after; no page errors.
- Static verification: [run #49511684059](https://github.com/komfypools/KPR_Frontier/actions/runs/49511684059), 294/294. Repository/SpaceTool validation: [run #49511683901](https://github.com/komfypools/KPR_Frontier/actions/runs/49511683901), all required steps passed; manual report validation skipped because no manual report was supplied.
- Browser resources were test doubles and identity registration used a test bridge. This is actual One World registry integration, not production Three.js/physics resource integration.
- Remaining M4: durable resource journal/manifest and reload reconciliation, production resource adapters and real atomic swap, storage-write fault injection, partial-allocation tests, and final full regression/browser acceptance. M4 is not yet accepted.


### M4 durable journal and reload-reconciliation update — 2026-12-15

- Added `tools/world-feature/lifecycle-journal.cjs` with versioned/validated manifests, monotonic sequence numbers, atomic storage-write behavior and lifecycle-state records.
- Lifecycle adapter journals construction, registration, active state, replacement, cleanup and retirement. Added `restore(input)` and `reconcile({resolveObject})` to reconstruct resources for active One World identities from durable manifests.
- Added storage failure compensation, journal persistence, adapter recreation and reconciliation tests. Static regression [run #49512779422](https://github.com/komfypools/KPR_Frontier/actions/runs/49512779422): 302/302.
- Browser integration [run #49512853213](https://github.com/komfypools/KPR_Frontier/actions/runs/49512853213): PASS; durable journal reload reconciliation, lifecycle replacement/failure paths and child-first retirement passed. No page errors; One World entity count restored 1,790 → 1,790.
- The browser uses disposable resource test doubles and a test identity bridge. It does not yet prove production Three.js/physics resource restoration after an actual page reload.
- Remaining M4: production render/collider/support/navigation/interaction adapters, real atomic physical/render replacement, production reload restoration and deeper partial-allocation/recovery tests.


### M4 runtime resource adapter update — 2026-12-15

- Added dependency-injected runtime resource adapter factory `tools/world-feature/runtime-resource-adapters.cjs` for render, collision, support, navigation and interaction resources, with ownership-aware cleanup and support-publication compensation.
- Static regression [run #49513629293](https://github.com/komfypools/KPR_Frontier/actions/runs/49513629293): 308/308. Browser lifecycle/journal regression [run #49513629337](https://github.com/komfypools/KPR_Frontier/actions/runs/49513629337): PASS; reload reconciliation and One World cleanup preserved 1,790 → 1,790 entities.
- Current v0.6.193 runtime keeps `THREE` and `scene` private and lacks public collider/navigation/interaction registration ports. The new adapters are dependency-injected contracts, not yet wired to live runtime services.
- Remaining: expose a safe runtime resource bridge in a future versioned runtime integration, implement actual atomic render/physics swaps, and verify production-resource reload restoration. No release file was changed or deployed.


### M4 runtime adapter cleanup hardening — 2026-12-15

- Hardened runtime adapter teardown for retryable collider/support/navigation/interaction removal and caller-owned render geometry. Support registration failure now attempts cleanup of partial support-registry and One World publication.
- Added regression tests for retryable collider teardown and partial support publication. An intermediate test run failed because its fixture omitted the new required `physics.unregisterSupportSurface` port; the fixture was corrected.
- Latest static verification [run #49514134895](https://github.com/komfypools/KPR_Frontier/actions/runs/49514134895): 309/309. Latest browser lifecycle/journal acceptance [run #49514134793](https://github.com/komfypools/KPR_Frontier/actions/runs/49514134793): PASS; 1,790 → 1,790 One World entities, no page errors. SpaceTool/repository validation [run #49514134890](https://github.com/komfypools/KPR_Frontier/actions/runs/49514134890): PASS.
- Production runtime bridge remains open: v0.6.193 keeps Three.js and scene references private and lacks public collider/navigation/interaction registration methods. Real resource swap and production reload restoration remain unverified.


### M4 core foundation milestone closure — 2026-12-15

- M4 core acceptance passed: [static/repository suite #49516414857](https://github.com/komfypools/KPR_Frontier/actions/runs/49516414857), 320/320; [release verification #49516414936](https://github.com/komfypools/KPR_Frontier/actions/runs/49516414936), PASS; [M4 browser acceptance #49516414819](https://github.com/komfypools/KPR_Frontier/actions/runs/49516414819), PASS.
- Browser proof includes actual One World registry operations, atomic staged resource activation/deactivation, compensation retries, journal-backed adapter recreation, child-first retirement, no page errors and entity baseline restoration 1,790 → 1,790.
- M4 delivers generic transactional lifecycle, durable journal/reconcile, resource adapter contracts, runtime bridge ports, and regression coverage. It does not alter runtime release or live world.
- M5 now owns runtime-specific wiring of the bridge to the private v0.6.193 Three.js scene and physics registries, plus true production-resource reload and rendered/physical replacement verification. This split preserves M4 as a reusable lifecycle foundation without claiming the production runtime bridge is already deployed.
- PR #7 remains draft and unmerged; no merge or release publication was performed.


### M6 acceptance and M7 vertical-slice start — 2026-12-15

- M6 functional/browser scope accepted and recorded in `KEPLER_REACH_M6_HAVEN_SURVEYOR_REPORT_2026-12-15.md`. Acceptance is limited: spatial inventory has 637 findings across 1,479 inspected objects and incomplete coverage; frame-pacing numbers are a low-rate headless requestAnimationFrame proxy, not representative device profiling.
- M7 started with a disposable Haven platform feature definition. New test file: `tests/m7-vertical-slice.test.cjs`.
- The new deterministic integration tests validate the feature definition, register its stable deterministic identity beneath the Haven body root, create render/collision/support/navigation/interaction lifecycle resources, replace the resource set at revision 2 while retaining the stable identity, and retire/tombstone the feature.
- Failure injection covers each of the five construction resource stages and asserts compensation leaves only the pre-existing body root registered.
- First candidate verification on commit `0afacf6dcf2b0e253b97b50e404008987364a41a`: release/static suite PASS, **327 passed / 0 failed**. This is deterministic test evidence only; M7 is not yet accepted.
- Production-browser lifecycle acceptance subsequently passed on candidate commit `141a4a4f067cca3e197902a14cd9ff225e6bdea0`: five runtime resource roles, actor collision blocking, executable interaction/action dispatch and cleanup, atomic five-resource replacement, production reload reconstruction, rollback/retry/retirement, baseline restoration (One World 1,790; colliders 192; supports 706), no remaining owned entities and zero page errors. See `KEPLER_REACH_M7_DISPOSABLE_VERTICAL_SLICE_REPORT_2026-12-15.md` and [browser run #49665134009](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134009).


### M7 production-browser evidence update — 2026-12-15

- Candidate commit `141a4a4f067cca3e197902a14cd9ff225e6bdea0` passed release verification, SpaceTool report validation, Surveyor live-browser acceptance and M4 production-browser lifecycle acceptance: runs [#49665134001](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134001), [#49665134100](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134100), [#49665134107](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134107), and [#49665134009](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134009).
- Repository suite: 329/329. Production-browser lifecycle proved actor collision blocking, executable interactions/actions, five-resource atomic replacement, actual reload reconstruction, rollback/retry/retirement, baseline restoration (1,790 One World entities / 192 colliders / 706 support surfaces) and zero page errors.
- The Surveyor functional browser and six-viewpoint coverage checks passed, but no evidence yet ties a Surveyor export to the exact M7 disposable feature. Representative unthrottled device performance profiling also remains NOT RUN; prior headless frame-pacing data is not a substitute.
- M7 therefore remains IN PROGRESS. Detailed gate-by-gate evidence and limits: `KEPLER_REACH_M7_DISPOSABLE_VERTICAL_SLICE_REPORT_2026-12-15.md`.
- PR #7 remains draft/unmerged and v0.6.194 unpublished. No live Admin Settings change or permanent Haven content change is claimed.


### M7 exact-fixture Surveyor integration — 2026-12-15

- Fixed the Surveyor browser harness's escaped-newline bundle construction and corrected a contradictory multiline-status assertion; the first defect prevented the runtime bridge from loading, and the second made its assertion unconditionally fail. Both fixes were committed on the PR branch and verified by clean reruns.
- Updated PR head `73b114037990a75fced42e2f8d99ff7889e576a4`; merge-workflow checkout `de142d55ac55d714f7635d4959669d90ef2e8dff`.
- Exact disposable M7 fixture `haven.platform.005c29bcf7a8e8470ffa2a8a27b34b54` (`M7 Surveyor Probe`) was created through the production runtime bridge, selected by Surveyor with `nearby-registered-entity` / `high` confidence, exported with the exact stable ID, then retired. One World/collider/support counts returned to 1,790/192/706 and browser page errors were zero. Evidence: [Surveyor browser acceptance #49677262895](https://github.com/komfypools/KPR_Frontier/actions/runs/49677262895), artifact [16943104175](https://github.com/komfypools/KPR_Frontier/actions/runs/49677262895/artifacts/16943104175).
- Clean reruns passed: [SpaceTool report validation #49677262903](https://github.com/komfypools/KPR_Frontier/actions/runs/49677262903), [M4 production-browser lifecycle #49677263061](https://github.com/komfypools/KPR_Frontier/actions/runs/49677263061), and [release integrity #49677263067](https://github.com/komfypools/KPR_Frontier/actions/runs/49677263067). Surveyor browser also passed with no page errors.
- M7 is not yet accepted: representative performance/regression profiling with explicit environment metadata, warm-up, repeatable baseline and multiple samples remains open. Live user-session verification remains separate and NOT RUN. No merge, release publication, live setting change or permanent Haven content modification occurred.


### CyTube authenticated read-only access verification — 2026-12-15

- User-dispatched workflow [#49678116704](https://github.com/komfypools/KPR_Frontier/actions/runs/49678116704) completed successfully; artifact [16945052951](https://github.com/komfypools/KPR_Frontier/actions/runs/49678116704/artifacts/16945052951).
- Sanitized probe result: authentication `true`; target room loaded; Account/Login navigation, Channel Settings, Admin Settings and External Javascript panel all opened; `cs-externaljs` input was present and had a value; zero page errors.
- This was a read-only inspection. The probe did not type, save or change the External Javascript URL, publish v0.6.194, or alter any room setting. Actual live deployment remains separately approval-gated.
