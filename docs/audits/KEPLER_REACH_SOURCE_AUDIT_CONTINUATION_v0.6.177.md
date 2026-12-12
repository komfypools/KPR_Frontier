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



## 9. Actor support, route execution and guided-viewpoint trace

This tranche traces the exact v0.6.177 implementation. Findings below distinguish a capability that exists from the stronger gameplay guarantee that has not yet been implemented or tested.

### PHYS-008 — terrain support sampling is coupled to the globally active surface body, not the queried actor (P1, open)

**SOURCE VERIFIED**

`ActorSupportQueryService.sampleSurface(worldPosition)` chooses its world root, radius, terrain profile and gradient sample distance from the global `activeSurfaceBody`. `sampleFootSupport(worldPosition, up, options)` calls `sampleSurface(worldPosition)` without passing an actor/body identity. Its `options` can select a preferred structural support and rise/drop limits, but do not select the planetary body used by the terrain fallback.

The public movement adapter accepts an arbitrary world-space actor position and derives gravity from that position. Its support request eventually enters the same support query path. Thus the physics interface can be asked to evaluate an actor at a position on a different celestial body from the player's currently active surface, while the terrain fallback still uses the global active body.

**Consequence:** terrain fallback may be evaluated against the wrong planetary root/profile for off-player actors or cross-body simulation. This can misidentify the fallback support ID and produce incorrect support positions/height tests. The structural raycast also currently considers the shared global walkable-surface list, so a future multi-body support model must filter candidate supports by body/frame before selecting the nearest hit.

**Repair:** add an explicit support context (canonical body ID, body root/frame and gravity-up) to every support query. Derive the body from a stable actor/physical entity context or require it in the query contract; do not silently infer it from player-global state. Tag walkable surfaces with their body/frame and filter them before raycasting. Retain a compatibility default only for player-only call sites, and make that fallback explicit in diagnostics.

**Acceptance:** while the player remains on Haven, query/move an isolated actor on Luna and prove its terrain fallback, support ID, height and gravity frame all resolve to Luna; repeat in reverse; verify no cross-body structural support can win.

Sources: `ActorSupportQueryService.sampleSurface()` and `sampleFootSupport()`, lines 4433–4579; `PhysicalActorMovementService.resolveStep()`, lines 4580 onward; `activeSurfaceBody`-based player transition logic.

### PHYS-009 — physical-body scalar registration lacks finite-number validation (P1, open)

**SOURCE VERIFIED**

`PhysicalBodyRegistryService.register()` converts `massKg`, `densityKgM3` and `structuralStrength` using `Math.max(0, Number(value))`, then publishes the record through `WorldService.registerEntity()` before storing it in the body ledger. Unlike the later world-entity normalization reviewed in AUDIT-CORR-001, this expression has no `|| 0` fallback and no explicit `Number.isFinite` guard.

Consequences:
- `NaN` remains `NaN` through `Math.max(0, NaN)`.
- Positive `Infinity` remains `Infinity`.
- Negative finite values clamp to zero, which can hide an invalid profile instead of rejecting it.

**Repair:** validate all supplied physical scalar values as finite, apply domain-specific limits, and reject invalid records before publishing the One World entity. Do not silently coerce invalid physical profiles into plausible values. Add boundary tests for NaN, positive/negative Infinity, negative values, zero, omitted values and valid finite values. Confirm the world entity and physical ledger remain unchanged after a rejected registration.

Source: `PhysicalBodyRegistryService.register()`, lines 1732–1749.

### NAV-003 — route deviation measures distance to sampled route points, not route segments (P2, open)

**SOURCE VERIFIED**

`HavenNavigationSpatialModel.checkDeviation()` loops through `route.points` and returns the minimum surface distance to a sample point. It does not calculate nearest distance to the continuous geodesic/segment between adjacent samples. An actor travelling between two samples can therefore be reported farther from the route than it actually is, with the error dependent on route sampling interval and curvature.

**Repair:** compute minimum cross-track distance to each route segment in an appropriate local tangent frame (or robust spherical segment formulation), preserve endpoint handling and antimeridian/polar correctness, and report segment index/progress. Test positions directly on long segments, at segment midpoints, at bends, near endpoints, and across longitude wrap/polar regions.

Source: `HavenNavigationSpatialModel.checkDeviation()`, lines 1036–1040.

### NAV-004 — surface route obstacle validation is a centerline ray, not actor-volume clearance (P1, open)

**SOURCE VERIFIED**

`havenRouteObstacleCheck(previous,current)` casts a single ray along the route segment and intersects registered solid colliders. The route planner reports obstacle coverage as the number of registered colliders. It does not sweep a capsule or other actor envelope, inflate obstacles by actor radius, verify headroom/height clearance, validate doors/access states, or check the complete swept body volume.

The route planner's own assurance text correctly limits CLEAR to evaluated terrain samples and registered-obstacle coverage at the reported resolution. It must not be represented as player-safe route clearance.

**Repair:** plan/validate against a specified actor envelope and locomotion profile. Use capsule/convex sweep or conservative obstacle inflation, minimum headroom/width, step/ramp limits and semantic access/door states. A route should be CLEAR only for the declared actor profile and tested coverage; otherwise return BLOCKED or UNVERIFIED with reasons.

Source: `havenRouteObstacleCheck()` and `planHavenSurfaceRoute()`, lines 17218–17234.

### NAV-005 — geographic route planning is not a player route-following controller (P1, open)

**SOURCE VERIFIED**

The public navigation API exposes current position, destinations, waypoints, `plan()`, `planTo()`, `planMultiLeg()` and `checkDeviation()`. The API's `to(destinationId)` explicitly returns a direct-world-space observation with obstacle clearance not evaluated and terrain following not planned. The existing autonomous waypoint route controller located elsewhere in the source is scoped to a vehicle/NPC controller and its ownership checks; it is not a surface player route executor.

The agent command API can submit ordinary locomotion intent, which is a plausible control path for a future player route follower. However, the current public surface-navigation API does not expose a complete route-follow operation that owns progress, deviation, replanning, stop/interrupt and player-control handoff.

**Repair:** add a dedicated route-follow controller only after actor-volume route validation exists. It must move through ordinary player/agent movement and collision, never teleport or move only the camera. Include progress tracking, segment-based deviation, obstacle revalidation, replanning, cancellation, human override and explicit ownership handoff. Keep route planning and route execution separate APIs.

Sources: public `navigation` API around lines 18890–18935; vehicle route controller `startRoute()/routeTick()`, lines 2188–2325; route planner lines 17233–17234.

### VIEW-001 — camera navigation is camera-only and bypasses avatar movement/collision (P1, open as a capability-boundary item)

**SOURCE VERIFIED**

`CameraNavigationService.navigate()` interpolates the camera's world position and quaternion; `update()` applies those poses directly. Its own `describe()` explicitly states: "Camera only; does not move the player, ship, simulation or other browser sessions." The service does not perform a collision sweep or occlusion test during navigation. `verifyFraming()` checks that supplied points fall within the camera frustum and explicitly returns `occlusionChecked:false`.

**Consequence:** this service is suitable for inspection/capture cameras and controlled presentation views, but it is not a safe substitute for player movement or a physically navigable tour. It can also frame a point that is geometrically in the frustum but hidden behind an intervening object.

**Repair:** retain the camera-only service for evidence capture, but label it accordingly. For any future guided player tour, use the player movement controller and validated route system. For camera tours, add swept camera collision/clearance and optional ray/occlusion validation against the scene, plus an explicit policy for whether the camera may pass through architecture.

Sources: `CameraNavigationService.navigate()/update()/verifyFraming()/describe()`, lines 12730–12920.

### VIEW-002 — guided capture bundle lacks immutable source and live-session identity (P2, open)

**SOURCE VERIFIED**

The six-viewpoint capture service records a calibration ID, runtime release string, target URL, creation timestamp, operator, camera poses, framing approvals, screenshot SHA-256 digests and screenshot bytes. It verifies camera stability during screenshot capture and rejects near-duplicate camera poses. This is a useful foundation.

However, the exported `spacetool-live-capture-bundle/1` does not include the live session ID exposed separately by the session API, nor the exact source commit/blob SHA of the running JavaScript. The release label alone is not an immutable source identity. This makes it harder to prove exactly which runtime source produced a capture if a release label is reused or the target page changes.

It also contains six fixed high-level viewpoints. It does not by itself produce the complete scene/mesh inventory, terrain/ENU measurements, right-of-way survey or penetration evidence required for town layout approval.

**Repair:** add `sessionId`, exact runtime source URL and immutable commit/blob SHA (when available), capture schema version, environment/browser metadata, and explicit inventory/survey report references. Keep screenshot hashes. Allow supplementary site-specific close-ups and measured survey stations without weakening the six baseline checkpoints. Link the capture bundle to the separate raw spatial inspection export.

**Acceptance:** two captures from separate sessions must be distinguishable; every capture must resolve to one exact release source; a reviewer can reproduce the scene version and navigate from each screenshot to the corresponding raw spatial and measurement evidence.

Sources: `GuidedCaptureService.downloadBundle()`, lines 18449–18463; `session.snapshot()`, lines 18540–18545; `CameraNavigationService.snapshot()`, lines 12770 onward.

### TEST-008 — fixed-step scheduler is exposed but not integrated into the runtime simulation loop (P1, open)

**SOURCE VERIFIED**

The source defines and exports `FixedStepScheduler` as `KeplerReach.physics.simulation.fixedStepScheduler`, but a source-wide search of v0.6.177 finds no call to `FixedStepScheduler.create()`. The main animation loop continues to derive a capped variable `delta` from requestAnimationFrame and passes it directly to train, vehicle, actor, animation and environment update paths. The fixed-step scheduler is therefore an available factory, not the authoritative simulation scheduler.

**Consequence:** the existence of a tested scheduler must not be interpreted as fixed-step integration of live movement, collision, trains or vehicles. Those systems continue to depend on render-frame delta and their own update behavior.

**Repair:** do not blindly convert every visual update to fixed-step. First separate deterministic simulation state (movement, collision, vehicle/train state, NPC decisions) from render interpolation, camera and cosmetic animation. Integrate a bounded fixed-step accumulator for the deterministic systems, define overload/backlog behavior, and keep astronomy/world-time authority separate as the source comments require.

**Acceptance:** run identical scripted simulation inputs at different render frame rates and show deterministic state outcomes within declared tolerances; test dropped frames, backlog caps, pause/resume, multiple actors, trains and disposal. Confirm cosmetic rendering remains smooth through interpolation.

Sources: `FixedStepScheduler`, lines 1613–1688; main `animate(time)` loop, lines 15650–15755; public export at line 18957.

---

## 10. Updated dependency gates

The following order is now required by the source evidence:

1. **Identity and body context:** stable One World IDs, parent/child ownership, canonical body identity and actor-scoped support context.
2. **Physical component lifecycle:** atomic registration/removal of colliders, support surfaces, physical bodies and resource ownership.
3. **Movement/route safety:** actor-volume collision and support clearance, then segment-based route deviation and player route following.
4. **Simulation timing:** deterministic fixed-step state updates separated from render/camera/cosmetic updates.
5. **Survey/evidence:** live session + immutable source identity, complete registered/unregistered inventory, measurements, overlap evidence classes and close-up capture.
6. **Site plan:** only after the above evidence, freeze district parcels, public space, railway/spaceport right-of-way, road/pedestrian routes, utility corridors and building sites.
7. **Building pipeline:** reference building transaction and acceptance; then build individual named businesses and infrastructure using the proven pipeline.

The town and individual business design phase remains intentionally downstream of these gates. Nothing in this audit requires the final businesses to be generated as anonymous generic templates. A reusable construction system is the infrastructure that lets each named place retain its own identity and handcrafted design.

**Runtime changes:** none. **Release status:** no new runtime release authorized.


## 11. Location-constructor and generated-settlement trace

### BLDG-003 — procedural surface settlements are instanced visual proxies, not individual physical/addressable buildings (P1, open)

**SOURCE VERIFIED**

`createSurfaceSettlements(world)` creates one `THREE.InstancedMesh` of simple box geometry, assigns random-seeded transforms/colors to `CONFIG.settlementCount` instances, marks the aggregate with placement-obstacle metadata, and adds it to the world. It does not create a One World entity per settlement instance, a per-instance building identity hierarchy, individual room/access graphs, or per-building collision/support records.

**Consequence:** these distant settlement clusters are visual/placement proxies. They must not be counted as completed towns, addressable buildings, functional services or individually inspectable construction features. The placement-obstacle metadata is useful for generation avoidance, but it is not a physical building contract.

**Repair:** preserve instancing for distant visual LOD where it is useful. When a settlement is promoted to a playable/inspectable location, replace the corresponding proxy with a stable settlement/district/site identity and individually registered physical buildings. Maintain an explicit relationship between the proxy instance and promoted logical location so there is no duplicate visual/physical representation.

Source: `createSurfaceSettlements()`, lines 7751–7790; called during world construction around line 10663.

### BLDG-004 — central settlement district root is not independently published as a logical district entity (P2, open)

**SOURCE VERIFIED**

`createHavenSettlement(world)` creates a `THREE.Group` named only by its runtime object identity, attaches it to the planet world and populates it through nested local helpers. The two billboard shop roots are individually registered with generated building IDs, but the containing district root itself is not registered as a district/site entity in the traced constructor. This leaves no explicit One World parent record for the building roots and other settlement children.

**Repair:** publish a stable district/site ID and explicit hierarchy: planetary body → settlement → district → parcel/site → building → room/component. Child entities should reference their logical parent IDs independently of Three.js parent transforms. The site plan can then move/rebuild a district without changing each building's identity.

Source: `createHavenSettlement()` and `createShopBillboard()`, lines 9209–9355.

### BLDG-005 — legacy shop placeholders declare missing building features in their own metadata (P1, confirmed)

**SOURCE VERIFIED**

The shared `createShopBillboard()` helper explicitly registers its shop root with feature metadata declaring `walls:false`, `floor:false`, `doors:false`, `windows:false` and `interior:false`. The rendered body is a single box, with a roof, signage and posts. The roof is tagged as a walkable surface, but the helper does not create a real entrance, accessible interior or shop-room graph.

**Disposition:** replace these as complete individual businesses after the reference building and site-plan gates. The existing signs/names may be retained as creative reference, but the billboard helper is not a reusable finished-shop architecture.

Source: `createShopBillboard()`, lines 9309–9330; calls for Moon Man's Rx and Sancho's Armory immediately following.

### SITE-001 — current central-settlement placement is a local tangent approximation, not a surveyed site/cadastral model (P2, open)

**SOURCE VERIFIED**

The settlement constructor defines a fixed latitude/longitude anchor, derives east/north tangent vectors, and places local features through `surfaceFrame(x,z)`. The frame approximates the surface direction by normalizing `up + tangentOffset / planetRadius`, samples terrain elevation at that direction, and places the feature on the radial surface. This is a useful compact local placement helper, but it is not a surveyed ENU site model with parcel boundaries, terrain cut/fill, right-of-way, geodetic measurement records or construction tolerances.

**Repair:** retain a body-local ENU/site frame as the authored design space, but make it explicit and survey-backed. Define how local coordinates map to the planetary surface, include terrain elevation and local orientation, and record parcel boundaries and tolerances. Use one shared coordinate transform for buildings, railway, roads, docks, utility corridors and survey evidence; do not let each constructor invent its own local approximation.

Source: `createHavenSettlement()` local `surfaceFrame()` helper, lines 9209–9275.

### SITE-002 — physical registration is a one-time scene traversal after static world construction (P1, open)

**SOURCE VERIFIED**

`registerCorePhysics()` explicitly registers the main planetary bodies, stations, player, spacecraft and other objects with `krPhysicsProfile` metadata. It then traverses the current scene and registers objects that already carry those profiles, as well as selected NPC/vehicle roots. The initializer calls it after creating the major static world locations, then calls `rebuildSolidColliderCache()`.

This is a startup discovery pass, not a dynamic construction lifecycle. A building or component created after this traversal will not become a physical-body record merely by receiving `krPhysicsProfile`; nor will setting collision/support metadata automatically update the already-built collider cache.

**Repair:** the construction transaction must call explicit registration services at creation time and own their rollback. Keep the startup traversal as a compatibility importer/diagnostic, not the normal route for new construction.

Sources: `registerCorePhysics()`, lines 841–860; initialization sequence around lines 15615–15650.

---

## 12. Current source-trace status

The audit continuation now contains corrections and source traces covering:

- One World identity, physical-body ledger and collider/support registration;
- actor support and cross-body context;
- collision and route-planning assurance boundaries;
- navigation deviation and route-execution gaps;
- camera-only guided navigation and capture provenance;
- fixed-step scheduler versus the live variable-delta render loop;
- legacy settlement/shop constructors and instanced settlement proxies;
- test coverage and CI/workflow scope;
- Frontier launch, disposal and station/infrastructure lifecycle.

This is a materially deeper audit, but it is still not a claim that every line and every call path in v0.6.177 has been reviewed. Remaining work includes complete constructor-by-constructor location inventory, dynamic body/support lifecycle callers, railway and maritime acceptance traces, terrain/coordinate edge cases, resource ownership across all constructors, and live browser evidence.

**Runtime changes:** none. **Release status:** no new runtime release authorized.


## 11. Additional location-constructor findings (v0.6.177)

### SITE-003 — Haven's intended landing-to-town promenade is disabled in the current constructor (P1, confirmed)

**SOURCE VERIFIED**

`createHavenSettlement()` contains a commented design intent for a broad pedestrian promenade from the landing pad through the settlement gate, but the construction loop is `for (let i = 0; i < 0; i++)`. The loop therefore creates no promenade segments. The constructor later creates other paths and a western street grid, but those do not make this specifically described landing-to-gate promenade exist.

**Consequence:** a written spatial intention is not evidence of a traversable route. The site plan must distinguish intended connections from geometry actually present and test route continuity between landing, gate, districts and building entrances.

**Repair:** define pedestrian routes as first-class site-plan/right-of-way records, then generate their surface geometry and navigation/collision evidence from the same route definition. Remove the disabled legacy loop only when its replacement is implemented and verified.

Source: `createHavenSettlement()`, lines 9299–9306; nearby street construction begins around line 9372.

### BLDG-006 — Haven shop collision declaration is not matched by explicit component collision tags in the shop helper (P1, needs runtime confirmation)

**SOURCE VERIFIED**

The shop root is marked `krSolidRoot` and its One World metadata says `collisionRequired:true`, but the helper's body and roof meshes are created without setting `krSolidCollider`. The roof is tagged as a walkable surface. This differs from nearby settlement helper geometry, where `box()` and `cylinder()` set `krSolidCollider` according to size thresholds. The root-level marker may be consumed by another collision path, so this finding is a metadata-to-runtime mismatch requiring a direct trace and live collision test rather than a claim that the shop is definitely non-colliding.

**Repair:** the building contract must declare collision roles per component (solid wall, non-solid glazing, floor, roof/support surface, decorative-only). Runtime registration and acceptance tests must verify those roles against actual collider results. Do not infer physical correctness from `collisionRequired:true` or `krSolidRoot` alone.

Source: `createHavenSettlement()` helpers at lines 9285–9297 and `createShopBillboard()` at lines 9309–9325.

### BLDG-007 — Solar Commons publishes its biosphere and residents, but not the station/orbit roots as logical facilities (P2, confirmed in constructor)

**SOURCE VERIFIED**

`createSolarHabitatStation()` creates an orbit root and station root, then builds the geodesic habitat under the station. It publishes the biosphere dome as `habitat:solar-commons-geode` and publishes flora, fauna and staff with that habitat as their `parentId`. In the traced constructor, neither the orbit root nor the station root is registered as a One World facility entity, and the biosphere entity has no registered station parent record. The Three.js parent hierarchy exists, but the logical hierarchy is incomplete.

**Consequence:** querying the biosphere can find a habitat and residents, but the same entity model does not provide a complete facility → station → habitat → resident hierarchy. This will complicate construction lifecycle, facility-level services, ownership, access control and inspection.

**Repair:** introduce stable IDs for orbital facility, station, dock/apron, habitat, rooms and residents. Register parent records before children and use explicit logical parent IDs that mirror—but do not depend on—the Three.js transform tree.

Source: `createSolarHabitatStation()`, lines 11335–11338 and 11474–11506.

### BLDG-008 — The Last Stop's visual facility hierarchy is not published as a corresponding logical building hierarchy (P2, confirmed in traced constructors)

**SOURCE VERIFIED**

`createStation()` creates an unnamed station group, adds core/tower/ring/docking arms and places it in the scene, but does not assign a stable facility ID or register it with `WorldService` in the constructor. `createLastStopDiner()` creates a named diner group and a detailed interior/apron, while `createLastStopDockScene()` creates a named dock-scene child containing jail, NPCs, truck and service props. The traced constructors establish Three.js containment but do not publish the station, diner or dock-scene roots as corresponding parent facility/building entities. Some individual actors and vehicles may be published through other services; that does not substitute for parent facility identity.

**Consequence:** location descriptions and interaction code rely on retained object references, names and local bounds. The facility lacks a stable queryable parent hierarchy for ownership, rooms, services, access and construction lifecycle.

**Repair:** model the orbital station as a stable facility entity with explicit child IDs for diner, apron, docks, jail and services. Preserve actor/vehicle entities as children of the appropriate logical locations.

Sources: `createStation()`, lines 11265–11331; `createLastStopDiner()`, lines 11509–11517 and 11561–11586; `createLastStopDockScene()`, lines 11591–11639.

### MAR-003 — L'Astrolabe and Quai de Haven have physical profiles, but their constructor does not publish matching facility entities (P2, confirmed in traced constructor)

**SOURCE VERIFIED**

`createHavenMaritimeInfrastructure()` creates the offshore port root and mainland shore-dock root with `krPhysicsProfile` metadata, and also gives the passenger launch and personal watercraft physical profiles. The same constructor creates deck, quay, pier, terminal, landing marker and vehicle geometry. In the traced constructor body, these roots are not registered as matching One World facility/vehicle entities. The later startup physical-registration pass can discover pre-existing physical profiles, but that is not the same as stable logical facility publication or a dynamic construction transaction.

**Consequence:** physical-body discovery and logical-world identity remain separate, inconsistently connected mechanisms for the maritime locations. A profile ID alone does not establish a queryable parent facility, named dock assets, service ownership or lifecycle.

**Repair:** publish stable entities for the port, shore dock, piers, terminal, passenger launch and personal watercraft, with parent relationships and explicit component roles. Have the construction transaction register both logical and physical records atomically and roll them back together.

Source: `createHavenMaritimeInfrastructure()`, lines 10685–10754; startup physical registration is covered by SITE-002.

### SITE-004 — major location constructors use different local-frame and parent conventions (P1, confirmed; full transform audit remains open)

**SOURCE VERIFIED**

Haven's settlement uses a body-local tangent approximation derived from latitude/longitude and a local `surfaceFrame(x,z)`. L'Astrolabe and Quai de Haven use a different spherical placement/orientation setup with a hand-derived shore offset and rotation. Solar Commons uses a scene-space orbit root and a station child offset; the older orbital station and Last Stop use scene-space positions and local facility frames. These approaches may be individually serviceable, but there is no single shared site/facility frame contract visible across the constructors.

**Consequence:** moving or rescaling a location, reconciling navigation with survey coordinates, or placing roads/utilities between surface and orbital facilities requires constructor-specific transform knowledge. A single town plan cannot safely assume all authored coordinates share the same frame.

**Repair:** specify named coordinate frames and transform ownership: planetary body-fixed, local ENU/site, facility-local, room-local, vehicle-local and world-space. Every constructor should declare its parent frame and expose reversible transforms; surveyed coordinates and route geometry must use the same transform service.

Sources: Haven settlement `surfaceFrame()`, lines 9210–9275; maritime placement, lines 10685–10716; Solar Commons roots, lines 11335–11338; orbital station placement, lines 11321–11331.

---

## 12. Updated constructor coverage and remaining audit scope

The additional source pass now confirms that the location problem is broader than the Haven storefront placeholders:

- Haven's intended promenade is disabled, and shop collision metadata needs a direct runtime verification.
- Solar Commons has useful logical identity for its biosphere and residents, but lacks a complete station/facility parent hierarchy.
- The older orbital station and Last Stop have detailed geometry and interactions but lack corresponding logical parent facility publication in their traced constructors.
- L'Astrolabe and Quai de Haven have physical profiles but no matching logical facility publication in the traced maritime constructor.
- Surface, maritime and orbital locations use different transform conventions that must be normalized by a named coordinate-frame contract.

The next source pass should continue with Luna construction and support surfaces, the railway/bridge/train/launch-cradle constructor chain, the rest of Haven's district and building geometry, and disposal/ownership of materials, geometries, textures and dynamic entities. These findings are source-level only; the v0.6.177 live spatial survey and runtime collision/access checks are still required.

**Runtime changes:** none. **Release status:** no new runtime release authorized.


## 13. Luna, railway and resource-lifecycle source findings (v0.6.177)

### LUNA-001 — Luna's terrain is rendered but is not explicitly registered as a walkable or collidable surface (P1, confirmed in constructor)

**SOURCE VERIFIED**

`createMoon()` builds a displaced spherical terrain mesh from `moonTerrainProfile()`, marks it only with `krTerrainMesh=true`, and adds it to `moonWorld`. The constructor does not tag the terrain mesh with a `krWalkableSurface` ID, register it through the walkable-surface service, add a `krSolidCollider` role, or publish it as a One World terrain entity. The landing beacon is also a visual-only group. The rover is reparented to `moonWorld`, but this constructor does not itself establish a Luna terrain support/collision contract for the rover or player.

**Consequence:** the presence of a rendered lunar surface and a landing marker does not establish that the general actor-support, collision, terrain-query and world-identity systems treat Luna as a fully registered physical environment. This is especially important before adding lunar settlements or facilities.

**Repair:** give each planetary terrain body an explicit terrain-surface registration contract, including stable body/terrain IDs, support sampling, collision representation, actor body-frame context and lifecycle. Validate player and rover grounding on slopes, crater floors/rims, seams and body transitions before treating Luna as construction-ready.

Source: `createMoon()`, lines 11907–11957; `moonTerrainProfile()`, lines 7961–7983.

### LUNA-002 — Luna's named crater catalogue is descriptive metadata, not surveyed or constructed crater infrastructure (P2, confirmed)

**SOURCE VERIFIED**

The lunar terrain feature catalogue creates six stable crater records from the same six authored direction/radius tuples used by `moonTerrainProfile()`. The records include names, center directions, approximate radii and influence radii, but they are derived descriptors. They do not create separate crater scene entities, surveyed boundary geometry, access routes, or construction sites.

**Consequence:** named crater identities are useful for geographic description and future site selection, but should not be presented as surveyed landing zones, parcels or fully modeled landmarks.

**Repair:** retain the deterministic feature catalogue as the geographic naming layer. Add survey evidence, measured boundaries, slope/roughness/visibility/access analysis and explicit site records before assigning lunar facilities or routes.

Source: `terrainFeatureCatalogue()`, lines 8066–8120; lunar profile at lines 7961–7983.

### RAIL-001 — the railway's land track, sleepers and station structures do not receive a complete component-level physical collision contract (P1, confirmed source metadata gap; runtime behavior needs verification)

**SOURCE VERIFIED**

The equatorial land track is generated as TubeGeometry rails and shared sleeper boxes. These track objects are not tagged with `krSolidCollider` in the traced builder. The station helper creates platform and station buildings from generic mesh/box helpers that likewise do not set solid-collider metadata. Platforms and selected bridge/carriage floors are registered as walkable support surfaces, and station parent groups are registered as logical entities, but these are distinct services and do not prove that walls, track obstacles, edge barriers or train components block movement correctly.

**Consequence:** the railway has route geometry, support surfaces and logical station records, but its collision behavior is not described by an explicit per-component role contract. Players may be supported on selected floors without the expected collision boundaries around the station or railway assets.

**Repair:** define rail, sleeper, ballast, platform, edge, barrier, wall, glazing, vehicle and decorative roles. Register collision and support separately but atomically. Acceptance tests must cover walking across platforms, falling from platform edges, crossing tracks, carriage boarding, train passage and collision against station buildings.

Sources: `buildTrack()`, lines 14329–14371; `buildWaterBridges()`, lines 14373–14428; `addStationBuilding()` and `buildStations()`, lines 14848–14905; `addWalkableSurface()`, lines 14210–14235.

### RAIL-002 — railway station specializations are metadata labels, not completed station services or bespoke buildings (P2, confirmed)

**SOURCE VERIFIED**

The twelve station records are created from a fixed array of names and specialization strings. Each station receives a platform, two simple block-based building shells, a sign label and a logical station entity. Freight delivery uses specialization-string matching to apply a small category bonus. The constructor does not create a distinct room/service graph, individual building entities, parcel/access records, inventories or dedicated station service implementations for those named specializations.

**Consequence:** the stations are valid route stops and basic freight endpoints, but names such as Cattle Cross, Salt Flats and Blackwater should not be interpreted as fully realized ranch markets, chemical works or spaceports. This distinction matters when designing the overall town and deciding which services are actually available.

**Repair:** preserve station IDs and route positions as infrastructure anchors. Model each station as a site with parcels, individually addressable buildings, rooms, doors, access routes, inventories and service contracts. Keep the specialization as a design brief, not as proof of implemented service behavior.

Sources: `stationTypes`, lines 14861–14874; `buildStations()`, lines 14876–14905; `deliverFreight()`, lines 15338–15349.

### RAIL-003 — train launch cradle and carried spacecraft exist visually, but the flight handoff remains unwired in the runtime initializer (P1, confirmed)

**SOURCE VERIFIED**

The launch carriage creates and registers a carried spacecraft, records the launch-car relationship and exposes `launchCraft()`. That function returns `FLIGHT_HANDOFF_NOT_WIRED` whenever `onLaunchCraft` is not supplied. The runtime's `installHavenEquatorialFrontier({...})` initializer supplies the planet radius, support registration, player-position/on-foot adapters and freight load/unload adapters, but does not supply `onLaunchCraft`. Therefore the currently wired runtime cannot complete the launch-car-to-Space-RV flight-state handoff through this API.

**Consequence:** the cradle is a visual and registry representation, not a functioning launch path. It must not be counted as operational spacecraft launch gameplay.

**Repair:** define a transactional handoff contract that validates player/vehicle state, transfers or reuses the craft's canonical flight identity, updates occupancy and active-body state, detaches it safely from the moving carriage, and rolls back if the flight controller rejects the transition. Add a live acceptance test that launches, flies, lands and returns without duplicate craft or stale carriage references.

Sources: `installHavenEquatorialFrontier()` dependency contract, lines 14121–14132; `launchCraft()`, lines 15359–15368; runtime initializer, lines 15590–15614.

### RAIL-004 — train and carriage identity is published, but logical parent relationships are incomplete for the moving consist (P2, confirmed)

**SOURCE VERIFIED**

The frontier registers the locomotive, tender, passenger/freight/security/launch carriages, carried spacecraft and NPCs as individual session entities. The Three.js hierarchy attaches these objects to the frontier root or carriage groups, but the registration helper does not assign logical `parentId` values. Thus the moving visual hierarchy and the One World entity graph are not guaranteed to express the same train → carriage → room/component → passenger/craft structure.

**Consequence:** queries can find individual entities by ID, but cannot reliably traverse the consist as a logical owned/contained facility or determine which train/carriage a passenger, carried craft or service belongs to from the One World parent graph.

**Repair:** add stable parent IDs and containment/occupancy relationships for train, carriage, interior/roof, gangway, passenger, cargo manifest and carried craft. Distinguish physical containment from current occupancy and movement attachment.

Sources: frontier `register()`, lines 14193–14207; `buildConsist()`, lines 15188–15231; `buildLaunchCar()`, lines 15119–15163; `makePerson()`, lines 14908–14953.

### MAR-004 — bridge passage proximity is a point-distance heuristic, not a swept-vessel corridor check (P1, confirmed)

**SOURCE VERIFIED**

`updateVesselBridgeProximity()` compares the vessel's supplied world-position point with each bridge's support/group center. It starts a passage when the nearest bridge center is within 28 units and completes an active passage when the point is more than 34 units from the bridge center. Vessel height and beam are checked against configured limits, but the code does not use the vessel's oriented hull, velocity, swept path, bridge opening polygon, current, or a corridor-clearance volume to establish that the vessel has physically entered or cleared the span.

**Consequence:** a point near the bridge can trigger passage state even if the hull is not aligned with the navigation corridor; conversely, a long vessel may still overlap the span after its reference point has crossed the completion threshold.

**Repair:** represent each bridge's navigation corridor in its local frame and test the vessel's oriented hull/swept volume against approach, opening and clearance regions. Keep passage state locked until the complete hull is outside the corridor. Test both travel directions and edge cases with long/wide vessels.

Source: `updateVesselBridgeProximity()`, lines 14628–14664; `requestBridgePassage()`, lines 14590–14625.

### RES-001 — GLB/model disposal releases geometry and materials but does not explicitly release material textures (P1, confirmed)

**SOURCE VERIFIED**

`disposeModularModelObject()` traverses an imported model and disposes each geometry and material, but does not inspect or dispose texture-valued material properties such as `map`, `normalMap`, `roughnessMap`, `metalnessMap`, `emissiveMap`, `aoMap`, or environment textures. The workshop preview/apply/remove flow delegates to this function. The global runtime teardown likewise disposes scene geometries and materials but does not explicitly dispose material textures.

**Consequence:** imported GLB textures and other texture resources may remain allocated after a preview is replaced, a model is removed, or the runtime is destroyed. Material disposal alone does not release the texture resources referenced by that material.

**Repair:** establish explicit resource ownership with deduplicated geometry/material/texture sets. Dispose only resources owned by the model/runtime, include texture-valued material properties and render targets, and avoid releasing shared resources while another live object still references them. Test repeated import → preview → replace → remove → destroy cycles while observing renderer memory/resource counts.

Sources: `disposeModularModelObject()`, lines 6716–6729; `disposeWorkshopObject()`, lines 11068–11072; runtime `destroy()`, lines 19022–19060.

### RES-002 — runtime teardown traverses and disposes the entire scene graph, making ownership boundaries implicit (P1, confirmed)

**SOURCE VERIFIED**

The runtime's `destroy()` method traverses the complete `scene` and disposes every object's geometry and material, rather than traversing only resources created and owned by the KEPLER REACH runtime. It also disposes selected objects earlier in teardown (including modular model instances and explorer targets/beams), so shared references can be disposed more than once. The scene-wide sweep does not use deduplicated ownership sets and does not release textures explicitly.

**Consequence:** teardown correctness depends on the assumption that the runtime exclusively owns every resource attached to its private scene and that duplicate disposal is harmless. That assumption is fragile as the code grows to include shared assets, plugins, external integrations and dynamically constructed locations. It also makes it difficult to prove that all resources are released exactly once.

**Repair:** give each subsystem a resource scope/ledger and explicit ownership or reference-counted sharing. Teardown should dispose only resources owned by that scope, deduplicate each resource type, remove logical entities/support/colliders first, then detach scene roots and dispose geometry/material/texture/render-target resources in dependency order.

Sources: runtime `destroy()`, lines 18987–19064; modular model disposal, lines 6716–6729.

---

## 14. Updated audit status and next dependencies

This pass adds source traces for Luna terrain registration, lunar feature semantics, railway collision-role gaps, station specialization limits, the unwired launch cradle, moving-consist parent identity, maritime bridge passage geometry and model/runtime resource ownership.

The findings reinforce several cross-cutting architecture requirements:

1. **Body-aware terrain and support:** Haven and Luna must use explicit body/frame context and registered terrain support rather than relying on rendered meshes or one globally active surface.
2. **One physical-role contract:** support, solid collision, terrain collision, navigation clearance and decorative rendering are separate roles and must be registered/verified separately.
3. **Logical containment:** facility, train, carriage, building, room, actor and carried-craft parentage must be represented in One World as well as in Three.js.
4. **Transactional lifecycle:** construction, launch handoff, movement between bodies and teardown must register/unregister all affected systems atomically with rollback.
5. **Resource ownership:** geometries, materials, textures and render targets need explicit ownership and deduplicated disposal.
6. **Evidence-driven acceptance:** current source traces do not establish live browser correctness. Luna grounding, railway boarding/collision, vessel bridge clearance, launch handoff and repeated model teardown need runtime tests.

**Runtime changes:** none. **Release status:** no new runtime release authorized. The audit remains partial and the v0.6.177 live spatial survey is still outstanding.


### LUNA-003 — lunar crater-rim strength is dropped before downstream terrain feature classification (P2, confirmed)

**SOURCE VERIFIED**

`moonTerrainProfile()` calculates a local `rim` contribution while evaluating crater rims and uses it to choose the returned `landform`, but the returned sample object omits the `rim` property. `terrainFeatureDescriptor()` later reads `sample.rim` to calculate crater-rim strength. Because the property is absent, the descriptor normalizes it to zero, so its `crater-rim` feature class cannot be selected from the authoritative lunar profile even where the local profile classified the sample as a crater rim.

**Consequence:** two terrain classification paths disagree: `moonTerrainProfile().landform` can report `crater-rim`, while the downstream feature descriptor sees no rim strength and may classify the same location as a plain or rolling plain. Any lunar region summaries or consumers of the feature descriptor inherit that loss of information.

**Repair:** return the computed `rim` field in the lunar terrain sample and add consistency tests that compare profile landform, feature descriptor class/strength and named crater influence at crater centers, rims and surrounding plains.

Sources: `moonTerrainProfile()`, lines 7961–7983; `terrainFeatureDescriptor()`, lines 7993–8011.


### MAR-005 — vessel passage completion is based on vessel-center distance, not hull clearance (P1, confirmed)

**SOURCE VERIFIED**

`updateVesselBridgeProximity()` obtains the bridge reference center and measures `worldPosition.distanceTo(activeCenter)`. An active passage remains open while this center distance is at most 34 units; once it exceeds 34, the function completes the passage and may automatically close the movable bridge. The input contract contains vessel ID, world-space center position, air-draft and beam, but no vessel length, heading/orientation, hull footprint, swept path or clearance envelope. The initial bridge approach likewise chooses the nearest bridge by center distance and starts a request at 28 units.

**Consequence:** for a long or rotated vessel, its center can pass the 34-unit completion threshold while part of its hull is still within the bridge span or its moving-deck envelope. The current code therefore implements a center-proximity state machine, not proof that the entire vessel has cleared the bridge. The existing limitation text correctly acknowledges that swept-hull collision is unimplemented.

**Repair:** define a vessel physical profile (length, beam, draft/air-draft, local hull bounds and transform), transform its oriented hull into the bridge/channel frame, and test the full hull against the bridge swept volume and channel corridor. Passage completion must be based on the trailing hull clearing a defined safety margin, not the vessel origin/center. Include long, short, oblique and reverse-direction passage cases, plus interrupted movement and stale-passage recovery.

Sources: `updateVesselBridgeProximity()`, lines 14630–14668; `requestBridgePassage()`, lines 14599–14628; `observe()` limitations, lines 15388–15394.

### PHYS-010 — removing a parent world entity does not reconcile registered descendants (P1, confirmed)

**SOURCE VERIFIED**

`registerWorldEntity()` accepts an optional `parentId`, and `syncWorldEntity()` may infer a direct parent ID when the Three.js parent is itself registered. However, `removeWorldEntity(id)` removes only the selected ID from `worldEntities`, removes that object's own physics/support/collider registrations, and deletes the selected registry record. It does not find descendants whose `parentId` points to the removed entity, cascade removal, reparent them, or mark their relationship invalid.

**Consequence:** removing a facility, train, carriage or other logical parent can leave active child records whose `parentId` refers to a missing entity. Their Object3D children may also remain attached to a detached render root, and child physics/support registrations can outlive the intended parent lifecycle. The current removal API is therefore a per-record unregister operation, not a hierarchy-aware destruction transaction.

**Repair:** make hierarchy semantics explicit: choose cascade, reject-if-children, or deliberate reparent policies per entity kind. Add a preflight dependency graph, remove descendants in reverse dependency order, unregister every child collider/support/navigation/body record, and commit only after all operations succeed; otherwise roll back. Add tests for parent removal with nested buildings/rooms, train/carriage/passenger and facility/vehicle relationships, including repeated removal and partial failure.

Sources: `registerWorldEntity()`, lines 388–425; `syncWorldEntity()`, lines 426–456; `removeWorldEntity()`, lines 612–660.

### RAIL-005 — passenger movement is carriage-local animation, not passenger transport scheduling (P2, confirmed)

**SOURCE VERIFIED**

The train update loop advances the consist and performs bounded movement for registered passenger actors. `updateTrainPassengerActors()` only moves an actor when it remains a direct child of its assigned carriage; its movement is constrained to that carriage's local bounds. The station service pauses the train for a fixed dwell interval when the passenger-car platform alignment reaches a station. The railway's own observation/limitations state that ticketing, timed passenger manifests, autonomous NPC boarding/disembarking and cross-carriage gangway navigation are not implemented.

**Consequence:** the train has meaningful physical traversal and passenger animation, but no end-to-end passenger transport model: station dwell does not cause passenger arrival/departure, passenger destinations do not influence stops, and NPCs do not autonomously traverse gangways or station access. The visual presence of passengers must not be mistaken for a functioning passenger service.

**Repair:** retain the existing moving-support and walkable-deck mechanics, then add a passenger service layer with origin/destination manifests, station dwell events, door/access state, capacity and seat/standing occupancy, gangway traversal, boarding/disembarking tasks, and failure/recovery states. Keep passenger AI separate from the train's geometric motion controller.

Sources: `updateTrainPassengerActors()`, lines 15240–15265; `advanceTrainAtStations()`, lines 15267–15290; `railwayStatus()` and `observe()` limitations, lines 15350–15394.

---

## 15. Current pass status

This continuation now includes additional source-verified lifecycle and transport findings: vessel passage completion does not prove full hull clearance; parent removal does not reconcile registered descendants; and train passenger animation is not an autonomous passenger transport service.

The next source-audit pass should prioritize (a) the complete physical-body registry and support-surface lifecycle, (b) the local-frame and body-frame conversion APIs, and (c) model/resource ownership across all load, clone, replace and destroy paths. After those traces, consolidate the architecture specification rather than continuing to accumulate isolated observations.

**Runtime changes:** none. **Release status:** no new runtime release. **Live survey:** v0.6.177 browser evidence remains outstanding.


### PHYS-011 — array-form world vectors are coerced without shape or finite-value validation (P2, confirmed)

**SOURCE VERIFIED**

The shared `worldVector()` helper accepts an array by returning `v.slice(0,3).map(Number)`. Unlike its object-vector branch, this path does not require exactly three components and does not verify that the converted values are finite. An empty, short, oversized or non-numeric array can therefore be returned as a purported world vector. `registerWorldEntity()` uses this helper for `localPosition`, and other services use it as a shared normalization boundary before applying their own, inconsistent validation.

**Consequence:** world-entity records and any caller that assumes `worldVector()` guarantees a finite XYZ triple can retain malformed spatial data. This undermines the stable coordinate contract and can produce invalid snapshots or downstream transform calculations.

**Repair:** split parsing from validation: require exactly three finite numeric components for positions/directions, explicitly distinguish nullable/optional vectors, and reject malformed values before mutating any registry. Apply the same validators to world transforms, local positions, actor movement, gravity fields, support profiles and route inputs. Add tests for empty arrays, short/long arrays, numeric strings, NaN, positive/negative Infinity and valid Vector3 inputs.

Sources: `worldVector()`, lines 380–387; `registerWorldEntity()`, lines 388–425.


### PHYS-012 — terrain support is selected from one global active body, not the querying actor's body frame (P1, confirmed)

**SOURCE VERIFIED**

`ActorSupportQueryService.sampleSurface(worldPosition)` selects `moonWorld`/Moon radius/`moonTerrainProfile` only when the global `activeSurfaceBody === "moon"`; otherwise it selects Haven. The method receives only a world position, not an actor, body ID, gravity-field ID or explicit surface frame. `sampleFootSupport()` calls this global selector before raycasting the shared `walkableSurfaces` array. `evaluateActorPhysics()` accepts an actor Object3D and derives its position/orientation, but forwards no body context into `sampleFootSupport()`. The shared support-surface registration also records generic `support-surface` identity/tags without a required celestial-body/frame association.

**Consequence:** the built-in player can switch the global selector correctly during ordinary Haven/Luna transitions, but a second actor or external controller querying support on a different body from the player can sample the wrong analytical terrain. The same global state can make a diagnostic or concurrent actor query dependent on whichever body the player most recently selected. This is an architectural multi-body correctness defect even if current gameplay rarely places independent actors on both bodies simultaneously.

**Repair:** resolve body context from an explicit actor/world-frame binding (or nearest authoritative gravity/body frame), pass it through observation and movement to terrain sampling, and associate registered support surfaces with a body/frame ID. Reject ambiguous support candidates across incompatible frames. Add simultaneous Haven/Luna actor tests while the player changes bodies, including moving parent transforms and surface normals.

Sources: `ActorSupportQueryService.sampleSurface()` and `sampleFootSupport()`, lines 4434–4560; `WorldService.evaluateActorPhysics()`, lines 500–590; `registerWalkableSurface()`, lines 12100–12112.

### PHYS-013 — world-transform validation silently truncates oversized arrays and coerces numeric strings (P2, confirmed)

**SOURCE VERIFIED**

`worldFiniteArray(value,length,label)` copies array input using `slice(0,length)` and then checks the truncated array. As a result, a position array with four or more entries is accepted as a three-component position, and a quaternion array with five or more entries is accepted as a four-component quaternion. The validator also applies `Number(v)` before the finite check, so numeric strings are accepted despite the contract describing finite numbers. Object-form values are assembled from x/y/z/w and receive the same coercion.

**Consequence:** malformed caller payloads can be silently normalized instead of rejected at the transform boundary. This makes integration errors harder to detect and differs from the strict finite-three-vector check used by movement resolution.

**Repair:** require exact input length before conversion, decide explicitly whether numeric strings are supported, and use one shared strict vector/quaternion validator across registration, snapshots, transform mutation, navigation and physics. Test extra/missing components, strings, booleans, nulls, NaN and infinities.

Sources: `worldFiniteArray()` and `setWorldEntityTransform()`, lines 612–639.

### RES-003 — modular GLTF disposal omits texture resources and does not account for shared references (P1, confirmed)

**SOURCE VERIFIED**

`disposeModularModelObject()` traverses the model and disposes each geometry and material, but never inspects material texture-valued properties (including maps and emissive/normal/roughness/metalness maps). It has no resource ownership or reference-count contract. The same function is used by the local model workshop. Separately, runtime `destroy()` traverses the entire scene and disposes geometries/materials again, without deduplicated resource sets or texture disposal. Some subsystems also perform their own geometry/material disposal before the global teardown.

**Consequence:** GPU texture resources can survive model replacement/disposal, while shared geometry/material resources can receive repeated disposal calls from nested subsystem and runtime cleanup. Conversely, blindly adding texture traversal without ownership tracking could dispose a texture still shared by another live model. The required fix is explicit ownership, not merely adding `texture.dispose()` to every traversal.

**Repair:** introduce a resource ledger that tracks owned geometries, materials, textures and render targets with reference counts or explicit shared-resource handles. Model load/clone/replace operations must declare ownership; failed loads must roll back only newly acquired resources; disposal must release each resource when its last owner is gone. Runtime teardown should dispose only resources owned by the runtime and assert that no owned references remain. Add repeated load/replace/clone/dispose tests with shared materials and textures, plus renderer memory trend checks in a real browser.

Sources: `disposeModularModelObject()`, lines 6716–6730; `disposeWorkshopObject()`, lines 11068–11072; frontier disposal, lines 15400–15420; runtime `destroy()`, lines 18990–19055.

### 16. Updated source-audit status

This pass confirms the multi-body actor-support context gap, permissive transform-array validation, and missing GLTF texture/reference ownership. Together with PHYS-010, these findings show that identity, coordinate frame, support, and resource lifecycle cannot be implemented as separate building-specific patches: they need one explicit lifecycle/ownership contract.

**Remaining before architecture freeze:** inspect all coordinate conversion call sites and body-local frames (including orbital, station, vehicle and interior contexts); finish the resource loader/clone/replace path; inspect current tests and CI definitions; then write the consolidated architecture and implementation dependency order. The v0.6.177 live spatial survey is still required to validate actual runtime placement and physical interactions.

**Runtime changes:** none. **Release status:** no new runtime release. **Live survey:** not yet captured.


### TEST-009 — the dedicated SpaceTool test script still references a nonexistent preflight test (P2, confirmed on current main)

**SOURCE VERIFIED**

The current `package.json` defines `test:spacetool` with an explicit list of ten test files, including `tests/spacetool-capture-preflight.test.cjs`. The current `tests/` directory contains 20 test files, but that exact preflight file is absent (the GitHub Contents API returns 404 for the path and the directory listing does not include it). The regular `npm test` script is `node --test`, so this missing path does not prevent Node's default test discovery; it does make the dedicated `npm run test:spacetool` command fail when Node is asked to load the nonexistent explicit path.

**Repair:** either add the intended preflight test or remove the stale path from the script. Add a CI step for `npm run test:spacetool` so this class of drift cannot remain hidden behind the default test command. Keep the default test suite and dedicated tool suite distinct if their purposes differ.

Sources: `package.json` scripts; current `tests/` directory listing (20 files); `.github/workflows/verify-release.yml` currently runs only `npm test`.

### TEST-010 — coordinate and navigation tests exercise historical runtime snapshots rather than the current baseline (P2, confirmed)

**SOURCE VERIFIED**

`tests/haven-coordinate-model.test.cjs` loads and extracts the coordinate model from `v0.6.163`; `tests/haven-navigation-spatial.test.cjs` loads the navigation/spatial model from `v0.6.173`. The current baseline is v0.6.177. These tests provide useful regression coverage for the pure models as they existed in those historical releases, but they do not execute the current release's corresponding implementation. The current release-integrity test validates release path/header/syntax and selected API markers; it does not substitute for executing current coordinate, navigation, actor-support or collision behavior.

**Repair:** move pure coordinate/navigation contracts into independently testable source modules or extract them from the current canonical release in tests. Add current-release tests for body alias normalization, polar/dateline cases, transforms under translated/rotated body roots, actor-specific body support, support registration/removal, and route clearance semantics. Historical release preservation tests should remain separate from current-behavior tests.

Sources: `tests/haven-coordinate-model.test.cjs`; `tests/haven-navigation-spatial.test.cjs`; `tests/release-integrity.test.cjs`; `package.json`.

---

## 17. Pass completion and remaining blockers

The current source-audit continuation now covers the main transport/lifecycle, physics/support, coordinate validation, asset disposal and test-script/version-drift findings. The coordinate model itself is internally consistent for the declared spherical body-local axes and has explicit pole handling; however, its live integration still needs current-release coverage and the facility/site placement frame remains a local tangent approximation rather than a survey-grade ENU/parcel frame.

**Next audit action:** reconcile the current architecture document against all findings and record the construction transaction, hierarchy-removal policy, actor/body-frame support contract, strict transform validation and reference-counted resource ownership as mandatory requirements. Then finish the live spatial survey workflow review and define the exact v0.6.177 capture request/evidence package.

**No gameplay code has been changed. No new runtime release has been created.**


## Live capture workflow investigation — 2026-12-12 (Run #11)

The operator completed the browser-native six-viewpoint calibration for runtime v0.6.177. The validated calibration archive is `docs/reports/spatial/calibrations/haven-camera-calibration-2026-12-12/camera-presets.json`, with six operator-approved world-space poses and screenshot hashes. The subsequent manually dispatched workflow run #11 (GitHub Actions run ID `48954242694`) failed before report validation or repository commit. Its diagnostic artifact contains historical reports from v0.6.174/v0.6.175 and the current calibration bundle; it does not contain a newly accepted v0.6.177 spatial report.

### CAP-001 — Manual live-capture workflow invokes the legacy single-shot runner

`.github/workflows/spacetool-live-capture.yml` invokes `node tools/spacetool/capture-runner.cjs`, not `tools/spacetool/campaign-runner.cjs`. The workflow exposes `viewpoint_id` and `capture_campaign`, but the legacy runner does not load `camera-presets.json`, does not call `KeplerReach.cameraNavigation.navigate()`, and does not move the camera to the selected calibrated pose. The viewpoint selection is metadata attached to the report; the campaign ID is used only by duplicate-pose preflight. Therefore the workflow does not execute the six-viewpoint calibrated campaign described in `docs/spacetool/LIVE_INTEGRATION_AND_CAMPAIGN.md`.

### CAP-002 — Legacy runner has no camera-settling phase

`capture-runner.cjs` obtains one initial report, immediately takes a screenshot, then obtains one post-screenshot report. It compares only those two poses against strict limits of 0.1 m and 0.5 degrees. It does not wait for repeated stable samples before screenshot capture, and it has no retry/recovery loop. Run #11 failed with a measured bracket delta of 524.43827 m and 33.1939 degrees. This is a capture-camera stability failure; it is not evidence of a game-runtime or world-geometry failure. The screenshot interval is explicitly non-atomic, so bracketing remains a race-sensitive check.

### CAP-003 — Calibrated campaign implementation exists but is not wired to a dispatch workflow

`campaign-runner.cjs` and `playwright-bridge-adapter.cjs` implement the intended route: load and validate the approved calibration, open one v0.6.177 room session, navigate the actual camera to each preset using `KeplerReach.cameraNavigation.navigate()`, verify the measured pose and landmark frustum inclusion, then inspect and capture each viewpoint. However, the repository's current workflow directory has no dedicated campaign workflow; the only manual live-capture workflow still invokes the legacy single-shot runner. The campaign adapter requires `SPACETOOL_CAMERA_PRESETS`; optional authentication is supplied as a Playwright storage-state file path, while the legacy workflow currently exposes a base64 storage-state secret to the older runner. These integration differences must be addressed before dispatching the campaign from GitHub Actions.

### Corrective direction

Do not ask the operator to repeat the six-viewpoint calibration. Preserve the immutable calibration archive. Treat Run #11 as a failed legacy-runner diagnostic, not as a failed calibration. The next capture-tooling change should wire a dedicated workflow to the calibrated `spacetool:campaign` path, safely materialize any configured storage-state secret into a temporary file outside the repository, set the exact calibration preset path, and archive the campaign manifest/reports/screenshots only after report validation. Before relying on it, add tests for workflow/runner alignment, pose navigation, stability polling or bounded retry behavior, cleanup on failure, and preservation of incomplete campaign state. Keep the legacy one-shot runner clearly labeled as an uncalibrated diagnostic path or remove its misleading guided-campaign inputs.

No game runtime code was changed by this investigation. No new release was created. The v0.6.177 calibration remains valid and immutable; a complete live spatial campaign is still pending.


### Capture workflow remediation status — 2026-12-12

The capture findings above have now been acted on in tooling (not game runtime):

- The production campaign adapter now reuses the existing narrowly scoped CyTube permission handler, which accepts only the exact room-script permission prompt and records the remembered-choice result. This reuses the operator-authorized behavior already present in the legacy runner.
- `.github/workflows/spacetool-live-capture.yml` has been converted from the legacy one-shot capture workflow into the calibrated six-viewpoint campaign workflow. It invokes `npm run spacetool:campaign`, points to the immutable v0.6.177 calibration archive, supports optional Playwright storage-state secret materialization into a mode-0600 temporary file, and preserves partial campaign manifests/reports/screenshots after failure for resumable recovery.
- The campaign workflow uses one stable campaign ID by default, the exact target room URL, and the approved preset archive. It runs headless Chromium with SwiftShader, waits for the v0.6.177 camera-navigation API, moves to each calibrated pose, verifies measured pose/framing, then brackets screenshot capture with pose samples.
- The legacy `npm run spacetool:capture` runner remains available as a single-shot diagnostic and retains its original no-settling behavior. It is no longer the default GitHub live-capture workflow; do not use it to satisfy the six-viewpoint campaign requirement.
- The runbook now distinguishes completed calibration from the still-pending end-to-end campaign. No new spatial report is claimed yet.

The adapter change passed the regular release verification workflow (#607), and the campaign workflow commit passed regular release verification (#608). The workflow itself has not yet been dispatched against the live room; its first real run remains the acceptance test. Capture findings CAP-001 and CAP-003 are therefore remediated in source/workflow wiring but await live verification. CAP-002 remains an issue for the legacy single-shot diagnostic path only; the calibrated campaign avoids the uncontrolled initial camera by navigating to and holding each approved pose before capture.


### CAP-004 — Campaign screenshot path ignored the established timeout policy (P2, confirmed and corrected)

The first calibrated six-viewpoint campaign run (#13, workflow run `48955312317`) completed three captures and paused at `railway-corridor`. The failure was `page.screenshot: Timeout 30000ms exceeded`, after Playwright had disabled CSS animations and loaded fonts. All three completed captures passed pose stability and calibrated framing checks. This was not a camera-drift rejection.

Source inspection found that `capture-runner.cjs` already exports `screenshotTimeoutMs()` (90-second default, bounded to 30–180 seconds), but `playwright-bridge-adapter.cjs` called `page.screenshot()` without passing a timeout. The workflow therefore inherited Playwright's 30-second default despite the documented longer screenshot policy.

**Correction:** the adapter now passes `screenshotTimeoutMs(process.env.SPACETOOL_SCREENSHOT_TIMEOUT_MS)`; the GitHub workflow sets `SPACETOOL_SCREENSHOT_TIMEOUT_MS=120000`. A mocked-adapter test asserts that the configured timeout reaches Playwright. The campaign is resumable using the same ID: three hash-verified captures are retained, and only failed/pending viewpoints are recaptured.

### CAP-005 — First live v0.6.177 campaign confirms partial inventory and placement candidates (P2, partial live evidence)

The first campaign archived valid v0.6.177 reports/screenshots for orbital overview, Haven approach and central settlement. See `docs/audits/HAVEN_LIVE_SPATIAL_AUDIT_2026-12-12.md` and manifest `docs/reports/spatial/campaigns/haven-six-viewpoints-2026-12-12.json`.

The three reports consistently enumerate 1,479 inspected objects, 2,003 active world entities, 846 railway entities, 22 spaceport entities, 90 settlement entities, 3 buildings, 402 registered solid colliders and 710 registered walkable surfaces. Their scene mesh inventory reports 5,755 meshes, 331,429 vertices and 351,908 triangles. The 1,479 inspected-object and 2,003 active-world-entity fields are not reconciled yet and must not be conflated.

All three reports show broad-phase AABB intersections between railway and spaceport (119–121 pairs) and settlement and railway (26–29 pairs). Examples include bridge deck/walkway segments against the L'Astrolabe spaceport root, and bridge segments against Sancho's Armory / Whizz's Dance House. These are placement/collision leads, not confirmed mesh penetrations: the report explicitly lacks oriented/triangle-level confirmation. Building-to-building AABBs show no overlap, with a nearest pair clearance of approximately 37.5–38.2 m.

Metadata explicitly marks Moon Man's Rx and Sancho's Armory as lacking walls, floor and interior (and doors/windows); Whizz's Dance House lacks doors/windows. These confirm incomplete building feature declarations, not a complete visual interior survey. Keep bespoke building construction behind the agreed district/site architecture stage.

The three reports remain `ISSUES_FOUND`, with 153–156 errors, six warnings and 521 informational unclassified-entity records. Each report sets `coverage.complete=false`, `registeredInventoryOnly=true` and `meshLevelConfirmation=false`. Three of six viewpoints are captured; railway corridor, spaceport interface and terrain perimeter remain outstanding. Do not mark the live survey complete.

The report-level error counts include broad-phase overlap findings and explicit missing-building-feature metadata. Informational unclassified fauna/support-surface entities are classification work, not 521 confirmed physical defects.



### CAP-006 — Six-viewpoint v0.6.177 campaign completed (P2 evidence milestone, accepted with explicit scope limits)

The resumed calibrated campaign `haven-six-viewpoints-2026-12-12` completed in GitHub Actions run `48956557214` on source commit `b528ae46ed1589db84058d0231309035d2425756`. The campaign manifest reports `status: COMPLETE`; the coverage audit reports `PASS`: six required viewpoints, six captures, six measured distinct poses, zero duplicate pose pairs, zero unassigned/overridden captures, six source reports inspected, zero campaign failures and zero campaign warnings. The original three successful captures were hash-verified and retained; the corrected Playwright screenshot timeout allowed the railway, spaceport and terrain viewpoints to complete.

All six reports are for runtime v0.6.177. Each has stable before/after camera samples. The final report's capture preflight records unique pose deltas against all five other views. The manifest and six screenshot SHA-256 hashes are documented in `docs/audits/HAVEN_LIVE_SPATIAL_AUDIT_2026-12-12.md`.

**Scope distinction:** campaign coverage PASS is not physical-environment acceptance. Each underlying report remains `ISSUES_FOUND`, with `coverage.complete: false`, `registeredInventoryOnly: true` and `meshLevelConfirmation: false`. The survey inspected 1,479 registered objects, while the active-world-entity count is 2,003; scope excludes unregistered scene objects. This discrepancy is unresolved.

Across the six reports, broad-phase AABB checks repeatedly find 114–121 railway/spaceport candidates and 25–29 settlement/railway candidates; building/building overlaps remain zero. The recurring candidate pairs involve Haven water-bridge deck/walkway/rail segments against the `L'Astrolabe` offshore-spaceport root, and bridge segments against settlement structures including Sancho's Armory. These require oriented/mesh-level confirmation and cannot be called confirmed penetrations.

The final terrain-perimeter report records 1,479 inspected registered objects, 2,003 active world entities, 846 railway, 22 spaceport, 90 settlement, 3 buildings, 402 solid colliders and 710 walkable surfaces. Its closest building pair is Sancho's Armory / Whizz's Dance House at 40.7766 m (AABB clearance). Building metadata explicitly marks Moon Man's Rx and Sancho's Armory as roof-only proxies without walls/floor/doors/windows/interior; Whizz's Dance House has walls/roof/floor/interior but no doors/windows and an open-front flag.

Operator-approved notes include "Stuck in two boundary layers" for the spaceport-interface view and "Towns underwater" for the terrain-perimeter view. These are investigation prompts, not independently verified diagnoses: camera framing verifies a focus point in the frustum but does not check occlusion or semantic identity.

The full six-viewpoint evidence and follow-up sequence are in `docs/audits/HAVEN_LIVE_SPATIAL_AUDIT_2026-12-12.md`. The physical site plan must address inventory reconciliation, bridge/spaceport clearances, settlement/railway interfaces, boundary-layer and terrain observations before bespoke buildings are implemented.
