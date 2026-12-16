# KEPLER REACH M6 — Haven Surveyor Acceptance Report
**Date:** 2026-12-15  
**Candidate:** `v-0-6-XXX/KEPLER-REACH_v0.6.194.js` (unpublished)  
**Branch:** `m4-transactional-world-feature-lifecycle`  
**Pull request:** [#7](https://github.com/komfypools/KPR_Frontier/pull/7) — draft, open, unmerged  
**Acceptance scope:** Surveyor feature identity/export contract, coordinate-frame metadata, report-coverage safeguards, interactive browser behavior, and preliminary frame-pacing comparison.

## Executive result

**M6 functional/browser acceptance: PASS, with explicitly retained audit and performance limitations.**

The candidate was injected directly from the checked-out branch file by the browser acceptance runner. The runner no longer trusts a matching runtime version string as proof that the candidate source is loaded; it destroys the existing runtime and injects the exact candidate file before testing.

The Surveyor's tested navigation, object identification, two-point measurement, JSON export/reset, stable export identity, coordinate-frame metadata, and browser-error checks passed. Repository/release checks and the SpaceTool report validator also passed.

This acceptance does **not** mean the full Haven spatial inventory is clean, that spatial coverage is complete, or that representative hardware performance has been certified.

## Implemented M6 changes

### Stable export identity and coordinate frame

Survey exports use schema `kepler-haven-survey-record/4` and include:

- Feature identity: `kepler.feature.haven-surveyor`, name `Haven Surveyor`, type `world-inspection-tool`, identity scope `stable-tool-feature-id`, and runtime release.
- Coordinate-frame schema: `kepler-coordinate-frame/1`.
- Body identity from the selected body.
- Geographic convention: geocentric latitude, east-positive longitude normalized to `[-180, 180)`, and altitude referenced to deterministic terrain.
- Body-local and runtime-world coordinates expressed in metres.
- Grid metadata explicitly describes a 100 m body-local Cartesian cell and marks it as **not** an ENU parcel grid.

The identity above is an export/tool identity contract. This report does not assert that the Surveyor is separately registered as a One World entity.

### Deterministic candidate injection

The browser runner always tears down any pre-existing runtime and injects the exact checked-out candidate file. A same-version runtime is not accepted as proof of source identity. A regression test protects this behavior.

### Frame-pacing comparison

The browser runner records three 2.5-second rounds per state, on the same live page, viewport, and scene, with the Surveyor panel collapsed and expanded. It records raw samples, medians, and percentage delta, and validates finite positive measurements.

This is a same-session `requestAnimationFrame` pacing proxy only. It is not a measurement of CPU/GPU utilization, memory, input latency, or representative user-device gameplay performance.

## Validation evidence

All four workflows for candidate commit `a7f8ce538202c562e22dfd1d6e736c762ecea873` completed successfully:

| Validation | Result | Evidence |
|---|---:|---|
| Release integrity and repository suite | PASS — 321/321 tests | [Run #49654651771](https://github.com/komfypools/KPR_Frontier/actions/runs/49654651771) |
| SpaceTool report validation | PASS | [Run #49654651797](https://github.com/komfypools/KPR_Frontier/actions/runs/49654651797) |
| M4 lifecycle browser acceptance | PASS | [Run #49654651755](https://github.com/komfypools/KPR_Frontier/actions/runs/49654651755) |
| Surveyor live browser acceptance | PASS | [Run #49654651897](https://github.com/komfypools/KPR_Frontier/actions/runs/49654651897) |

Surveyor browser evidence artifact: [`surveyor-browser-acceptance-49654651897.zip` — artifact 16931959227](https://github.com/komfypools/KPR_Frontier/actions/runs/49654651897/artifacts/16931959227).

### Browser acceptance details

- Candidate schema observed: `kepler-haven-survey-record/4`.
- Stable feature identity observed: `kepler.feature.haven-surveyor`.
- Coordinate-frame schema observed: `kepler-coordinate-frame/1`.
- Navigation exercised repeatedly.
- Object identification passed.
- Two-point measurement passed.
- JSON export and reset passed.
- Export metadata assertions passed.
- Browser JavaScript page errors: **0**.
- Performance comparison was produced and passed its data-integrity checks.

### Performance observation — warning, not a gameplay verdict

Observed samples:

- Panel collapsed: 2.8813, 2.2342, 1.4408 FPS; median **2.2342 FPS**.
- Panel expanded: 0.8756, 1.4172, 1.1297 FPS; median **1.1297 FPS**.
- Median delta: **-49.44%** with the panel expanded.

These rates are extremely low and strongly suggest the headless/public-room test environment is limiting frame delivery. The relative delta is recorded for reproducibility, but cannot isolate Surveyor overhead from browser throttling, scene load, rendering contention, or environment effects. Therefore:
- Do not interpret this as proof of a 49.44% real gameplay slowdown.
- Do not interpret the measurements as acceptable production performance.
- Representative profiling on an unthrottled browser/device, with warm-up and repeatable baseline controls, remains outstanding.

## Spatial inventory and coverage status

The report-validation workflow accepted the spatial inspection records and their safeguards, but the underlying inventory is not clean:

- **637 findings** across **1,479 inspected objects**.
- Coverage is explicitly **incomplete**.
- The viewpoint coverage audit reported **PASS** with zero duplicate pose pairs, zero unassigned captures, and zero warnings.

A valid report and a passing coverage-safeguard validator mean the evidence is correctly represented; they do not mean all Haven objects have been inspected or all findings resolved. The 637 findings remain actionable world-audit work and are not waived by M6 functional acceptance.

## Runtime/resource safety

The M5 runtime integration acceptance remains intact. Its browser checks exercised production Three.js/One World and the collision, support, navigation, and interaction consumers, including atomic replacement and reload reconstruction. Cleanup returned observed baselines to:
- One World entities: 1,790 → 1,790
- Colliders: 192 → 192
- Walkable supports: 706 → 706

See [M5 runtime bridge integration report](KEPLER_REACH_M5_RUNTIME_BRIDGE_INTEGRATION_REPORT_2026-12-15.md) and the M5 evidence referenced in PR #7.

## Acceptance decision

**M6 functional/browser scope is accepted for the v0.6.194 candidate**, with these non-waived limitations:

1. Haven spatial inventory remains incomplete and contains 637 recorded findings.
2. Performance data is a preliminary headless `requestAnimationFrame` proxy; representative device profiling is not complete.
3. Browser acceptance injects the checked-out candidate into a public CyTube browser session. It does not prove that the live room's Admin Settings currently point to this candidate.

## Release and deployment boundary

- v0.6.194 remains an unpublished candidate.
- PR #7 remains draft, open, and unmerged.
- No merge to `main`, release publication, CDN URL activation, CyTube External Javascript setting change, or permanent Haven content change is authorized by this report.
- No live CyTube Admin Settings change is claimed.

## Next engineering work

1. Preserve the current M6 acceptance evidence and keep the spatial findings visible as a separate world-audit backlog.
2. Add representative, unthrottled performance profiling with explicit environment metadata, warm-up, repeated samples, and a stable baseline before making gameplay-performance claims.
3. Continue the unified-world architecture roadmap with the next scoped milestone; rebuild legacy Haven structures as new stable-identity World Features rather than treating legacy structures as the architectural source of truth.
