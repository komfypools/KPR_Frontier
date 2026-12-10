# Phase 3 — Ocean Railway, Bridge and Maritime Clearance Design

**Target baseline:** KEPLER REACH v0.6.139  
**Branch:** `feature/one-world-train-integration`  
**Status:** Source audit and implementation design; no bridge code is claimed as implemented.  
**Authority rule:** One World, PhysicalBodyRegistryService, CollisionWorldService / PhysicalActorMovementService and SupportSurfaceService remain authoritative. This design adds no parallel world, collision or support registry.

## 1. Source facts established

### Planet and water reference

- Haven's configured planetary radius is 330 game units in the Frontier installer.
- The global ocean is rendered as a sphere at `CONFIG.planetRadius - 0.85`. It is explicitly marked `noCameraCollision`; it is a visual water surface, not a ship collision body.
- `HavenDEM` decodes embedded DEM and land-mask PNGs. Its authored elevation range is approximately -3091.306 m to +2040.617 m and its vertical scale is 1/120.
- The DEM land mask is authoritative for land/ocean classification when ready. Ocean gameplay elevation is deliberately compressed to 15% of scaled bathymetry and clamped at or below zero. Procedural micro-relief is then added.
- If DEM initialization fails, `HavenDEM.sample()` returns a fallback land sample. Therefore a bridge layout must not silently treat fallback terrain as authoritative ocean geography.
- The equatorial belt is a 720-segment mesh sampled at latitude offsets `±BELT_HALF_WIDTH/R`; the rails are separate closed Catmull-Rom curves sampled at `±TRACK_GAUGE/(2R)`. Both currently drape directly over `terrainProfile()`.
- The train's route distance is circumference-based, `2πR`, and `placeCar()` derives each vehicle's route pose from that distance.
- The train advances only after its current three-probe-per-car preflight succeeds. It does not yet consult bridge state, water clearance, or maritime occupancy.

### Consequence

The existing route is not a surveyed railway elevation profile. It is a terrain-following visual route. In ocean-classified areas the compressed negative bathymetry can put the belt and rails below the rendered global ocean shell. Bridge placement must therefore be derived from the actual ready DEM and route samples, not guessed from a hand-authored list of theta values or the appearance of the terrain mesh.

## 2. Required route survey before geometry

At Frontier initialization, after `HavenDEM.init()` has completed, sample the *actual two rail centerlines* and the consist centerline around the full route.

For each angular sample:

1. Evaluate `terrainProfile()` at both rail directions (not only the equator).
2. Record `land`, `elevation`, `landform`, and the corresponding world-space rail centerline radius.
3. Record ocean-shell radius `R - 0.85` and clearance from the proposed rail/bridge underside.
4. Detect contiguous ocean runs with wrap-around handling at the 0/2π seam.
5. Refine each land/ocean transition with bounded binary subdivision until endpoint error is below the route survey tolerance.
6. Merge tiny one- or two-sample classification islands only when a finer resample confirms they are DEM aliasing; never smooth away a real narrow channel.
7. Publish survey quality, DEM readiness, sample count, run endpoints, minimum depth and confidence to One World diagnostics.

A route survey must report `unavailable` if the DEM is not ready. In that state, the train should retain its existing safe behavior and no bridge locations should be fabricated.

## 3. Bridge topology

Use two explicit bridge classes:

### A. Fixed elevated trestle spans

Use where an ocean crossing does not require a navigable opening. The rail deck is held above the water reference with a conservative static underside clearance. Piers are placed only after bathymetry and span length are known. The deck, pier bodies, guard rails and service walkways are separate physical components with stable IDs.

### B. Bascule / drawbridge spans

Use only at selected navigable channels where a fixed trestle would obstruct larger vessels. A bridge is a stateful One World structure with these states:

- `CLOSED`: deck seated, track continuous, train passage potentially allowed.
- `WARNING`: request accepted, warning/approach phase; no new train may enter the protected block.
- `RAISING`: deck rotates about its hinge; train block remains locked.
- `OPEN`: navigable clearance available; rail collision geometry is retracted or transformed consistently.
- `LOWERING`: ship-clear check and interlock satisfied; bridge returns toward closed.
- `FAULT`: transition timed out, geometry/actuator invalid, or sensor state inconsistent; fail-safe is train-stop and no ship passage claim.

All transitions are bounded and observable. A command cannot directly set an arbitrary state. It requests a transition and the state machine validates preconditions.

## 4. Train / ship interlocking contract

The bridge controller must be the sole owner of a protected route block. Train and ship controllers request passage; neither edits bridge state directly.

**Train request:**
- Reject entry unless every bridge in the train's swept consist envelope is `CLOSED`, mechanically latched, and its rail geometry is confirmed aligned.
- When a bridge begins opening, stop the train before the protected approach marker. Do not rely only on the train's existing obstacle preflight; it checks solid obstructions but has no semantic bridge-state contract.
- Do not reopen a bridge until the full consist has cleared the block, including trailing rolling stock and a safety margin.
- If the train is already within the protected block, bridge opening is denied.

**Ship request:**
- Require a valid ship identity and a bounded occupancy reservation for the channel.
- Opening is denied while the train occupies or has reserved the protected block.
- The bridge remains open until the ship's full hull/height envelope clears the channel, not merely until its origin crosses a point.
- Closing is denied while the ship envelope intersects the bridge sweep or channel clearance volume.

**Failure policy:** stale leases, missing sensors, invalid transforms, collision-query exceptions and unknown occupancy all resolve to the safe state: stop train, hold bridge, and do not assert ship clearance.

## 5. Shared physical integration

Each bridge component is registered through the existing One World and physical-body lifecycle services. Stable identities should distinguish the bridge structure, deck, counterweight, piers, hinge assemblies, barriers and sensor volumes.

- Deck and pier geometry: solid collision bodies.
- Deck top and service walkways: walkable supports through the existing support service.
- Raised deck: its transformed collision body must match the visible deck; no stale closed-position collider may remain.
- Moving deck: use the existing moving-support lifecycle and actor carry behavior where applicable.
- Water: remains a separate environmental reference; it must not be registered as a walkable support.
- Ship hull collision and clearance: use the existing physical-body / collision pipeline. Do not use the camera-only ocean sphere as a substitute for ship physics.

A bridge is not complete if only its mesh animates. Visual deck pose, One World transform, physical collider, support surface, train block and maritime clearance must change atomically or fail closed.

## 6. NPC movement audit findings

The source contains two materially different NPC cases:

1. **Ambient terrestrial fauna:** the locomotion path computes steering intent, converts local positions to world positions, and calls `ActorPhysicsService.resolveStep()` before committing the new local anchor. This routes through the shared actor physics authority. The movement is collision-resolved, although the AI's terrain sampling and steering remain bespoke decision logic.
2. **Frontier train passengers / station residents:** passenger NPCs are registered in One World and parented to carriage groups; the reviewed code does not give these characters independent walking movement. Train dancers animate their upper bodies. Their parent transform carries them with the train, but this is not proof of independent NPC navigation or collision avoidance.

The next NPC milestone should be an audit of every actor update path, classifying each as (a) shared-resolver locomotion, (b) parented/passive attachment, (c) animation-only, or (d) direct transform movement. Any actor that independently changes world position must use the shared resolver. Parent-relative animation and support carry should not be mistaken for locomotion.

## 7. Performance and test strategy

Avoid adding a full-route DEM scan to every frame. Perform the survey once after DEM readiness, cache the result, and invalidate it only if the terrain source or route geometry changes.

The existing train preflight performs three resolver probes per rolling-stock item for each advancing update. Before adding bridge probes:
- instrument per-frame resolver calls and elapsed time;
- cache bridge/route-block lookups by route interval;
- query only bridges intersecting the consist's swept route interval;
- avoid duplicate bridge-deck probes when the train's normal hull probes already cover the same geometry;
- retain bounded substeps and collision checks at bridge transitions.

### Acceptance tests

1. DEM readiness gates the survey; failed DEM initialization produces no fabricated ocean runs.
2. Survey covers the full 0/2π route and correctly joins a run crossing the angular seam.
3. Every detected ocean run has refined endpoints and recorded clearance.
4. Fixed trestle deck, piers and supports have stable One World identities and physical-body registrations.
5. Walkers acquire and retain support on the deck and lose it at the edge.
6. Train cannot enter an open, raising, lowering or faulted bridge block.
7. Train cannot be released until the trailing consist clears the block.
8. Ship cannot reserve passage while the train owns the block.
9. Bridge cannot lower while a ship's clearance envelope intersects the channel.
10. Raising/lowering transforms visible deck, collider and support together.
11. Invalid bridge state, expired reservation or failed collision query fails closed.
12. Cleanup removes world entities, physical bodies, support registrations, route reservations and temporary collision geometry.
13. Performance instrumentation reports resolver calls and update cost with and without bridge blocks.
14. Existing v0.6.139 train, station and One World acceptance checks remain green.

No runtime acceptance result is claimed by this design document. Browser/WebGL/CyTube behavior and live ship traffic remain unverified until the game is run in its host environment.

## 8. Explicit implementation gates

Do not hard-code a bridge count or bridge angular coordinates before the DEM survey output is available. Do not claim larger-ship clearance until a representative ship hull/height envelope and a maritime movement path exist. Do not animate a bascule deck until collision and support transforms can be updated safely. The first implementation increment should be the cached route survey plus read-only diagnostics; fixed trestles follow only after the survey is reviewed. Bascule mechanics follow after the protected-block and ship occupancy contracts are testable.

## 9. Scope boundary

This phase does not include a full naval simulation, arbitrary ship traffic AI, railway signaling networks, switchyards, dispatch optimization, multiplayer synchronization, or a full navigation rewrite. It establishes reliable ocean-crossing geometry and safe shared-world interlocks first.
