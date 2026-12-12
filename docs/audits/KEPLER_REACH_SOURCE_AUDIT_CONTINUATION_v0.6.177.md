# KEPLER REACH — v0.6.177 Source Audit Continuation

**Repository:** `komfypools/KPR_Frontier`  
**Branch:** `main`  
**Baseline:** `v-0-6-XXX/KEPLER-REACH_v0.6.177.js`  
**Baseline blob:** `c29c7038c01fef57aaa6ff1f292203f6789e240a`  
**Status:** SECOND SOURCE-TRACE PASS — partial; not a completed line-by-line audit  
**Runtime changes:** none  
**Purpose:** Record additional call-path verification, correct an inaccurate provisional finding, and establish implementation gates for the physical-world redesign.

---

## 1. What this pass verified

This pass re-fetched the exact v0.6.177 source from `main`, confirmed its 19,079-line / 1,254,346-character baseline, indexed key implementation entry points, and traced selected source ranges through:

- One World registration, transform synchronization and removal;
- solid-collider discovery and collision movement;
- actor support sampling;
- Haven settlement construction;
- polar destination construction;
- support-surface registration;
- Frontier entity registration, launch handoff and disposal;
- runtime initialization and the spatial inspection API.

This remains a bounded source-trace pass. It does not claim that every function, every call site, every constructor or all 19,079 lines have been audited.

## 2. Correction to the provisional audit

### AUDIT-CORR-001 — PHYS-004 overstates NaN handling

The provisional audit describes `registerWorldEntity()` as allowing both `NaN` and `Infinity` through its numeric normalization.

The actual v0.6.177 expression is:

```js
e[k] = Math.max(0, Number(profile[k]) || 0);
```

Consequences:

- `NaN` becomes `0` because `NaN || 0` evaluates to `0`.
- `0`, negative zero and other falsy numeric conversions become `0`.
- Negative finite values clamp to `0`.
- Positive `Infinity` remains `Infinity`.

Therefore the existing PHYS-004 wording is incorrect for NaN. Replace it with the narrower finding:

**Revised PHYS-004 — positive Infinity is not rejected in physical scalar profiles (P2, open).**

The registration boundary should explicitly require finite values for mass, density and structural strength, validate domain-specific ranges, and reject invalid profiles before mutating either the world registry or physical-body ledger. The separate physical-body registration normalization must be audited and tested independently; the two ledgers must not disagree.

Source: `registerWorldEntity()`, lines 388–434; physical-body registration, lines 1732–1757.

---

## 3. Additional source-trace confirmations

### 3.1 Initialization owns a single full collider-cache rebuild

**SOURCE VERIFIED**

`rebuildSolidColliderCache()` traverses the current scene, discovers `krSolidCollider`, expands `krSolidRoot` descendants into solid mesh colliders, discovers `krWalkableSurface`, reconciles previously managed objects, and publishes the discovered physical roles into One World.

The inspected initializer calls this rebuild once during startup after core physics publication. No incremental public solid-collider registration/removal boundary was identified in the traced call paths.

**Engineering consequence:** construction cannot safely add or remove physical architecture by merely setting metadata after initialization. The target construction service must own an incremental registration contract that updates:
1. logical One World identity;
2. the movement solver's collider collection and spatial acceleration data;
3. walkable/support surfaces;
4. stable component IDs and parent references;
5. cleanup and rollback.

A compatibility rebuild may remain available for bulk scene changes and diagnostics, but should not be the ordinary per-building lifecycle.

Sources: `rebuildSolidColliderCache()`, lines 4059–4111; `initialize()`, line 15647.

### 3.2 The settlement constructor confirms a content-generation gap

**SOURCE VERIFIED**

`createHavenSettlement(world)` creates a district Group and attaches it to the world, but the traced constructor does not publish that district root as its own stable logical One World entity.

The constructor contains:
- a legacy generic `buildingSpecs` array initialized empty;
- a loop over that array which therefore creates no generic building instances;
- a promenade-generation loop whose bound is `i < 0`, so it generates no promenade segments;
- remaining settlement content built through local helper calls and individually special-cased structures.

This confirms that changing the disabled loop bounds would not constitute a town redesign. The current constructor is a collection of embedded procedural content paths, not a data-driven district/parcel/building pipeline.

**Disposition:** replace the settlement content authoring path as a coordinated district plan. Preserve reusable gameplay and environmental systems, but do not treat the legacy layout or helper call order as the target town plan.

Sources: `createHavenSettlement()`, lines 9209–9565; disabled promenade loop at line 9301; empty `buildingSpecs` declaration in the same constructor.

### 3.3 Railway launch cradle is a visual/registered object without a wired flight transition

**SOURCE VERIFIED**

The Frontier installer accepts an optional `onLaunchCraft` dependency. Its `launchCraft()` operation explicitly returns:

```js
{ ok: false, reason: "FLIGHT_HANDOFF_NOT_WIRED", ... }
```

when that dependency is absent. The initializer's `installHavenEquatorialFrontier({...})` dependency object supplies freight callbacks and player-state helpers, but does not supply `onLaunchCraft`.

The carried spacecraft and launch carriage are registered and constructed, but the launch cradle cannot complete the advertised handoff to the existing flight state through this initializer.

**Disposition:** retain the launch-car concept, but treat actual launch as unavailable until the handoff contract is explicitly wired and tested. The implementation must define player occupancy/seat transfer, craft transform detachment, flight-controller ownership, train/craft cleanup and failure rollback. Do not simply add a callback that moves the model without transferring authoritative vehicle state.

Sources: Frontier dependency extraction, line 14128; `launchCraft()`, lines 15359–15367; initializer dependency object beginning around line 15520.

### 3.4 Frontier disposal hides registration cleanup failures

**SOURCE VERIFIED**

Frontier `dispose()` iterates its owned entity records and calls `WorldService.removeEntity(item.id)` inside an empty catch. A failed removal is suppressed, and the caller receives no structured cleanup report from that loop.

**Disposition:** disposal should return a deterministic report with attempted, removed, missing and failed IDs; it should verify that owned world entities, support surfaces and collider registrations are gone. Cleanup should remain idempotent. The higher-level construction transaction should use the same explicit ownership and teardown rules.

Source: Frontier `dispose()`, lines 15369 onward.

### 3.5 Spatial inspection has a deliberate evidence boundary

**SOURCE VERIFIED**

`inspectHavenSpatialScene()` combines active registered world entities, registered colliders and registered walkable surfaces. Its mesh inventory traverses scene meshes, but caps stored mesh records at 5,000, does not expand individual InstancedMesh instances, and does not perform triangle-level intersection or penetration tests. Unregistered scene objects are excluded from the logical spatial inventory.

The report itself labels its scope and limitations. This is valuable evidence tooling, but it is not proof that every visible object has been registered or that every apparent overlap is a physical collision.

**Disposition:** evolve this into a Surveyor with two reconciled inventories:
- a complete render-scene inventory, including unregistered objects and instanced instances where practical;
- a logical/physical inventory resolving render objects to stable feature IDs, colliders, supports and access features.

Every overlap should carry an evidence class: broad-phase AABB warning, oriented-bounds confirmation, proxy intersection, or mesh-level penetration result. Missing registration must be reported separately from missing geometry.

Source: `inspectHavenSpatialScene()`, lines 17240–17330.

### 3.6 Support-surface registration is not equivalent to generic physical registration

**SOURCE VERIFIED**

The private `registerWalkableSurface(mesh, id)` helper adds the object to the `walkableSurfaces` collection, writes `krWalkableSurface`, and publishes a One World entity with support/walkable tags. The earlier WorldService facade alone does not perform this complete registration.

**Engineering consequence:** construction must use one public physical-component boundary that registers collision and support in the actual movement system as well as in One World. A semantic tag alone must never be treated as proof that movement will collide with or stand on a feature.

Source: `registerWalkableSurface()`, lines 12100–12110.

---

## 4. Updated risk and dependency interpretation

The findings are coupled. They should not be fixed as unrelated local patches.

| Dependency layer | Required contract | Downstream systems affected |
|---|---|---|
| Stable identity and hierarchy | Persistent IDs, explicit parent IDs, feature/component ownership | Districts, parcels, buildings, rooms, railway stations, ports, Surveyor |
| Construction transaction | Atomic build/register/validate/rollback/dispose | Every building and infrastructure feature |
| Physical component lifecycle | Incremental collider/support registration and invalidation | Player, NPCs, vehicles, trains, doors, ramps, bridges |
| Actor/body-aware support | Support query bound to actor/body context | Fauna, NPCs, player, vehicles, multi-body simulation |
| Spatial reference and survey | Body-local coordinates, ENU, bounds, clearances, feature resolution | Town layout, railway right-of-way, route planning, guided viewpoints |
| District/site planning | Parcel boundaries, zoning, access and utility corridors | Entire Haven town and all connected infrastructure |
| Room/access graph | Rooms, openings, doors, transitions, interaction anchors | Interiors, NPC schedules, shops, services, navigation |
| Test/acceptance harness | Current-release contracts plus live browser evidence | Every release and future generated world |

### Required order

1. Complete source and call-graph audit.
2. Complete the live v0.6.177 spatial inventory and reconcile earlier counts.
3. Freeze the physical identity, coordinate and construction contracts.
4. Establish the Haven master site plan, including railway/spaceport interfaces.
5. Implement and test the physical-component lifecycle.
6. Build one complete reference building end-to-end.
7. Validate its identity, collision, support, doors, rooms, access, inspection and disposal.
8. Implement reusable building families and district/infrastructure construction.
9. Rebuild the entire town and other locations from the approved plan.
10. Integrate economy, railway operations, NPC schedules and guided viewpoints against the new logical environment.

---

## 5. Reference building acceptance contract

The first reference building must prove the complete pipeline, not just produce an attractive model.

Required acceptance evidence:

- deterministic definition and seed;
- stable building ID and district/parcel parent IDs;
- terrain/site placement and foundation interface;
- explicit structural, render and collision representations;
- at least two semantic rooms and a connected room/access graph;
- a real entrance with an explicit door state and collision transition;
- windows/glazing that do not inherit accidental solid-root behavior;
- interior floor/support surfaces and any stairs/ramps;
- interaction/service anchors linked to the building and room IDs;
- successful nearby One World queries;
- successful collision and support tests;
- route-clearance test for the intended actor envelope;
- spatial inspection resolving child components to the building;
- deterministic rebuild comparison;
- injected construction failure followed by complete rollback;
- normal disposal followed by zero owned entity/collider/support residue.

A building that renders but fails these checks is not accepted as complete.

---

## 6. Live survey requirements before town layout is frozen

The earlier spatial report was captured on v0.6.174, while the source baseline is v0.6.177. It must not be treated as current geometry evidence.

A new browser capture must record:

- exact runtime version and source blob;
- UTC timestamp and unique session/capture ID;
- player/camera starting state and body frame;
- complete registered entity inventory;
- complete scene mesh inventory and explicit record-limit/truncation status;
- individual InstancedMesh counts where feasible;
- logical root and parent resolution;
- building, station, dock, road and railway footprints;
- collision/support registration status;
- terrain height and local ENU coordinates;
- right-of-way and access clearances;
- all candidate overlaps, with evidence class;
- six guided viewpoints plus additional close-up views for unresolved sites;
- raw JSON and screenshot references.

The prior count discrepancy (1,479 versus 1,478 inspected objects, and 2,003 versus 2,002 active entities across reports) remains unreconciled. Preserve both source reports and obtain a new baseline rather than choosing one number.

---

## 7. Immediate next work

The next source-audit tranche should trace, with bounded source ranges and call graphs:

1. full actor-support service and all callers, including active-body transitions;
2. physical-body and vehicle registration/removal paths;
3. all construction helper families and their ownership of geometry/material resources;
4. Haven/Luna terrain support and coordinate transforms;
5. route planner, route deviation and player movement command contracts;
6. all named Haven/Last Stop/Solar Commons/Luna location constructors;
7. Frontier train, station, bridge, freight and launch lifecycle;
8. render-loop timing and fixed-step scheduler integration;
9. all test scripts, historical release pins and CI workflow coverage;
10. guided viewpoint capture and evidence export, including camera movement versus avatar movement.

For every issue, record: exact source range, caller/callee path, severity, evidence class, user-visible consequence, proposed repair, dependencies, acceptance test and disposition.

**No runtime release is authorized by this continuation.** It is an audit artifact only. Preserve v0.6.177 and all historical releases while the audit and architecture are completed.


## 8. Test and workflow trace — additional findings

### TEST-005 — the dedicated SpaceTool test script references a missing test file (P1, open)

**SOURCE VERIFIED / REPOSITORY INVENTORY VERIFIED**

`package.json` defines `test:spacetool` with this path:

```
tests/spacetool-capture-preflight.test.cjs
```

The complete recursive repository tree at the audited HEAD does not contain that file. The other listed test paths exist. Therefore the dedicated `npm run test:spacetool` command is expected to fail when Node attempts to load the missing path, even though the main `npm test` workflow can pass.

**Repair:** either add the intended preflight test with meaningful coverage or remove the stale path from the script. Then run both `npm test` and `npm run test:spacetool` and record their independent outcomes. Do not silently infer the dedicated script is healthy from the main CI run.

Sources: `package.json`; complete recursive tree at the HEAD containing this audit continuation.

### TEST-006 — source-contract tests are not equivalent to current-release behavior tests (P1, open)

The coordinate-model test loads v0.6.163, and the navigation/spatial-model test loads v0.6.173. The release-integrity test checks that v0.6.177 exists and parses, and checks selected current-release feature strings, but it does not extract and execute the current-release coordinate/navigation implementations.

This means the older model tests can pass while v0.6.177 has drifted. The release integrity test is useful, but its syntax/API string checks do not close that gap.

**Repair:** preserve historical regression tests where they have value, but add current-release extraction tests for the coordinate, navigation/spatial and relevant physics/identity contracts. Add direct behavior tests for corrected dateline/polar handling, route segment deviation, actor-body support context, dynamic collider registration and lifecycle cleanup.

Sources: `tests/haven-coordinate-model.test.cjs` (v0.6.163); `tests/haven-navigation-spatial.test.cjs` (v0.6.173); `tests/release-integrity.test.cjs` (v0.6.177).

### TEST-007 — main CI verifies static/deterministic tests, not browser runtime or physical construction (P1, open)

The main `verify-release.yml` workflow runs `npm test` on Node.js 22. `TESTING.md` accurately documents that a green run does not prove browser startup, Three.js rendering, collision, movement or gameplay. The live SpaceTool workflow is separately manually dispatched and captures the configured CyTube target, but a camera screenshot and registered-scene report still do not prove player-volume clearance or triangle-level physical intersections.

**Repair:** add a staged acceptance pipeline:
1. deterministic pure/service tests;
2. isolated current-release physics and construction tests;
3. browser smoke startup and API readiness;
4. live scene capture with exact source version/blob;
5. controlled player/actor movement and collision tests;
6. evidence-backed visual/site review.

Each stage must report PASS, FAIL, NOT RUN or BLOCKED. Static CI and visual capture must retain separate claims.

Sources: `.github/workflows/verify-release.yml`; `.github/workflows/spacetool-live-capture.yml`; `TESTING.md`.

### Workflow governance note — the live capture workflow commits evidence directly to main

The manually dispatched `spacetool-live-capture.yml` checks out `main`, uses a write-enabled contents permission, commits the generated report and screenshot, and pushes `HEAD:main`. This aligns with the repository's established single-main workflow, but it means capture execution is a repository write operation, not a read-only diagnostic.

Before dispatch, the target URL, authentication storage state, allowed-host configuration, capture campaign and viewpoint label should be checked. The workflow should continue to validate both report and screenshot before committing. A failed capture must not be described as a completed live survey.

Source: `.github/workflows/spacetool-live-capture.yml`.

