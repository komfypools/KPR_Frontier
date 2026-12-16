# KEPLER REACH Unified World Architecture — Milestone Roadmap

**Date:** 2026-12-13  
**Repository:** `komfypools/KPR_Frontier`  
**Branch:** `main`  
**Architecture authority:** [Unified World Architecture Implementation Contract](KEPLER_REACH_UNIFIED_WORLD_ARCHITECTURE_2026-12-12.md)  
**Status:** M0–M3 accepted; M3 browser-runtime integration passed against the authenticated live CyTube room on candidate v0.6.196. Candidate header/runtime version consistency is now regression-tested. M4 transactional lifecycle foundation and failure-injection tests are in progress. Package baseline v0.6.195 remains locked; v0.6.196 is the verified M3 candidate; v0.6.197 is the current M4 runtime-hardening candidate and has not been promoted to the room's saved External Javascript URL.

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
| M3 | Identity graph and coordinate/transform adapter | COMPLETE — LIVE BROWSER ACCEPTED (2026-12-16) | Browser-persistent identity graph, semantic validation, One World registration, logical parentage, body-local/ENU transforms and rollback/retirement evidence |
| M4 | Transactional construction and lifecycle | IN PROGRESS | Feature-owned atomic construction/rebuild/retire across render, physical, navigation, interaction and resource lifecycles |
| M5 | Physical registration and actor-context correctness | PLANNED | Verified parity across One World, collision, support, navigation and interaction consumers |
| M6 | Survey, evidence and performance acceptance | PLANNED | Repeatable feature-level reports, coverage declarations and measured budgets |
| M7 | Complete vertical-slice feature | PLANNED | One disposable representative feature built, inspected, traversed, interacted with, rebuilt and removed |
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

**Current implementation and evidence (2026-12-16):**
- Approved package baseline remains v0.6.195; v0.6.196 remains the accepted M3 candidate; v0.6.197 is the M4 development candidate. No production room URL has been changed.
- The browser runtime now exposes one transactional WorldFeature lifecycle adapter backed by the existing identity adapter and One World registry. It owns render, collider, support, navigation, interaction, listener, timer, GPU and resource stages.
- Construction rollback restores identity reservations; rebuild updates persistent identity definitions and One World metadata; retirement is idempotent and reverse-ordered.
- Full release verification against candidate v0.6.197: PASS 304/304 (run 49930137367).
- Runtime teardown owns delayed UI/spawn timers, cancels pending agent waits, stops the public time client, removes mobile/global listeners and cancels the animation frame; the browser-facing runtime snapshot exposes pending owned timers/waits for acceptance.
- The browser lifecycle factory now enforces one shared lifecycle manager per persistent identity adapter; independent stage sets for the same identity are rejected.
- Latest M4 deterministic lifecycle/identity/time-client CI, including the single-manager regression test, is running (run 49930110815; follow-up run 49930137432 queued).
- Live CyTube browser acceptance of the integrated M4 lifecycle, including real role registration, injected rollback, reparenting, repeated teardown, timer cleanup and pending async-wait cancellation, is running (run 49930137479); M4 remains IN PROGRESS until this acceptance and any required follow-up fixes pass.

### M5 — Physical registration and actor-context correctness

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

M1, M2 and M3 are accepted. M4 transactional construction/lifecycle is the next authorized engineering milestone. The clean-slate reset decision is recorded in `KEPLER_REACH_CLEAN_SLATE_RESET_DECISION_2026-12-13.md`.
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


### M3 live browser acceptance and completion — 2026-12-16

- Candidate runtime: `v-0-6-XXX/KEPLER-REACH_v0.6.196.js`, source blob `ffab4e994780628b1cfcfd230b888576435b5c1a`.
- Approved package baseline remains `0.6.195`; the package version guard was not changed. Candidate v0.6.196 is a separately versioned test candidate, not a silent promotion.
- Full static release verification: [run #49772747735](https://github.com/komfypools/KPR_Frontier/actions/runs/49772747735) — PASS, 277 tests passed, 0 failed.
- M3 candidate contract and browser syntax validation: [run #49772747736](https://github.com/komfypools/KPR_Frontier/actions/runs/49772747736) — PASS.
- Authenticated live CyTube browser acceptance: [run #49772497669](https://github.com/komfypools/KPR_Frontier/actions/runs/49772497669) — PASS against `https://cytu.be/r/Kepler-Frontier`. GitHub Actions logged into the room, detected the special-feature permission prompt, checked Remember and clicked Allow, then injected the checked-out v0.6.196 candidate into the test page. It did not save a new External Javascript URL in channel settings.
- Browser report: 21/21 acceptance checks passed; semantic-validator parity 58/58; runtime readiness, geographic axes/tangent/boundaries, durable Haven/Luna survey origins, local-ENU registration, authoritative One World transform reconstruction, logical/render parent separation, reload recovery, tombstone retirement, semantic registration guards, storage-failure rollback, duplicate-ID rejection and cleanup all passed.
- Browser evidence: zero page errors; temporary fixtures removed; no remaining fixture IDs; One World entity count returned to its initial 1,817.
- M3 exit criteria are met. No production structures were created, moved or demolished. The live test used candidate injection; the room's saved External Javascript URL was not changed.
- **Next:** begin M4. Extend the tested identity-registration rollback into a feature-owned transaction spanning render objects, collision/support/navigation/interaction registrations, listeners, timers, async work and GPU resources. Keep M5 physical-consumer parity as a separate acceptance gate.
