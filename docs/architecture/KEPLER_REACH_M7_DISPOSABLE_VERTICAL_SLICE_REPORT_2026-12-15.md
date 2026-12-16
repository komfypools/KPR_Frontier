# KEPLER REACH M7 — Disposable Haven Vertical-Slice Verification Report

**Date:** 2026-12-15  
**Candidate:** `v-0-6-XXX/KEPLER-REACH_v0.6.194.js` (unpublished)  
**Branch:** `m4-transactional-world-feature-lifecycle`  
**Pull request:** [#7](https://github.com/komfypools/KPR_Frontier/pull/7) — draft, open, unmerged  
**Acceptance status:** PASS WITH LIMITATIONS — disposable vertical-slice, parent/child retirement safety, production-runtime lifecycle, exact-fixture Surveyor/export, and representative device baseline/regression gates PASS. Fine-grained source attribution for intermittent long frames remains a non-blocking follow-up. Live user-session gameplay verification is separately NOT RUN.

## Executive result

The disposable vertical-slice foundation, production-runtime lifecycle checks, and exact-fixture Surveyor export pass on the candidate release. The exact M7 fixture was created, selected by stable ID, exported with high-confidence identity, then retired with all runtime counts restored. Parent/child retirement safety and hierarchy cleanup are now explicitly tested. The representative device baseline/regression gate is accepted: collapsed-versus-expanded results show no material penalty, entity growth, or page errors. M7 technical acceptance is PASS WITH LIMITATIONS; fine-grained long-frame source attribution remains a non-blocking follow-up. Read-only authenticated Admin Settings access is verified; no live setting was changed or saved.

## Verified evidence

| Gate | Result | Evidence |
|---|---|---|
| Repository/static suite | PASS — 341/341 tests | M7 validation [run #49697390069](https://github.com/komfypools/KPR_Frontier/actions/runs/49697313569); all tests passed on the report-updated commit |
| M7 deterministic disposable feature and parent/child retirement safety | PASS — 7/7 focused tests | [M7 validation run #49697313569](https://github.com/komfypools/KPR_Frontier/actions/runs/49697313569); focused suite 7/7 and full suite 341/341 |
| Production runtime lifecycle browser | PASS | [M4 browser lifecycle run #49665134009](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134009); artifact [16937999841](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134009/artifacts/16937999841) |
| Surveyor functional browser | PASS — separate workflow | [Run #49665134107](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134107) |
| Release integrity | PASS | [Run #49665134001](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134001) |
| Spatial viewpoint coverage safeguards | PASS | [SpaceTool report validation #49665134100](https://github.com/komfypools/KPR_Frontier/actions/runs/49665134100) |
| Surveyor export of this exact M7 fixture | PASS | [Surveyor browser run #49677262895](https://github.com/komfypools/KPR_Frontier/actions/runs/49677262895), artifact [16943104175](https://github.com/komfypools/KPR_Frontier/actions/runs/49677262895/artifacts/16943104175); exact feature ID `haven.platform.005c29bcf7a8e8470ffa2a8a27b34b54`, identity resolution `nearby-registered-entity`, confidence `high` |
| Representative performance/regression profile | PASS WITH LIMITATIONS | Repeated real-device Chromium 159 / Adreno 730 captures on runtime 0.6.194; four original RAF captures plus four accepted Long Tasks/Long Animation Frames diagnostic captures. Collapsed vs confirmed-expanded mean FPS differed by 0.91%; median/p95/p99 were identical; world count stable; zero page errors. Full CPU/GPU profiling and subsystem-level long-frame attribution remain outside this acceptance gate. |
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

## Performance acceptance and limits

The M7 representative performance/regression gate is accepted using the supplied real-device captures documented in `docs/reports/performance/ANDROID_BROWSER_BASELINE_2026-12-16.md`. They include repeated 30-second foreground samples, warm-up, stable runtime/version and device metadata, collapsed/expanded comparisons, and before/after world counts. The confirmed expanded state averaged only 0.91% below collapsed; median, p95, and p99 frame intervals were identical. Entity counts remained stable and no page errors occurred. This is sufficient evidence of no material regression for the disposable vertical-slice milestone.

The probe is not a full CPU/GPU profiler and does not measure input latency. Long Animation Frame entries identify the game render callback at a broad level, but the supplied excerpts do not establish which inner subsystem causes each intermittent long frame. That source-attribution work remains a performance follow-up; it does not block M7 because the repeated device comparison shows no material regression, leak, or instability.

## M7 acceptance result and remaining boundaries

1. PASS: exact-fixture Surveyor export, stable identity, high-confidence selection, export/reset preservation, retirement and baseline restoration — run #49677262895.
2. PASS: representative device baseline/regression comparison — documented in `docs/reports/performance/ANDROID_BROWSER_BASELINE_2026-12-16.md`; no material collapsed/expanded regression observed.
3. PASS: parent/child retirement safety and complete hierarchy cleanup — dedicated M7 run #49697313569; 7/7 focused tests and 341/341 complete repository tests.
4. PASS: READ-ONLY live-session access verification — authenticated CyTube probe reached Admin Settings and opened External Javascript controls. Actual saving/changing the External Javascript URL remains NOT RUN and requires separate explicit approval.
5. NOT RUN: live user-session gameplay acceptance on the user's actual deployed runtime. CI injects the exact candidate into a public-room browser context; it is not a claim that the live room's configured script was changed.
6. FOLLOW-UP, NON-BLOCKING: finer-grained attribution of intermittent long animation frames to inner render/update subsystems.

## Release and world-safety boundary

- v0.6.194 remains an unpublished candidate.
- PR #7 remains draft, open and unmerged.
- No merge to `main`, release publication, CDN activation, CyTube External Javascript setting change, or permanent Haven content change is performed or claimed.
- The disposable browser fixtures are cleaned up; observed One World/collider/support counts return to baseline.
