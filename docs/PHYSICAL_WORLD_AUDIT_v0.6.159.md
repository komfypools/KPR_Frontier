# KEPLER REACH — Physical World, Spatial Systems and Gameplay Audit

**Audit target:** `main` / `v0.6.159`  
**Audited release:** `v-0-6-XXX/KEPLER-REACH_v0.6.159.js`  
**Source blob:** `5a6c1db43b8d8006c5c7a3749e89fa805571a043`  
**Status:** source-grounded focused audit of Haven settlement, railway/spaceport geometry, character embodiment, world time, coordinates and navigation. Browser gameplay and visual acceptance remain NOT RUN.

## Executive conclusion

The immediate development priority should be the physical game world: a coherent, walkable Haven settlement with real buildings, usable interiors, embodied named NPCs, a legible street plan and transportation infrastructure that does not intersect buildings or protected spaceport areas.

The existing code contains substantial procedural geometry and several useful shared-world services, but important named locations remain placeholders. Current structural acceptance checks do not prove that the rendered world is spatially coherent or playable.

## Confirmed source findings

### Haven settlement and buildings

- `createHavenSettlement()` is anchored at latitude 0.12 radians and longitude 0.08 radians (source lines 8983–8995).
- The main promenade tile loop is disabled by `i < 0`; it creates no promenade sections (9073–9080).
- `createShopBillboard()` builds a single box body, roof and sign rather than a complete shop shell (9082–9097).
- Moon Man's Rx and Sancho's Armory are both instantiated with that billboard helper (9099–9100).
- The generic `buildingSpecs` array is empty, so its building-construction loop creates no buildings (9170–9188).
- The settlement contains many decorative props, a plaza, paths, street-grid slabs, a cinema and a dance venue, but the source does not establish a coherent, complete building/parcel plan.
- The dance house is a more developed open-front structure with a floor, walls, roof, props and DJ geometry (9102–9117), but its proprietor is not physically embodied.

**Assessment:** major physical-world redesign required. Do not treat signs, billboards or decorative props as completed buildings.

### Named character embodiment

- Sancho is registered with `getBody: () => null` (16568–16573).
- Moon Man is also registered with `getBody: () => null` (16562–16567).
- Their spawn handlers position the player at the shop frontage, but do not create or retrieve an NPC body.
- The generic character-claim path supports a body getter and spawn handler, but a null body does not produce an embodied shopkeeper (16454–16503).
- Benis has a body getter backed by the Last Stop dock scene (16549–16561).

**Assessment:** Sancho and Moon Man need persistent scene NPC bodies with stable IDs, transforms, animation/idle state, schedule bindings, collision/support behavior and interaction anchors. Character identity registration alone is not embodiment.

### Railway and spatial conflicts

- The Haven equatorial frontier uses a 330-unit planet radius, a 48-unit-wide landbelt, 4.6-unit track gauge and a continuous circumferential route (frontier factory around 13684–13828).
- The railway is built around the equator, with rail runs offset only by half the track gauge (13887–13929).
- L'Astrolabe is placed at latitude 0.02 radians and longitude 1.75; its deck is 76 by 56 units (10460–10468).
- At a 330-unit radius, the port centre is only about 6.6 units from the equator. Its deck therefore overlaps the equatorial railway/landbelt corridor by design geometry, not merely by a visual placement coincidence.
- The settlement anchor at latitude 0.12 radians is about 39.6 units from the equator. Its broad footprint and the 48-unit landbelt require an explicit surveyed separation/crossing design.
- Six stations are distributed evenly around the circumferential route (14430–14463).
- The train advances at 8.5 units/second, dwells at stations, and is advanced from the render-loop delta (13716–13724; 14825–14870).
- The railway acceptance check verifies bridge parts, train passenger attachment, gangways, platforms and support registration (14035–14118). It does not perform a complete route-vs-building/spaceport clearance survey.
- Bridge vessel passage logic uses centre-distance thresholds and explicitly documents missing swept-hull collision and other gameplay limitations (14118, 14186–14221).

**Assessment:** railway right-of-way and station/port/settlement placement need a shared spatial layout model and geometric clearance tests. Do not patch this by visually nudging the train.

### Time and simulation

- Haven's six-hour day, 360-day year, axial tilt, seasonal astronomy, fixed epoch and calendar conversion are implemented as deterministic models and exposed through the public API.
- The UTC authority client exists, but starts only when the host page defines `window.KEPLER_WORLD_TIME_AUTHORITY_URL` (17998–18005).
- The committed Worker is not proof of a deployed endpoint; the repository testing documentation says it is not deployed and no live endpoint is configured.
- When synchronized, Haven orbital and spin transforms derive from the world timestamp; when unsynchronized, legacy frame-delta animation remains active; stale samples freeze shared transforms (875–894).
- The render loop caps frame delta at 0.05 seconds and still calls movement, train, fauna, performer and other updates from the render loop (15257–15307).
- The fixed-step scheduler exists as a tested factory but is not wired into live movement/train/collision updates.
- The daily schedule evaluator exists, but no NPC or business schedule is populated and consumed by the game (documented v0.6.159 implementation; source API at 17887–17890).

**Assessment:** calendar and astronomy math are useful foundations; live shared-time deployment, physics integration and world-time-driven daily life remain incomplete.

### Coordinates, navigation and spatial testing

- Terrain APIs document metres/approximately one world unit per metre and accept body/direction or body/position queries (17559–17564).
- World entity transforms support explicit local or world-space position/quaternion/rotation updates (619–638).
- Player state exposes a world-space position, up and forward vectors, a location summary, nearby entities, destinations and physical-interaction diagnostics (16690–16717; 16737–16767).
- Destination entries contain world-space position, distance and bearing (16645–16661).
- The current location summary identifies nearby celestial bodies and some station/structure bounds, but does not provide a complete reusable geographic coordinate contract with latitude/longitude, datum, body-local coordinates and transform epoch.
- No complete route planner, saved camera observation/bookmark schema, or repeatable spatial-overlap acceptance harness was found in the reviewed API sections.

**Assessment:** strong foundations for inspection, but insufficiently formalized for reliable town planning and repeatable visual testing.

## Required development sequence

1. **Spatial survey and test tools:** formalize body/geographic/body-local/world coordinate conversions; expose named landmark transforms; add route/clearance/overlap reports; add camera bookmarks and repeatable observation records.
2. **Haven master plan:** define settlement districts, street hierarchy, parcels, pedestrian routes, vehicle routes, railway right-of-way, station locations, spaceport safety zones, terrain constraints and building footprints in one data-driven layout.
3. **Transportation corrections:** move/re-route the railway or relocate conflicting infrastructure according to the master plan; add route-vs-footprint and clearance acceptance tests.
4. **Building construction framework:** reusable building shells with real wall sections/openings, doors, windows, roofs, floors, interiors, collision, walkable surfaces, lighting, signage, interaction anchors and stable IDs.
5. **Named locations:** rebuild Sancho's Armory and Moon Man's Rx as complete buildings; develop the dance house and other key venues to the same physical acceptance standard.
6. **NPC embodiment:** create Sancho, Moon Man and Whizz as actual scene characters; verify bodies, stable identities, spawn/claim/release, idle behavior, navigation/interaction and schedule hooks.
7. **Time activation:** deploy/configure the shared UTC authority and prove cross-client synchronization; then connect schedule and coarse offline progression to world time.
8. **Gameplay integration:** introduce fixed-step physics carefully and validate walking, collisions, moving supports, train boarding/riding, doors, interiors and vehicles.
9. **Browser acceptance:** test at saved camera checkpoints and publish PASS/FAIL/NOT RUN/BLOCKED evidence. Automated source/unit tests must not be presented as proof of visual or live gameplay.

## Acceptance principles

- No named shop is complete without a traversable entrance, interior, windows/openings, collision/support behavior, lighting and interaction point.
- No named NPC is complete without an actual body in the scene and a stable identity/body binding.
- No road, rail, building, landing pad or port may overlap another protected footprint unless the intersection is an intentional, tested crossing.
- Coordinate records must identify their body, frame, units, datum and timestamp/transform epoch.
- A camera observation must be reproducible from its stored position, orientation, FOV, viewport and world timestamp.
- The same world timestamp must produce the same calendar/astronomy state on every client.
- Every acceptance result must be labelled PASS, FAIL, NOT RUN or BLOCKED.

## Verification status

The repository's `TESTING.md` records 64 tests passed and 0 failed for v0.6.159. Those are static and deterministic/service-contract tests. This audit has not run a live browser, deployed the time Worker, measured visual overlap in a rendered scene, or verified multiplayer behavior. Those remain NOT RUN.
