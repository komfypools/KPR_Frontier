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
