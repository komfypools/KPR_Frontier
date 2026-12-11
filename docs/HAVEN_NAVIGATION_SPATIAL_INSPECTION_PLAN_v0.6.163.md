# Haven Navigation and Spatial Inspection Plan — v0.6.163

## Purpose

Build reliable player navigation and repeatable spatial-inspection tools before changing Haven's settlement, railway, spaceport or buildings. This is an implementation and acceptance plan, not a claim that these features already exist.

The work must use the actual game scene, terrain, coordinate model and registered entities. Do not invent placeholder coordinates or report a route/clearance as verified when the required geometry is unavailable.

## Starting point

### Established

- Haven's canonical axial rotation is six real Earth hours.
- The Haven clock divides each rotation into 24 equal military-time hours (00:00–23:59); each Haven hour lasts 15 real minutes.
- Haven's year is 360 Haven days (90 real Earth days), with 23.44° axial tilt.
- The v0.6.160/0.6.161 geography layer provides body-local latitude/longitude conversion, great-circle distance, initial bearing and destination-point calculations.
- Existing navigation observations expose player position/heading and curated destination distance/bearing. These are direct observations, not traversable routes.
- v0.6.162 obtains UTC from public HTTPS time providers without requiring a project-operated time server.
- Automated v0.6.162 verification reported 76 passing tests and zero failures in GitHub Actions run 48722700493.
- Manual acceptance observation: the user ran two game clients in separate browsers, one over cellular and one over Wi-Fi; their displayed Haven times agreed within a few seconds. Record this as a successful coarse two-browser synchronization check. Exact offset and test duration were not measured. A 30–60 minute uninterrupted drift check remains NOT RUN.

### Not yet established

- Terrain-following or obstacle-aware route planning.
- Persistent saved waypoint management.
- Multi-leg routes, route deviation/recalculation and defensible travel-time estimates.
- A reusable scene-wide spatial inspection and clearance report.
- Measured clearance between the railway, L'Astrolabe spaceport and settlement structures.
- Browser/gameplay acceptance of the navigation and spatial tools described below.

## Scope

### 1. Coordinate and waypoint contract

Preserve the existing geography convention and document it at every public API boundary:

- Coordinates are associated with an explicit body.
- Latitude/longitude are body-local; longitude is east-positive and normalized to [-180°, 180°).
- Surface altitude is relative to the deterministic terrain profile, not an assumed rendered-mesh origin.
- World-space vectors and body-local geographic coordinates must never be silently interchanged.
- Every waypoint has a stable ID, display name, body, geographic coordinate, terrain-relative altitude when known, source/provenance and optional category.
- Invalid, incomplete or cross-body waypoint data must fail clearly rather than silently resolve to an arbitrary point.

Implement waypoint operations to create, rename, remove, list, select and navigate to a waypoint. Persist user-created waypoints in browser-local storage with schema versioning, validation and graceful recovery from corrupt or obsolete data. Do not require an account or remote server. Curated built-in destinations remain distinct from user-created waypoints.

### 2. Route planning

Add a route planner that distinguishes a straight-line measurement from a route that has actually been evaluated against the world.

Minimum behavior:

- Resolve origin and destination into the same body's coordinate/world-space frame.
- Generate candidate surface samples along the route; sample terrain elevation and slope using the existing deterministic terrain source.
- Evaluate registered collision/obstacle geometry where it is available.
- Respect configurable maximum slope, clearance and sampling interval, with documented defaults.
- Return distance, cumulative ascent/descent when available, sample count, route status, and reasons for any rejection or uncertainty.
- Support multi-leg waypoint routes.
- Detect player deviation from the active route and offer/recompute a route without teleporting the player.
- Estimate travel time only when a measured or explicitly configured movement-speed model exists. Label estimates with their assumptions.

Every route result must use one of these statuses:

- `CLEAR`: all required terrain and obstacle checks completed and passed at the declared sampling resolution.
- `BLOCKED`: a sampled terrain or registered obstacle check found a blocking condition.
- `UNVERIFIED`: required terrain/geometry data was missing, incomplete, stale or could not be evaluated.

A `CLEAR` result is resolution-bounded, not a mathematical guarantee that no unsampled obstacle exists. Never label a straight-line bearing/distance as a navigable route. Never downgrade missing collision data to `CLEAR`.

If a safe route cannot be established, show the reason and retain the `BLOCKED` or `UNVERIFIED` status. Do not silently route through buildings, tracks, cliffs, water or other known obstructions.

### 3. Spatial inspection

Implement a developer-facing inspection layer using actual scene objects and the project's entity/structure registries. Use world-transformed bounds (for example, Three.js `Box3` where appropriate) and the existing terrain/collision representation. Avoid guessed dimensions and hard-coded conflict coordinates.

For each inspected object, report where available:

- Stable object/entity ID and type.
- Parent/body and world-space position.
- Body-local geographic position when it can be calculated reliably.
- World-space bounding dimensions and bounds.
- Collision/physics registration and walkable-surface metadata.
- Terrain intersection or penetration.
- Intersections/clearance against selected object classes.
- Data completeness and inspection limitations.

Provide pairwise and corridor-based checks for at least:

1. Railway track, sleepers, bridges, platforms, supports and right-of-way.
2. L'Astrolabe spaceport deck, approach/departure structures and safety envelope.
3. Haven settlement parcels, streets, buildings and pedestrian/vehicle corridors.

The known railway/spaceport and settlement/rail corridor concerns must be measured from live scene geometry. Reports must include the objects checked, coordinate frame, measurement units, minimum measured separation or overlap, and whether the result is complete. If an object is not registered or its bounds cannot be computed, report the inspection as incomplete/UNVERIFIED.

### 4. Survey and repeatability tools

Add a repeatable survey workflow that can:

- Save named camera/view bookmarks with camera transform, target and relevant body/time context.
- Restore a bookmark without changing the player's physical position.
- Capture a structured spatial-inspection report for a selected region or object class.
- Export/copy a concise report suitable for committing to `docs/`.
- Re-run the same checks after geometry changes and compare measured results.

Camera bookmarks and survey reports must not create permanent world entities or mutate gameplay state.

## v0.6.163 implementation sequence

1. Inspect the current main-branch source and existing geography, navigation, terrain, collision, scene registry and UI APIs before coding.
2. Define and test the waypoint data contract and browser-local persistence.
3. Implement route sampling and explicit `CLEAR` / `BLOCKED` / `UNVERIFIED` outcomes.
4. Add route display and player-facing waypoint controls without replacing existing working HUD/time features.
5. Implement scene-object world bounds and spatial inspection diagnostics.
6. Add targeted railway/spaceport and settlement/rail clearance reports using actual registered geometry.
7. Add repeatable camera bookmarks and survey report export if the core inspection layer is stable.
8. Add automated tests, update `TESTING.md`, and publish the release only after static checks pass.

Keep the repository on its existing `main` branch. Preserve all historical releases. If a v0.6.163 JavaScript release is produced, place it in the established `v-0-6-XXX/` folder with the exact filename `KEPLER-REACH_v0.6.163.js`.

## Automated acceptance criteria

### Waypoints and coordinates

- Known landmark coordinates round-trip through geographic/world conversions within documented tolerances.
- Antimeridian, pole, invalid-input and cross-body cases are tested.
- Waypoint create/list/rename/delete and persistence reload are tested.
- Corrupt, unsupported-version and invalid waypoint records are rejected or recovered without crashing.

### Route planner

- Flat unobstructed fixture returns `CLEAR`.
- Terrain slope exceeding the configured limit returns `BLOCKED`.
- A registered obstacle intersecting the sampled route returns `BLOCKED`.
- Missing terrain or collision data returns `UNVERIFIED`.
- Cross-body and malformed routes fail explicitly.
- Multi-leg distance aggregation and route deviation behavior are deterministic.
- Travel-time estimates are omitted or marked unavailable until a movement-speed model is supplied.

### Spatial inspection

- World-transformed bounds account for object rotation and parent transforms.
- Overlapping fixture objects are detected.
- Separated fixture objects report measured clearance in documented units.
- Missing bounds/registry data produce incomplete or `UNVERIFIED` results.
- Terrain penetration checks use the authoritative terrain profile/collision source.
- Railway/spaceport and settlement/rail checks identify the actual scene objects and never rely on hard-coded assumed positions.

### Regression and integrity

- Existing release integrity, syntax, time, calendar, astronomy and geography tests remain green.
- No previous versioned release is overwritten.
- Tests use disposable fixtures and do not add permanent game-world entities.
- CI results are recorded with exact run/commit references.

## Browser/gameplay acceptance

Automated tests are necessary but do not prove rendered or playable behavior. Before declaring this milestone complete, test in a real browser:

1. Load the game and confirm existing time synchronization/HUD behavior remains intact.
2. Create and save a waypoint, reload the page, and confirm it persists.
3. Navigate to multiple known destinations and compare displayed coordinates/distance/bearing with expected values.
4. Inspect route samples over flat ground, a slope and a known obstacle; confirm status and visualization agree.
5. Move off a route and verify deviation/recalculation without teleportation.
6. Inspect railway, spaceport and settlement geometry in the live scene; capture the actual measured report.
7. Restore camera bookmarks and confirm they do not move the player or alter the world.
8. Record browser, device/viewport, commit/release, test conditions and PASS/FAIL/NOT RUN outcome.

The previously observed two-browser clock agreement is recorded as PASS at the level described above. The longer uninterrupted drift test remains NOT RUN and must not be represented as passed.

## Completion gate — required before town/building reconstruction

Do not start the main Haven town/building rebuild until all of the following are true:

- Waypoint and coordinate acceptance tests pass.
- Route planner returns honest, repeatable status and distance results, with missing data represented as `UNVERIFIED`.
- Browser waypoint persistence and route behavior pass.
- Spatial inspection measures real scene geometry and reports incomplete coverage honestly.
- Railway/spaceport and settlement/rail clearance findings are documented from live geometry.
- Relevant automated tests and browser acceptance are recorded.
- A survey baseline exists so later town/railway changes can be compared against the original.

Once this gate passes, use the survey findings to produce the Haven master plan and then rebuild the town, railway interface, spaceport boundary and individual buildings. This plan does not authorize moving or deleting existing structures before their locations and dependencies have been measured.

## Reporting rules

Every verification item must be labeled `PASS`, `FAIL`, `NOT RUN` or `BLOCKED`. Keep automated test evidence separate from manual browser acceptance. Do not claim a route is safe, a clearance is adequate, a provider is live, or a feature works in-game unless the corresponding evidence exists.


## v0.6.163 implementation snapshot

The first implementation is now present in `KEPLER-REACH_v0.6.163.js`:

| Capability | Implementation status | Acceptance status |
|---|---|---|
| Browser-local waypoint store | Implemented | PASS — 85 automated tests; browser test NOT RUN |
| Terrain-sampled route model | Implemented | PASS — included in 85-test CI run; browser test NOT RUN |
| Runtime terrain slope sampling | Implemented against deterministic terrain profile | Automated contract covered; browser test NOT RUN |
| Obstacle checks | Registered solid-collider ray checks | Automated status logic covered; live collider coverage NOT RUN |
| Multi-leg route aggregation | Implemented | PASS — included in 85-test CI run |
| Route deviation measurement | Implemented against sampled route points | PASS — included in 85-test CI run |
| Spatial scene bounds | Registered world entities, colliders and walkable surfaces | Browser survey NOT RUN; actual registry coverage unverified |
| Railway/spaceport and settlement/rail comparison | Category-based broad-phase AABB checks | UNVERIFIED until live category coverage is confirmed |
| Camera bookmarks | NOT IMPLEMENTED | NOT RUN |
| Scene-wide geometry completeness | NOT IMPLEMENTED; report explicitly says `coverageComplete:false` | BLOCKED pending registry coverage |

Important implementation limits:
- Waypoints are local to the browser profile; they do not sync between clients.
- The route planner uses great-circle surface samples and authoritative terrain slope. It does not yet solve around obstacles or search for alternate paths; a detected obstacle produces `BLOCKED`.
- `CLEAR` means sampled terrain and the currently registered collider set passed at the declared resolution. It is not a guarantee against unsampled or unregistered geometry.
- Travel-time estimates remain unavailable until a validated movement-speed model is integrated.
- Spatial categorization depends on registered entity IDs, names, and tags. Missing category matches produce `UNVERIFIED`, not a fabricated clearance.
- AABB comparisons are a first-pass broad phase; rotated geometry and actual mesh intersections need deeper confirmation.

This is an initial functional implementation, not completion of the full milestone gate. Do not start town/building reconstruction until the live browser survey and registry-coverage gaps are addressed.


### Automated verification result

<code>PASS</code> GitHub Actions run [48726904212](https://github.com/komfypools/KPR_Frontier/actions/runs/48726904212), commit `4255ac96cc5358ea2169abef35338331450f2cf2`: **85 tests passed, 0 failed**. This covers syntax/release integrity and deterministic model tests. It does not constitute browser/gameplay acceptance or prove complete scene registration.
