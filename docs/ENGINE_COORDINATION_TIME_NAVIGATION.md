# KEPLER REACH — Engine Coordination, World Time, Astronomy, Navigation and Spatial Records

**Audit baseline:** `main` / `v0.6.150`  
**Audited source:** `v-0-6-XXX/KEPLER-REACH_v0.6.150.js`  
**Status:** code-grounded static audit and target architecture; browser/runtime behavior remains unverified unless explicitly stated below.

## 1. Purpose and non-negotiable design decisions

KEPLER REACH is intended to behave as one persistent, coherent universe. It is not a set of unrelated animations or client-local clocks.

The following decisions are established:

1. **One shared world timeline.** Every player sees the same Haven date/time, planetary positions, lighting, NPC schedule phase and world events at a given world timestamp, regardless of their real-world location or time zone.
2. **Persistent progression.** The calendar and astronomical state continue advancing while no player is online. Rejoining computes the current state; the client does not replay every missed render frame.
3. **Astronomy is derived from world time.** Rotation, orbit, axial orientation, seasons, solar direction and derived lighting must be functions of a shared timestamp plus stable body/system parameters. Animation is presentation, not the source of astronomical truth.
4. **Simulation and rendering are separate.** Rendering may run at the display refresh rate. Gameplay simulation uses explicit, bounded time steps or event/schedule boundaries. A slow frame must not change the amount of world time that has elapsed.
5. **One coordinate contract.** Geographic, body-local, parent-local, world-space and camera-space values must be labelled and converted explicitly. Persisted locations must not silently depend on a moving scene hierarchy.
6. **Reproducibility.** Pure calculations should accept explicit timestamps and inputs, enabling deterministic tests, replay, saved viewpoints and comparable screenshots.

### Proposed time scale — not yet approved as a final constant

The working proposal is a **six-hour Haven solar day**:

| Quantity | Proposed value |
|---|---:|
| Real elapsed time per Haven day | 6 hours |
| Haven days per 24 real hours | 4 |
| Game hours per real hour | 4 |
| Real time per game hour | 10 minutes |
| Real time per game minute | 10 seconds |

This is a design proposal, not a value to force into the current code until orbital relationships, schedule cadence, lighting and player experience have been checked together. Keep the world-time rate in one configuration object; do not scatter independent multipliers through subsystems.

A calendar epoch and calendar definition are also still required: the starting Haven date/time, calendar day/month/year lengths, and whether the current 21,600-second orbital-year value is retained or redesigned.

## 2. Current implementation audit — v0.6.150

### 2.1 Astronomy and time

**Verified in source**

- The orbital constants are declared together near the world registry:
  - `HAVEN_DAY_SECONDS = 7200` (2 hours).
  - `HAVEN_YEAR_SECONDS = 21600` (6 hours).
  - `LUNA_ORBIT_SECONDS = 2700` (45 minutes).
  - `LAST_STOP_ORBIT_SECONDS = 43200` (12 hours).
- `createHavenOrbitalSystem()` builds a hierarchy with a Haven solar-orbit root, attaches the planet and moon orbit, and creates a separate Last Stop orbital root. The orbit paths are visual torus meshes.
- `advanceAstronomy(delta)` increments:
  - Haven's solar-orbit root by `delta * 2π / HAVEN_YEAR_SECONDS`.
  - Haven's spin by `delta * 2π / HAVEN_DAY_SECONDS`.
  - Luna's orbit by `delta * 2π / LUNA_ORBIT_SECONDS`.
  - Last Stop's orbit by `delta * 2π / LAST_STOP_ORBIT_SECONDS`.
  - Several station/ring/asteroid visual rotations by additional independent rates.
- The renderer creates a visible star mesh, a point light and a directional light. The directional light is moved to the star position and its target is updated to Haven's world position in `advanceAstronomy()`.
- The main `animate(time)` loop calls `advanceAstronomy(delta)` once per rendered frame.
- The current `delta` is calculated from requestAnimationFrame's timestamp and capped at 0.05 seconds. A long pause or suspended tab therefore does not catch astronomy up to elapsed real time; it drops the excess frame time.
- The public physics/astronomy description exposes the four orbital constants, but does not expose a calendar or a shared authoritative timestamp.

**Not found in this release**

- No `worldTime`, `gameTime`, calendar epoch, calendar conversion, world-clock synchronization API, or authoritative server-time exchange.
- No named Haven axial-tilt model, seasonal solver, solstice/equinox model, or season calendar.
- No derivation of solar declination or local sunrise/noon/sunset from latitude, longitude, axial tilt and orbital phase.
- No explicit astronomical calculation that places moons from a timestamp; orbital transforms are incrementally advanced from frame delta.
- No deterministic catch-up path for astronomy after the tab/client has been suspended or nobody is online.

**Assessment: PARTIAL / NOT YET A SHARED WORLD CLOCK**

There is an orbital scene hierarchy and frame-driven rotation, but it is not a persistent shared clock. The current two-hour day and six-hour year are internally separate animation periods, not a complete calendar/astronomy model. The year currently equals three Haven solar days. The moon orbit is 45 minutes and Last Stop is 12 hours. Those ratios may be intentional arcade pacing, but they have not been justified as a coherent orbital system.

The sun is visually present and illuminates the scene, but the current code does not calculate seasons or the sun's local apparent path from a tilted rotating planet. The current ambient light also means the dark side is not governed solely by direct sunlight. This is not necessarily wrong for readability, but day/night contrast and atmospheric scattering need an intentional lighting model.

**Required direction**

- Store a canonical world timestamp, not a collection of accumulated rotation angles.
- Calculate body orientation and orbital phase directly from that timestamp and stable orbital elements. Use modular arithmetic for periodic phase.
- Define each body's rotation period, orbital period, inclination, eccentricity (if modeled), axial tilt, epoch phase and parent reference frame in one astronomy data model.
- Derive solar direction at each body's location. Derive local illumination from surface normal and sun direction; use that result for day/night, solar lighting and seasonal effects.
- Keep the star's apparent visual scale separate from its physical light behavior. Directional sunlight should be coherent across the planet; point lights should not be relied upon as a planet-wide sun.
- Treat moons and other bodies as secondary illumination/occlusion contributors only when implemented deliberately.
- The six-hour day proposal must be reconciled with the calendar year and orbit lengths before release.

### 2.2 Main loop and simulation scheduling

**Verified in source**

- The client has one `requestAnimationFrame` render loop, `animate(time)`, near the end of the script.
- Each frame calculates a variable delta, capped at 50 ms.
- The same frame loop calls astronomy, the embedded Haven frontier update, player/vehicle movement, fauna and performer animation, character animation, equipment, controllable actors, navigation and HUD, then renders the Three.js scene.
- The main loop has frame-fault recovery: repeated faults within a short operational-time window stop the loop.
- No general-purpose fixed-step accumulator or scheduler named `fixedStep` / `accumulator` exists in this release.
- The script uses `performance.now()` for operational durations, TTLs, route/control deadlines and cache timing. These are appropriate monotonic-clock uses and should not be converted blindly to world time.
- The script uses `Date.now()` for a mixture of observation/update timestamps, IDs and ecology record timestamps. Those are not currently one unified game-time domain.
- No `setInterval` loop was found. Several bounded `setTimeout` uses exist for UI/agent/operational behavior.

**Assessment: PARTIAL**

The 50 ms delta cap protects movement and frame updates from huge single-frame jumps, but it is not a fixed-step simulation. It also means the current astronomy and any delta-driven subsystem do not account for the full elapsed time after a stall. Systems driven by requestAnimationFrame timestamps can animate at different rates or stop while the page is suspended.

**Required direction**

Use separate clocks and update lanes:

| Lane | Time source / cadence | Examples |
|---|---|---|
| World clock | Authoritative world timestamp | calendar, astronomy, schedules |
| Fixed simulation | Accumulator with bounded fixed delta | player/vehicle physics, train movement, collisions |
| Scheduled/event-driven | World-time boundary or explicit event | NPC shift transitions, business opening, train departures |
| Coarse catch-up | Elapsed world-time chunks with caps | ecology, inventory decay, production, offline progression |
| Render/presentation | requestAnimationFrame | camera interpolation, particles, animation, HUD |
| Operational timeout | performance.now / real timers | input TTL, network retry, UI timeout, fault window |

A fixed-step accumulator must cap work per rendered frame and define what happens when the backlog exceeds the cap. Calendar time still advances to the authoritative timestamp; physics catch-up may be bounded or reconciled rather than attempting millions of missed frames.

### 2.3 Ecology, climate and seasons

**Verified in source**

- `HabitatEcologyService` provides observation, environment snapshot, environment update, explicit simulation and state APIs.
- `simulateHabitatEcology(id, {elapsedHours})` requires positive elapsed game-hours and caps a single call at 24 hours.
- The habitat ecology function updates water reserve, plant biomass, animal hunger, energy, hydration and health, and returns a structured report.
- Its own comments and returned limits explicitly say there is no hidden timer or automatic ticking; callers choose elapsed game-hours.
- It uses `Date.now()` for `updatedAt` and per-entity `lastEcologyStepAt` timestamps, rather than a canonical world timestamp.
- Terrain climate queries are explicitly described as latitude/elevation temperature proxies and ocean-adjacency moisture proxies. The documented limitations say there is no atmospheric circulation, precipitation, seasonal cycle, water flow or weather simulation.
- Terrain hydrology exposes deterministic drainage and candidate river/lake geography, but its documented limitations exclude rainfall, discharge and seasonal flow.
- Separate planetary ecology/fauna services exist, but their elapsed-time integration and timestamp authority need a focused follow-up audit before they can be connected to a persistent world clock.

**Assessment: PARTIAL**

There are useful explicit-step ecology foundations, but they are not yet driven by world time. A 24-hour maximum single call is a safety bound, not proof that large catch-up intervals are numerically stable. The current climate model is not seasonal.

**Required direction**

- Pass an explicit world timestamp and elapsed game-time into ecological simulation.
- Use one timestamp per simulation step for all records changed by that step.
- Break large offline intervals into deterministic bounded chunks, with a defined maximum catch-up policy.
- Derive solar/daylight and season inputs from astronomy; feed those into habitat and planetary ecology.
- Keep observation APIs read-only.
- Do not claim rainfall, weather, river discharge, tides or seasonal ecology until those processes are actually modeled.

### 2.4 Coordinate systems, terrain and navigation

**Verified in source**

- Haven and Luna terrain are generated from deterministic procedural surface profiles.
- Public terrain methods include body/direction and body/position sampling, geographic region queries, named features, climate and hydrology.
- The terrain API describes units as metres / approximately one world unit per metre.
- Terrain queries convert world positions into body-local directions through the relevant body root.
- The Haven approach navigation marker is parented to Haven and therefore follows its rotation.
- The script includes a world entity registry, spatial queries, gravity fields, collision/support registries and a shared actor movement solver.
- The public API exposes world entities, terrain queries, physical interactions, and actor/world state. The agent guide explicitly distinguishes world-space position and moving support frames.
- Navigation/HUD update occurs each rendered frame.

**Assessment: STRONG FOUNDATIONS / FRAME CONTRACT NEEDS FORMALIZATION**

The project has deterministic terrain and a shared world-space spatial registry. However, the public contracts need one consistent explicit declaration of coordinate frame, body identity, datum, units and transform epoch for persistent records. A world-space transform can change as a body or parent rotates; a saved geographic location should be represented by body ID plus latitude/longitude or body-local direction and elevation, not only a transient world XYZ.

**Required direction**

- Standardize location records with `bodyId`, latitude, longitude, elevation/datum, body-local direction/position, units, and a schema version.
- Include world-space XYZ as a derived snapshot, with an explicit coordinate-frame label and world timestamp.
- Store headings relative to a declared local tangent frame (north/east/up or another explicitly chosen convention).
- Document handedness, axis conventions, longitude sign, latitude range, altitude datum and transform order.
- Treat camera-space coordinates separately from world/body-local coordinates.
- Add round-trip tests for geographic-to-body-local-to-world transforms and heading conversion.

### 2.5 Buildings and settlement

**Verified in source**

- The embedded Haven Equatorial Frontier is installed into the main scene and receives the terrain profile, planet transform, world registry and walkable-surface registration callback.
- The settlement contains substantial hand-built structures and walkable surfaces.
- The generic `buildingSpecs` array is empty; its generic building loop therefore constructs no buildings.
- `createShopBillboard()` constructs simplified box-shaped storefronts for Moon Man's Rx and Sancho's Armory. These are not yet complete architectural buildings with verified room interiors, door operation and full wall/opening structure.
- Whizz's Dance House has a more developed open-front physical scene, dance floor and props.

**Assessment: PARTIAL**

Some physical structures exist, but the presence of a named shop or billboard is not evidence of a complete building. A building acceptance test should verify geometry, entrance, collision, walkable floor, interior, roof, lighting, placement and functional interaction.

### 2.6 Railway, train and bridges

**Verified in source**

- The frontier is embedded in the main single-file release and uses the shared terrain, scene and world registry.
- The source contains train cars, stations, walkable platforms, gangways, roof support surfaces, passenger actors and train passenger update logic.
- The bridge acceptance diagnostic checks fixed/movable bridge structure, hinges, bascule counterweights, walkable decks, train roof supports, train NPC attachment, passenger actor bindings, gangways, station platforms, station-stop service and vessel-passage lifecycle APIs.
- The v0.6.150 bridge acceptance API checks large-vessel bridge opening, train interlock, passage lock/completion, fixed-span clearance and beam limits.
- The diagnostic itself documents limitations: no physical torque/motor/wind loading, rigid movable spans, swept ship-hull collision not implemented, no cross-carriage gangway navigation, no station disembarking schedules, no autonomous wildlife boarding, no large-ship controller, and proximity detection uses center-distance thresholds rather than swept-hull collision.

**Assessment: SUBSTANTIAL IMPLEMENTATION / IMPORTANT GAMEPLAY LIMITATIONS**

The train and bridge systems are more than decorative placeholders. The acceptance function is still primarily structural and service-availability validation; it does not prove a live ride, correct route traversal, all collision edge cases or real vessel navigation. Those require disposable integration fixtures and browser gameplay checks.

### 2.7 Character identity and control handoff

**Verified in source**

- `CharacterOwnershipService` owns a roster, claims, held state, username bindings and active character ID.
- The ownership service stores character identity metadata and optional body/spawn accessors; it does not itself create or persist a full NPC actor.
- `CharacterWorldPublicationService` publishes the currently embodied character into the shared world registry.
- Claim/release logic changes held state, body visibility, control intent, active character, name tag and world publication. Release includes explicit removal/publication checks and can return failure if cleanup is incomplete.
- The agent API documents human, agent and script control modes, TTL-based intent and reclaim behavior.
- This is a local client-side ownership/embodiment model; it is not a server-backed multi-user character authority or persistent cross-client identity database.

**Assessment: PARTIAL**

Identity/claim plumbing exists, but durable identity, NPC lifecycle, multi-client ownership arbitration and complete state persistence must be verified separately for each character. A skin/body handoff alone must not be treated as a complete NPC takeover.

### 2.8 Screenshot capture and spatial observations

**Verified in source**

- The script has a Three.js WebGL renderer and a camera in the main scene.
- No dedicated screenshot capture/export API, saved camera observation schema, persistent photo marker registry, or screenshot-to-location association was found by source search.
- No explicit `preserveDrawingBuffer` setting was found.

**Assessment: MISSING AS A GAME FEATURE**

Start with browser-level capture rather than changing renderer settings globally. A capture record should include release version, body ID, world timestamp, UTC capture timestamp, camera world position, body-local position/geographic location, altitude/datum, camera forward/up vectors, heading/pitch/roll, FOV, target, viewport dimensions and coordinate-frame schema. A persistent marker should store the camera location plus viewing direction and optional FOV footprint, and link to the image using a stable ID.

### 2.9 Testing and CI

**Verified in repository**

- `npm test` runs Node's built-in test runner.
- The current static suite checks canonical release path, filename/header/runtime version agreement, JavaScript parsing without executing browser code, previous release preservation and filename convention.
- GitHub Actions runs static tests on pushes to main, pull requests to main and manual dispatch.
- `TESTING.md` correctly states that a green static run does not prove browser startup, rendering, collision, movement or gameplay quality.

**Assessment: STATIC FOUNDATION ONLY**

Add pure unit tests first. Do not execute the complete browser script in Node as a substitute for a real browser host. Integration and visual tests should use disposable fixtures and avoid permanent gameplay entities.

## 3. Target architecture

### 3.1 Canonical world clock

The clock should be represented as an authoritative monotonic world timestamp, preferably an integer count of world milliseconds or seconds from a fixed epoch. Calendar labels are derived from that timestamp.

Conceptual mapping:

```
worldTimestamp = worldEpoch + (authoritativeRealElapsed - realEpoch) * timeRate
```

The formula is deterministic, but **a local `Date.now()` value on each player's device is not a sufficient authority** for strict cross-player synchronization. Device clocks can be wrong, changed or drift. The final implementation needs one of:

1. A server/host-issued timestamp and epoch/rate configuration, periodically refreshed; clients interpolate between trusted samples using a monotonic clock such as `performance.now()`.
2. A trusted shared time service with a documented error tolerance, if a game backend is deliberately out of scope.

The client should not poll a server every frame. It should estimate world time between authoritative samples, record sample age/uncertainty, and resynchronize gradually or at defined boundaries. The current release comment says no server is required and CyTube network sync is not implemented; strict authoritative multiplayer time is therefore a dependency, not an already-solved feature.

A time authority message should include at least:
- schema/version;
- world epoch and calendar definition ID;
- world timestamp at sample;
- real/monotonic sample metadata or server-issued sequence;
- time-rate numerator/denominator;
- authority ID and sequence number;
- validity/uncertainty metadata.

### 3.2 Astronomy model

Each body should have stable orbital elements and a reference epoch. A first practical model can use circular orbits and constant axial tilt; later refinements may add eccentricity and perturbations.

For a periodic rotation:

```
rotationPhase(t) = wrap(phaseAtEpoch + 2π * elapsedWorldSeconds / rotationPeriod)
```

For orbit:

```
orbitalPhase(t) = wrap(phaseAtEpoch + 2π * elapsedWorldSeconds / orbitalPeriod)
```

The model must define coordinate frames and orbital-plane orientation. Axial tilt should be represented as a fixed orientation relative to the orbital plane, not guessed from a visual mesh rotation. Seasons emerge from axial tilt plus orbital position. The solar vector at a surface point determines direct illumination; atmospheric/ambient lighting is a separate artistic layer.

Do not simply change `HAVEN_DAY_SECONDS` and leave `HAVEN_YEAR_SECONDS`, lunar orbit and other independent constants untouched. Define a coherent calendar/orbital specification first.

### 3.3 Simulation coordinator

A coordinator should consume world-time deltas and schedule work:

- **Every fixed physics step:** player movement, train/vehicle movement, collision/support resolution.
- **On world-time boundary:** NPC schedule state transitions, business open/close, train timetable events.
- **Coarse deterministic chunks:** ecological and economy simulation, inventory decay and production.
- **Derived on demand:** planet orientation, orbital positions, local solar altitude and calendar display.
- **Every render frame:** interpolation, camera, particles, visual animation and UI.

All catch-up work must be bounded. For long offline periods, systems should calculate elapsed effects using stable formulas or process a capped sequence of coarse steps. A calendar that advances offline does not require every NPC to execute every missed frame.

### 3.4 Coordinate and observation record

A saved camera observation should use a versioned record similar to:

```json
{
  "schema": "kepler-observation/1",
  "release": "0.6.xxx",
  "worldTimestamp": 0,
  "capturedAtUtc": "ISO-8601",
  "bodyId": "haven",
  "geographic": {
    "latitudeDeg": 0,
    "longitudeDeg": 0,
    "elevationM": 0,
    "datum": "body-surface"
  },
  "bodyLocalPositionM": [0, 0, 0],
  "worldPositionM": [0, 0, 0],
  "camera": {
    "positionWorldM": [0, 0, 0],
    "forwardWorld": [0, 0, -1],
    "upWorld": [0, 1, 0],
    "headingDeg": 0,
    "pitchDeg": 0,
    "rollDeg": 0,
    "fovDeg": 60,
    "targetWorldM": [0, 0, 0]
  },
  "viewport": { "width": 1920, "height": 1080 },
  "imageId": "stable-image-id"
}
```

This is a schema example, not a claim that capture exists. The actual schema must be reconciled with the project's coordinate axes and datum before implementation.

A map marker should persist the observation's body-local/geographic anchor and viewing ray. Its world-space position is recomputed as the body rotates. A cone/footprint is derived from camera FOV and range where a meaningful ground intersection can be calculated.

## 4. Prioritized implementation plan

### Phase A — protect and expose deterministic foundations
1. Add pure tests for time-rate conversion, wrapping, calendar conversion and orbital phase from explicit timestamps.
2. Define the Haven calendar and astronomy configuration in one place. Keep six-hour day as a configurable proposal until product validation.
3. Define a versioned world-time sample/authority contract. Do not pretend local wall-clock time is authoritative.
4. Define coordinate frame and observation schemas; add round-trip tests.

### Phase B — integrate shared world time
1. Add a clock service that accepts authoritative samples and advances with a monotonic local clock between samples.
2. Expose read-only world timestamp/calendar state through `KeplerReach`.
3. Replace incremental astronomical rotation as the source of truth with timestamp-derived transforms.
4. Preserve player attachment to rotating bodies by calculating the before/after body transform delta or keeping actors in stable body-local coordinates.
5. Add a visible diagnostic readout for world time, authority sample age and sync status.

### Phase C — connect simulation systems
1. Add a bounded fixed-step coordinator.
2. Route train, vehicles and actor physics through fixed steps without changing their current movement behavior until regression tests exist.
3. Convert NPC schedules, business hours and train timetables to world-time boundaries.
4. Convert ecology/economy explicit-step inputs to world time and replace mixed timestamps with one step timestamp.
5. Add offline catch-up policies and deterministic tests.

### Phase D — seasons, lighting and environment
1. Implement axial tilt and orbital phase.
2. Derive solar position and local solar altitude.
3. Add sunrise/sunset, polar/seasonal daylight and direct-light tests.
4. Connect solar exposure and seasons to climate/ecology only after the astronomy model is verified.
5. Add seasonal weather/hydrology only as separate, explicitly modeled systems.

### Phase E — observation and visual regression
1. Implement browser-level screenshot capture.
2. Save observation metadata and stable image IDs.
3. Add persistent spatial markers, viewing rays and FOV footprints.
4. Create named camera checkpoints and return-to-viewpoint behavior.
5. Compare repeatable screenshots at the same world timestamp and viewpoint.

## 5. Test and reporting rules

Every report must use:
- `PASS`: executed and passed.
- `FAIL`: executed and failed.
- `NOT RUN`: not executed.
- `BLOCKED`: cannot run because a dependency or environment is unavailable.

Static inspection is not runtime validation. A structural acceptance function is not proof of gameplay. Browser rendering and visual quality require a real browser run.

Initial pure-test targets:
- same timestamp => same calendar and astronomy state;
- different device time zones do not alter world time;
- a changed local wall clock does not alter a synchronized clock between authority samples;
- modular phases remain bounded and wrap correctly;
- offline elapsed time produces the same derived astronomy as uninterrupted elapsed time;
- geographic/body-local/world transforms round-trip within tolerance;
- local solar altitude and illumination are correct at equator, poles, solstices and equinoxes;
- schedule transitions fire once across a boundary and do not duplicate after catch-up;
- fixed-step backlog is bounded and reported.

## 6. Known risks and decisions still required

- The shared clock authority cannot be guaranteed across separate clients without a trusted shared source. Current release has no CyTube network sync.
- The six-hour day is proposed, not final.
- The Haven calendar year and seasonal model are not defined.
- Existing orbital periods are independent animation constants and need a coherent system decision.
- The current renderer's ambient and directional light mix may need adjustment for a convincing day/night cycle.
- The existing ecology code uses wall-clock timestamps and explicit caller-supplied hours; it must be migrated carefully.
- A single-file game architecture makes isolated testing harder. Prefer small pure functions and stable service APIs without splitting the runtime game client into multiple required files.
- Train/bridge acceptance still has explicitly documented gameplay limitations.
- Buildings, screenshot capture and persistent spatial observations need their own acceptance tests.

## 7. Audit conclusion

v0.6.150 already contains meaningful foundations: deterministic terrain profiles, orbital scene hierarchy, animated planetary rotation, a visible sun and directional light, world/spatial registries, shared movement/support services, explicit habitat ecology steps, a developed railway/bridge subsystem and local character claim/publication logic.

It does **not** yet contain the persistent synchronized world clock, timestamp-derived astronomy, axial tilt and seasonal model, fixed-step simulation coordinator, authoritative offline catch-up, formal spatial observation capture or persistent screenshot markers described by the target design.

The correct next move is to build and test deterministic time/astronomy calculations first, establish the authority contract, then integrate the clock into the current animation and simulation services in small releases. Do not rewrite the whole renderer or all gameplay systems at once.

## 8. Implementation progress — v0.6.151

The first implementation slice adds `WorldTimeMath`, a pure deterministic calculation service, and exposes it as `KeplerReach.physics.astronomy.worldTimeMath`.

Implemented functions:
- `worldSecondsAt(realNowMs, realEpochMs, worldEpochSeconds, rateNumerator, rateDenominator)`: maps an explicitly supplied authority timestamp into world seconds using a rational rate.
- `phaseAt(worldSeconds, periodSeconds, phaseAtEpochRadians)`: derives a bounded orbital/rotation phase from an explicit world timestamp.
- `dayFractionAt(worldSeconds, daySeconds, phaseAtEpochSeconds)`: derives a normalized day fraction.
- `wrapRadians(value)`: normalizes an angle into the range [0, 2π).

**Critical limitation:** this is a math foundation, not yet the active world clock. It deliberately does not read `Date.now()`, `performance.now()`, the device timezone or a network source. The existing frame-driven `advanceAstronomy(delta)` remains active in v0.6.151. The authority/sample contract and timestamp-derived scene integration are still pending. The six-hour Haven day is exposed only as a test/design proposal; the existing 7,200-second live animation period has not been changed.

A dedicated Node test file extracts and executes only the pure math block in an isolated VM context. The static release-integrity test now targets v0.6.151 and preserves v0.6.150 as the previous release. GitHub Actions run status must be checked before describing these tests as passed.

### v0.6.152 — authoritative sample clock foundation

The next slice adds `WorldClockService`, exposed as `KeplerReach.physics.astronomy.worldClock`.

- `synchronize(sample, receivedMonotonicMs, options)` validates a versioned authority sample, authority identity, strictly increasing sequence, world timestamp, rational time rate and uncertainty.
- `now(monotonicNowMs)` extrapolates world seconds from the last accepted sample using caller-supplied monotonic elapsed time.
- `snapshot(monotonicNowMs, maxSampleAgeMs)` reports `UNSYNCED`, `SYNCED` or `STALE`, sample age, authority identity, sequence, rate and uncertainty.
- `reset()` clears the local sample.
- Authority changes require explicit approval. Old or duplicate sequence numbers are rejected.
- The service reads neither `Date.now()` nor `performance.now()`; the integration layer must supply a monotonic reading and trusted sample.

**Still not integrated:** there is no server/network adapter, no authority sample is currently delivered by CyTube, and the existing `advanceAstronomy(delta)` render-loop behavior is unchanged. This service is a tested synchronization boundary, not a claim that multiple live clients are already synchronized. A later release must connect a real authority, expose sync diagnostics and switch astronomy to timestamp-derived transforms only after the integration is verified.

### v0.6.153 — clock diagnostics in agent state

The public agent state now includes `worldClock`, populated from `WorldClockService.snapshot(performance.now())`. It reports `UNSYNCED` until an authority sample has actually been accepted, and later reports `SYNCED` or `STALE` with the sample details.

The legacy `state.timeS` field was found to be `performance.now()/1000`: it is page-relative runtime uptime, not Haven time. v0.6.153 preserves that field for compatibility, adds the explicit `runtimeUptimeS` alias, and adds the separate `worldClock` object. Consumers must not interpret `timeS` as the world calendar.

A further source audit found that `Date.now()` is used for world-registry creation/update stamps, several generated diagnostic/vehicle IDs, character claim timestamps, and ecological observations/step stamps. `performance.now()` is used for control TTLs, route durations, cache ages, fault windows, and page-relative uptime. The latter are operational durations and should remain monotonic real-time values; the ecology and world-record timestamp fields need deliberate migration to the world-time domain, while generated IDs should use stable sequences/UUIDs rather than pretending their wall-clock component is game time.

### v0.6.154 — bounded fixed-step scheduler foundation

The release adds a `FixedStepScheduler` factory, exposed under `KeplerReach.physics.astronomy.fixedStepScheduler`.

- It accumulates caller-supplied elapsed simulation seconds and emits a bounded number of complete fixed steps.
- Defaults are 1/60-second steps, at most five steps per advance, a 0.25-second accepted frame delta and a 0.5-second maximum backlog.
- The result reports step count, simulated time, backlog, interpolation alpha, dropped time and cumulative diagnostics.
- Excess elapsed time and backlog trimming are explicit in the result; they are not silently represented as simulated time.
- The scheduler is deliberately separate from the persistent world clock. It must be used for bounded physics work, not for calendar, astronomy or offline elapsed-time progression.

**Not yet wired into the live movement loop.** Existing movement systems still receive the render loop's variable delta. The scheduler factory is a tested building block; integration must be done subsystem by subsystem after regression fixtures are in place. A physics backlog cap is a gameplay policy and must be tuned from measured behavior, not assumed correct because unit tests pass.

### v0.6.155 — API placement correction

The fixed-step scheduler factory is exposed at `KeplerReach.physics.simulation.fixedStepScheduler`, not inside `physics.astronomy`. This keeps the public API aligned with the architecture: astronomy derives positions from world time, while the scheduler bounds physics work.

## 9. Verification status after v0.6.155

**PASS — GitHub Actions static verification:** run [48707521171](https://github.com/komfypools/KPR_Frontier/actions/runs/48707521171) completed successfully with 25 tests passed and 0 failed. This includes release integrity/syntax, pure world-time math, authority-sample clock behavior, agent-state clock diagnostics and bounded fixed-step scheduler behavior.

**NOT RUN — browser/runtime integration:** the clock still has no connected authoritative time provider; the frame-driven astronomy has not yet been replaced; the fixed-step scheduler is not yet connected to movement, train or collision updates; no live CyTube multi-client synchronization or visual day/night/season validation has been performed.

## 10. v0.6.156 — timestamp-derived Haven astronomy

The release introduces `HavenAstronomyModel`, a pure model exposed at `KeplerReach.physics.astronomy.model`. Its initial, explicitly configurable design defaults are:

- Haven day: 21,600 world seconds (six game hours).
- Haven year: 360 Haven days (7,776,000 world seconds).
- Axial tilt: 23.44 degrees.
- Luna orbit: 30 Haven days.
- Last Stop orbit: 2 Haven days.

The model derives day, year, Luna and Last Stop phases from one supplied world timestamp. It derives seasonal solar declination from axial tilt and year phase, identifies northern/southern seasons, computes daylight duration for a latitude (including polar day/night), and computes solar altitude from latitude, longitude and world time.

### Live scene integration

`advanceAstronomy(delta)` now checks the world-clock service:
- With a fresh `SYNCED` authority sample, Haven orbit, planetary spin, axial tilt, Luna orbit and Last Stop orbit are assigned directly from `HavenAstronomyModel.stateAt(worldSeconds)`.
- With `UNSYNCED`, the historical incremental animation remains as a compatibility fallback so the scene does not stop animating before a provider is connected.
- With a `STALE` sample, the shared celestial transforms freeze rather than silently reverting to independent per-client frame time.
- Existing player-on-surface transform carry is preserved around the celestial transform update.

The model's six-hour day, 360-day year and 23.44-degree tilt are initial world-design defaults, not a claim that Haven's physical parameters have been established by lore or observation. They are centralized and overrideable in the pure model; epoch phase offsets remain explicit configuration points.

### Important integration limits

- **No live authority provider yet:** no CyTube event or external service currently supplies world-time samples. Until one does, the scene remains on the unsynchronized legacy fallback. Multiple clients are therefore not yet guaranteed to share identical astronomy.
- **Lighting:** the existing Three.js directional light remains aimed from the central star toward Haven. The tilted, timestamp-driven planet transform makes the surface orientation change relative to the star, but ambient-light tuning, atmospheric scattering, terminator quality, sunrise/sunset presentation and seasonal visual acceptance remain unverified.
- **Coordinate convention:** the initial axial tilt is applied in the orbital frame using the existing Three.js XYZ transform. This is a first implementation of the season cycle, not a complete astronomical ephemeris or precession/nutation model.
- **Other orbiting objects:** solar habitat, station ring and asteroid-belt visual spins remain on their existing delta-driven animations. They need separate ownership/period decisions before conversion.
- **Offline simulation:** calendar time can be evaluated at any timestamp, but NPC/economy/ecology catch-up is not yet connected.
- **Physics:** the fixed-step scheduler remains a tested factory, not yet wired into movement, train, collision or vehicle updates.

### Verification

A dedicated `tests/haven-astronomy-model.test.cjs` suite covers six-hour/360-day defaults, deterministic phases, equinoxes/solstices, opposite-hemisphere daylight, polar day/night, solar altitude, input validation and the live timestamp integration branch. This is pure-function/source-level verification; it does not replace browser-based visual testing.

## 11. v0.6.157 — permanent Haven epoch and calendar

The world calendar now has a fixed epoch and a pure calendar conversion API.

- Real epoch: `2026-12-10T08:00:00.000Z`, corresponding to midnight in California on 2026-12-10 (PST).
- World epoch: Haven Year 1, Day 1, 00:00.
- Time rate: 4 world seconds per real second (4:1).
- Haven day: six world-hours (21,600 world seconds).
- Haven year: 360 Haven days; four 90-day seasons.
- At the 4:1 rate, one Haven calendar day passes every 90 real minutes, and one 360-day Haven year takes 22.5 real days.

`HavenWorldTimeConfig.worldSecondsAtAuthorityUnixMs(unixMs)` converts an authoritative UTC Unix timestamp into world seconds using the fixed epoch and rational rate. It does not read the local device clock or timezone. `HavenCalendarModel.calendarAt(worldSeconds)` returns year, day-of-year, six-hour-day hour/minute/second and season. The public API exposes these under `KeplerReach.time`; agent state includes `worldCalendar` when a clock sample is available.

**The epoch is now a code-level project default and can be revised before a public world launch if the intended start date should differ.** Its UTC representation is fixed; California time is only the reference used to choose the epoch. Daylight-saving changes do not shift the world clock.

**Still outstanding:** the game does not yet obtain authoritative Unix timestamps from a shared server. The conversion and calendar are deterministic, but a provider must supply the same trusted UTC timestamp to all clients. Do not replace this with each player's `Date.now()`. Offline progression is represented by the timestamp math, but NPC, business, ecology and economy catch-up are not yet connected.

## 12. v0.6.158 — replaceable UTC authority connection

The clock can now obtain samples from a configurable HTTPS endpoint through `HavenTimeAuthorityClient`, exposed as `KeplerReach.time.authorityClient`.

- The client validates the endpoint scheme, response schema, authority ID, sequence and UTC Unix-millisecond timestamp.
- It converts the server UTC timestamp through the fixed Haven epoch and 4:1 rate, then submits a sample to `WorldClockService`.
- It measures request round-trip time using `performance.now()`, uses the midpoint as the monotonic sample reference, and reports half the round-trip as uncertainty.
- Default polling is every five minutes; samples remain fresh for ten minutes. It extrapolates between samples with the monotonic clock.
- Small sample jitter is clamped to prevent world-time rollback; large regressions, duplicate sequences and backwards monotonic receive times are rejected.
- A host page may set `window.KEPLER_WORLD_TIME_AUTHORITY_URL` before loading the game script for automatic connection, or call `KeplerReach.time.authorityClient.start({endpoint})` after load.
- No third-party endpoint is silently selected.

A separate Cloudflare Worker implementation is now in `services/haven-time-authority/worker.mjs`, with deployment configuration in the same directory and instructions in `docs/HAVEN_TIME_AUTHORITY_DEPLOYMENT.md`. It serves a public read-only UTC timestamp with CORS and no-store headers. It does not persist game state or player data.

**Not deployed:** no Cloudflare account or deployment credentials were available in this repository session. The worker is source-controlled and contract-tested, but the user must deploy it and configure its URL before clients share the same clock. Until then, clients remain on the documented unsynchronized legacy fallback.

The game clock now has a complete code path from an HTTPS server timestamp to a permanent Haven calendar and timestamp-derived celestial transforms. The wider world is still not authoritative: NPCs, jobs, businesses, ecology, inventory, trains, ships, ownership and transactions still require shared-state persistence and offline catch-up integration.

## 13. v0.6.158 verification result

**PASS — GitHub Actions:** [run 48709181590](https://github.com/komfypools/KPR_Frontier/actions/runs/48709181590) completed successfully with 53 tests passed and 0 failed. This includes release integrity/syntax, world-time math, monotonic clock behavior, fixed-step scheduler, seasonal astronomy, fixed epoch/calendar, authority-client contracts and Worker response behavior.

**NOT RUN — live deployment and browser acceptance:** the Cloudflare Worker has not been deployed; no live authority endpoint has been configured; no separate-browser synchronization, live celestial transform, player surface-carry, day/night or seasonal lighting test has been performed. The fixed-step scheduler is still not connected to live movement/train/collision loops. The world calendar is not yet driving NPC/economy/ecology offline catch-up.

## 14. Existing NPC, business and ecology time audit

A source search of v0.6.158 found no implemented daily business hours, NPC shift scheduler, work/lunch/home routine, or world-calendar-driven NPC schedule. The only relevant existing schedule field found is train passenger metadata `schedule: "train-route"`; it describes train-route membership, not a time-of-day routine.

The functions `updateSaloonPerformers(time)`, `updateLastStopPerformers(time)`, `updateSolarCommonsLife(time)` and the fauna/character animation updates are called from the render loop using its elapsed/page-relative time. They animate presentation; they do not evaluate Haven calendar hours or implement daily NPC lives.

Ecology already has explicit-step entry points:
- `simulateHabitatEcology(id, { elapsedHours })`
- `PlanetaryEcologyService.simulateRegion({ elapsedHours, ... })`

These are useful foundations because callers choose elapsed simulation time; no hidden timer is required. However, they are not connected to the permanent Haven calendar or an offline catch-up coordinator. Several ecology observation/state fields still stamp `Date.now()`, including habitat observations, plant/animal `lastEcologyStepAt`, and regional `lastStepAt`. Those currently represent device wall-clock timestamps, not world-calendar time.

Other `Date.now()` usages include generic world-entity created/updated metadata, character claim `since` values, generated temporary IDs and acceptance-test IDs. These usages must be classified rather than blindly replaced:
- IDs should use stable counters/UUIDs, not time as identity.
- audit/diagnostic metadata may remain real UTC timestamps if clearly labeled.
- gameplay events, schedule transitions and ecology simulation stamps should use explicit world seconds/calendar values.
- `performance.now()` remains correct for local monotonic durations, request timing, control TTLs and render diagnostics.

**Conclusion:** v0.6.158 establishes the clock and astronomy path, but the project still lacks the actual daily-life scheduler and world-time-driven offline simulation. The next world-simulation layer should derive NPC/business state from the calendar and use bounded, idempotent catch-up for stateful events; it must not replay every missed render frame or fabricate activity while nobody is online.

## 15. v0.6.159 — daily schedule evaluation foundation

`HavenScheduleModel` is now exposed at `KeplerReach.time.schedules`. It evaluates a supplied schedule directly against a world timestamp and the six-hour Haven calendar.

- Half-open intervals: `[startSecond, endSecond)`.
- Overnight intervals are supported when the start is later than the end.
- Optional day-of-year and northern/southern season filters are supported.
- Overlapping segments resolve by highest priority, then stable ascending segment ID.
- The result includes current state/location/action, active segment, calendar context and the next absolute world-time transition.
- It is a pure evaluator: it does not create NPCs, move actors, mutate businesses, run timers or persist events. Callers own state transitions and idempotent persistence.

This is the scheduling foundation, not yet a populated daily-life simulation. No existing NPC or business has been assigned a canonical schedule by this release. The next integration should attach explicit schedules to stable character/business identities and derive current behavior from the world calendar. Stateful consequences (payroll, inventory consumption, production, sales, train departures) need bounded, idempotent event processing rather than replaying every missed minute or render frame.

### Settlement/building audit cross-check

The current source has a real, open-front Whizz's Dance House group with walkable floor/roof and dance-floor props. The source search found no Whizz character identity/body registration associated with it. `buildingSpecs` is still an empty array; the generic building loop therefore creates nothing. Moon Man's Rx and Sancho's Armory still use `createShopBillboard()` rather than full building shells/interiors. Their character identity records do not by themselves prove that physical NPC bodies exist. These remain explicit building/NPC integration gaps and must stay on the project roadmap; the schedule model does not conceal or solve them.

## 16. v0.6.159 verification result

**PASS — GitHub Actions:** [run 48709642538](https://github.com/komfypools/KPR_Frontier/actions/runs/48709642538) completed successfully with 64 tests passed and 0 failed. The new schedule-model tests cover normal and overnight intervals, priority conflicts, default state, day-of-year and hemisphere/season filters, absolute next-transition times, deterministic evaluation and invalid input rejection.

**NOT RUN — live schedule integration:** no NPC or business consumes `HavenScheduleModel` yet. No Whizz character body, daily routine, shop hours, payroll, production, sales, train timetable or offline economic catch-up has been activated by this release.
