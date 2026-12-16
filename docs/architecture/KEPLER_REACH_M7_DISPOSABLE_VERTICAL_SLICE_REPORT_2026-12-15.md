# KEPLER REACH M7 — Disposable Haven Vertical-Slice Verification Report

**Date:** 2026-12-15  
**Candidate:** `v-0-6-XXX/KEPLER-REACH_v0.6.194.js` (unpublished)  
**Branch:** `m4-transactional-world-feature-lifecycle`  
**Pull request:** [#7](https://github.com/komfypools/KPR_Frontier/pull/7) — draft, open, unmerged  
**Acceptance status:** IN PROGRESS — disposable vertical-slice functional and exact-fixture Surveyor/browser gates PASS; representative performance profiling remains open. Live user-session verification is separately NOT RUN.

## Executive result

The disposable vertical-slice foundation, production-runtime lifecycle checks, and exact-fixture Surveyor export now pass on the updated PR head `73b114037990a75fced42e2f8d99ff7889e576a4` (browser workflow checked out merge commit `de142d55ac55d714f7635d4959669d90ef2e8dff`). The exact M7 fixture was created, selected by stable ID, exported with high-confidence identity, then retired with all runtime counts restored. M7 remains IN PROGRESS because representative performance profiling is outstanding. Read-only authenticated Admin Settings access is now verified; no live setting was changed or saved.

## Verified evidence

| Gate | Result | Evidence |
|---|---|---|
| Repository/static suite | PASS — 329/329 tests | Release verification [run #49665134001](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134001); SpaceTool report validation [run #49665134100](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134100) |
| M7 deterministic disposable feature | PASS | `tests/m7-vertical-slice.test.cjs` in candidate commit; included in 329-test suite |
| Production runtime lifecycle browser | PASS | [M4 browser lifecycle run #49665134009](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134009); artifact [16937999841](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134009/artifacts/16937999841) |
| Surveyor functional browser | PASS — separate workflow | [Run #49665134107](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134107) |
| Release integrity | PASS | [Run #49665134001](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134001) |
| Spatial viewpoint coverage safeguards | PASS | [SpaceTool report validation #49665134100](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134100) |
| Surveyor export of this exact M7 fixture | PASS | [Surveyor browser run #49677262895](https://github.com/komfypools/KPR_Frontier/actions/runs/49677262895), artifact [16943104175](https://github.com/komfypools/KPR_Frontier/actions/runs/49677262895/artifacts/16943104175); exact feature ID `haven.platform.005c29bcf7a8e8470ffa2a8a27b34b54`, identity resolution `nearby-registered-entity`, confidence `high` |
| Representative performance/regression profile | NOT RUN | Existing low-rate headless requestAnimationFrame proxy is not representative hardware profiling |
| Live user-session authentication and Admin Settings access | PASS — READ ONLY | [CyTube login probe #49678116704](https://github.com/komfypools/KPR_Frontier/actions/runs/49678116704), artifact [16945052951](https://github.com/komfypools/KPR_Frontier/actions/runs/49678116704/artifacts/16945052951); authenticated=true, room loaded, Admin Settings and External Javascript controls opened, no page errors. No settings were changed. |
| Live user-session gameplay acceptance | NOT RUN | CI browser acceptance injects the candidate into the public room; it is not a test of the user's actual deployed runtime/session. |

## Production-browser lifecycle details

The M4 production browser acceptance exercised the checked-out candidate runtime, including:

- Five production resources: render, collision, support, navigation, and interaction.
- Actor movement solver blocked traversal at the registered collider; the recorded result was `blocked: true` with the resolved position remaining before the wall.
- Executable marker interaction and feature action dispatch both succeeded.
- Atomic replacement reported `state: swapped`, `activated: 5`, `deactivated: 5`.
- Both previous and replacement feature action names were removed after disposal; cleanup assertions passed.
- Production resource reconstruction after an actual page reload passed for all five resource roles.
- Lifecycle registration, replacement, stage rollback, swap rollback, removal retry, compensation retry, reload recovery and retirement all passed.
- One World registry returned to 1,790 entities; collider count returned to 192; support count returned to 706.
- No owned test entities remained; browser page errors: **0**.

The browser run reported the overall acceptance result as `pass: true`.

## Deterministic M7 test scope

The dedicated Node integration tests validate a disposable Haven platform definition, deterministic identity beneath a Haven body-root fixture, logical parent linkage, five lifecycle resource stages, revision-2 replacement with stable identity, and retirement/tombstoning. Failure injection at render, collision, support, navigation and interaction construction stages verifies rollback to the pre-existing body-root fixture.

These deterministic tests use an in-memory One World registry and resource handles. They are not by themselves proof of production runtime physics or live gameplay; that separate production-browser evidence is listed above.

## Surveyor and spatial evidence limits

The Surveyor browser workflow now passes the exact M7 cross-feature integration: it created disposable feature `haven.platform.005c29bcf7a8e8470ffa2a8a27b34b54` (`M7 Surveyor Probe`), selected that registered platform with `nearby-registered-entity` / `high` confidence, exported a JSON record tied to that exact feature ID, and then retired both feature and parent. The post-retirement baselines were restored to One World 1,790, colliders 192, support surfaces 706. Export/reset preservation checks passed and `pageErrors` was empty. Evidence: [run #49677262895](https://github.com/komfypools/KPR_Frontier/actions/runs/49677262895), artifact [16943104175](https://github.com/komfypools/KPR_Frontier/actions/runs/49677262895/artifacts/16943104175).

The independent SpaceTool report-validation workflow also passed on the same PR head: [run #49677262903](https://github.com/komfypools/KPR_Frontier/actions/runs/49677262903). Its six required viewpoints are represented by six distinct measured poses with no duplicates, unassigned captures or coverage warnings.

The broader Haven spatial inventory remains incomplete: the M6 report records 637 findings across 1,479 inspected objects. Viewpoint-coverage validation does not imply full scene or inventory coverage.

## Performance limits

The M6 frame-pacing comparison is a headless/public-room `requestAnimationFrame` proxy with extremely low observed rates. It cannot establish representative CPU/GPU load, memory, input latency or gameplay frame time. M7 still requires a repeatable performance/regression profile in an unthrottled representative browser/device environment with environment metadata, warm-up, stable baseline, repeated samples, and before/after metrics.

## Remaining M7 exit work

1. COMPLETE: exact-fixture Surveyor export, stable identity, high-confidence selection, export/reset preservation, retirement and baseline restoration are verified by run #49677262895.
2. Add representative performance/regression measurements with explicit environment metadata and repeatable baseline controls. This is the remaining technical M7 acceptance gate.
3. COMPLETE — READ-ONLY live-session access verification: the authenticated CyTube probe reached Admin Settings and opened External Javascript controls. Actual saving/changing the External Javascript URL remains NOT RUN and requires separate explicit approval.
4. Rerun repository, release, report-validation and browser workflows after performance instrumentation/profile changes and final report updates.

## Release and world-safety boundary

- v0.6.194 remains an unpublished candidate.
- PR #7 remains draft, open and unmerged.
- No merge to `main`, release publication, CDN activation, CyTube External Javascript setting change, or permanent Haven content change is performed or claimed.
- The disposable browser fixtures are cleaned up; observed One World/collider/support counts return to baseline.
