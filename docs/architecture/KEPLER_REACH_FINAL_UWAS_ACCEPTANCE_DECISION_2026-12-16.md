# KEPLER REACH — Final Unified World Architecture Acceptance Decision

**Decision date:** 2026-12-16  
**Authority:** Explicit architecture-owner acceptance in the project conversation  
**Repository:** `komfypools/KPR_Frontier`  
**Branch:** `main`  
**Development baseline:** v0.6.197  
**Status:** APPROVED — execute the finite acceptance and closure sequence below.

## 1. Decision

Complete the Unified World Architecture foundation before beginning permanent Haven construction. Do not restart the architecture effort, expand it into another open-ended audit, or repair legacy buildings to make them pass.

The existing One World runtime remains the sole authority for identity, parentage, transforms, body context, spatial queries and physical simulation. All new persistent content must enter through the approved WorldFeature boundary and must have verifiable render, physical, navigation and interaction ownership.

The next release is to be created **after** the required architecture milestone is accepted. v0.6.197 remains the development and live-room baseline until an actual source change passes its relevant acceptance gates. Do not create placeholder version bumps.

## 2. Scope and exclusions

In scope:
- Finish transactional feature construction, rebuild and retirement against the shipped browser runtime.
- Prove that physical-role registration and removal reach the actual gameplay collision, support, navigation and interaction consumers.
- Prove body/actor context and moving-support behavior where those are required by the feature contract.
- Establish repeatable feature-level evidence and performance measurements.
- Build one disposable, representative new Haven feature through the complete architecture.
- Reconcile milestone documentation and test workflows with the code and evidence.

Explicitly out of scope:
- Broad re-audits of legacy buildings or the old built environment.
- Repairing or polishing legacy structures as a prerequisite.
- Treating AABB overlap findings as confirmed mesh penetration.
- Creating parallel registries, transform graphs, physics worlds, support solvers, navigation systems or lifecycle managers.
- Demolishing production-world content during architecture acceptance.
- Bumping the release number without a tested runtime change.

Legacy surveys, screenshots, spatial reports, coordinates and defect patterns remain historical reference evidence. They do not prescribe the geometry, dimensions or placement of replacement content.

## 3. Acceptance gates

A gate is accepted only when its evidence is recorded and the relevant automated and browser checks pass. Report evidence classes separately: source/static, deterministic unit, headless browser integration, and authenticated live-room observation.

### Gate A — Transactional runtime integration
- A browser-runtime WorldFeature construction boundary uses the existing One World registry and identity adapter.
- Validation and stable identity reservation precede resource allocation.
- Render, logical entity, physical roles, navigation, interactions, listeners, timers, asynchronous work and owned GPU/resources have explicit ownership.
- Any required-stage failure rolls back all prior work; incomplete cleanup is durable, visible and retryable.
- Rebuild preserves immutable identity and parentage, updates definitions and registrations atomically, and compensates on failure.
- Retirement is idempotent, dependency-ordered and leaves no orphaned registrations or resources.
- Browser tests exercise the shipped runtime APIs; Node-only adapter tests are not sufficient by themselves.

### Gate B — Physical and actor-context parity
- Every declared collision, support, navigation and interaction role is registered in its actual gameplay consumer.
- One World metadata, feature ownership and consumer registrations agree.
- Removal and rebuild update every consumer; failure injection proves rollback.
- Actor/body context is explicit for support and gravity decisions where applicable.
- Moving-support behavior is tested for the supported moving feature types.
- Broad-phase AABB candidates remain classified as candidates unless mesh/3D clearance evidence confirms penetration.

### Gate C — Evidence and performance
- Feature-level evidence records stable feature IDs, definition version, runtime release/source, body/frame, coverage and results.
- Surveyor output distinguishes measured facts, inferred data and unverified coverage.
- Performance is measured against declared budgets; no invented pass thresholds.
- Reports and automated checks are reproducible and archived.

### Gate D — Disposable Haven vertical slice
Build one new, temporary representative feature entirely through the approved architecture. It must have:
- Stable identity, correct body/frame and logical parentage.
- A real rendered exterior and usable interior/roof or equivalent representative geometry.
- Explicit collision and walkable/support roles.
- Navigation and at least one working interaction.
- Successful actor traversal and inspection in browser.
- Deterministic rebuild, injected-failure rollback and complete retirement.
- No permanent production-world content left behind after cleanup.

### Gate E — Documentation and release alignment
- Roadmap milestone states, package metadata, runtime source, tests, workflows and evidence agree.
- Stale references to v0.6.195/v0.6.196 are historical labels only, not active baseline instructions.
- Full repository regression, architecture tests, browser acceptance and live-room version verification pass.
- Only after Gates A–E are accepted may the next release be assembled, versioned, tested and considered for room deployment.

## 4. Execution order

1. Re-inspect the current `main` head and latest workflow evidence before each implementation batch.
2. Run the current full regression and focused architecture suites; preserve the first clean baseline.
3. Close Gate A integration gaps in the shipped browser runtime.
4. Run tests, analyze failures, fix root causes, and rerun the affected tests plus the full regression.
5. Close Gate B physical/actor-context parity with consumer-level tests.
6. Close Gate C evidence/performance reporting.
7. Complete Gate D disposable vertical slice and browser acceptance.
8. Reconcile roadmap/status documentation and verify all workflows against the final source.
9. Create the next release version only after all required gates pass; run release integrity and live-room acceptance against the exact version. Do not silently replace the room's saved External Javascript URL.

## 5. Current verified baseline and cautions

- Current development/live-room baseline: **v0.6.197**.
- Latest repository commit observed at decision creation: `604fec94894e50a31b8d2f3c86d649b57cc70888`.
- Full release verification run `49958204308`: PASS.
- SpaceTool report validation run `49958204321`: PASS.
- Surveyor live browser acceptance run `49958204311`: PASS; runner is configured to verify the exact deployed version without replacing the live script.
- A subsequent static release verification run `49958387812`: PASS.
- The current roadmap is stale: it still labels M4 in progress and M5 planned while later evidence exists. Reconcile it only after inspecting the actual current tests and runtime; do not blindly mark milestones complete.
- The separate `tools/world-feature/transactional-lifecycle.cjs` Node adapter and its deterministic tests are useful foundation, but they do not alone prove that the same lifecycle boundary is exposed and complete in the shipped browser runtime.
- The M3/M4 browser acceptance harness that explicitly injects a checked-out release is test-fixture evidence, not proof that the room's saved External Javascript URL was changed.

## 6. Stop conditions and reporting

- Never claim a gate passed without the corresponding evidence.
- If a required capability cannot be exercised in the actual runtime, report it as FAIL, NOT RUN or BLOCKED and identify the exact missing seam.
- Do not continue adding test-only abstractions to conceal missing runtime integration.
- Keep changes on `main`, preserve historical release files, and use the established `v-0-6-XXX/KEPLER-REACH_v0.6.xxx.js` naming convention.
- At each checkpoint report: current version, changed files/commit, exact tests and run links, failures found, fixes made, remaining blockers and whether a release was created/deployed.

## 7. First acceptance-analysis findings — 2026-12-16

The baseline was rechecked after recording this decision:

- Full release verification on the decision-record commit: [run 49963075282](https://github.com/komfypools/KPR_Frontier/actions/runs/49963075282) — PASS, 307/307 tests.
- The live Surveyor run [49958204311](https://github.com/komfypools/KPR_Frontier/actions/runs/49958204311) — PASS. It verifies the deployed Surveyor version and does not inject or replace the saved room script.
- The shipped v0.6.197 runtime exposes `world.features.createLifecycleAdapter`; the browser adapter delegates identity and entity registration/removal to One World. Its stage sequence includes render, physical, support, navigation, interactions, listeners, timers, GPU and resources.
- The browser lifecycle acceptance fixture does exercise actual One World role APIs and checks that role registrations disappear after retirement. This is stronger than a Node-only test.
- **M5 is not yet accepted:** the primary browser lifecycle fixture currently defines empty `physical.collision`, `support`, `navigation` and `interactions` arrays, while its injected stage functions register all four roles anyway. The test therefore proves that the role APIs can be called and that the resulting feature can be retired, but it does not prove that declared role components are mapped to the correct runtime consumers. The fixture must be corrected to declare stable role components and assert definition-to-consumer parity.
- The browser lifecycle factory also permits physical stages to be omitted and treats its journal as optional. Those behaviors must be reconciled with required role declarations and the accepted transaction/recovery contract; optional stages may be valid only when the corresponding feature role is not required.
- The separate Node lifecycle adapter is useful deterministic evidence, but it is not a substitute for the shipped browser runtime.
- The M3/M4 browser acceptance harness explicitly injects the checked-out release into the authenticated room page. It is a candidate-integration fixture, not evidence that the room's saved External Javascript URL was changed. The Surveyor acceptance is the separate no-replacement live-runtime check.

**Current gate disposition:** M3 remains accepted. M4 has substantial deterministic and browser-fixture coverage, but its durable-journal/required-stage contract needs final reconciliation. M5 remains open pending declared-role parity and consumer-level evidence. M6–M8 remain open. No next release has been created.
