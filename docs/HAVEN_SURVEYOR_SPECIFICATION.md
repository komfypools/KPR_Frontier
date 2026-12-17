# Haven Surveyor Specification

**Project:** KEPLER REACH / Haven Equatorial Frontier  
**Repository:** `komfypools/KPR_Frontier`  
**Branch:** `main`  
**Design baseline:** `v-0-6-XXX/KEPLER-REACH_v0.6.177.js`  
**Status:** v0.6.191 — coordinate navigation, object identification, selectable nearby registered structures/vehicles, two-point measurements, persistent field notes and JSON evidence export implemented; status rendering and coordinate-error recovery polished  
**Related documents:** [Haven Spatial Reference System](HAVEN_SPATIAL_REFERENCE_SYSTEM.md), [Physical Environment Redesign Masterplan](HAVEN_PHYSICAL_ENVIRONMENT_REDESIGN_MASTERPLAN.md), [Full Code Audit](audits/KEPLER_REACH_FULL_CODE_AUDIT_v0.6.177.md)

---

## 1. Purpose

Haven Surveyor is the in-game spatial instrument for understanding and documenting the physical world. It must let the user and collaborating agents point at a feature, identify it, read its exact location and dimensions, measure relationships, and create a reproducible evidence record.

It is not initially a world editor. The first release is read-only except for saving survey bookmarks/notes to a local exportable record. It must not silently move, resize, delete or rebuild world objects.

The Surveyor has two coordinated interfaces:
1. **Survey HUD:** coordinates, selected feature identity, physical status and measurements.
2. **Survey tool:** pointer/raycast selection, measurement anchors, grid visualization and evidence capture.

## 2. Existing runtime foundation and limits

v0.6.177 already exposes `KeplerReach.spatialInspection.inspect()`, `audit()`, `compareBounds()`, `analyze()`, `exportJSON()` and `downloadJSON()`. The inspector resolves many hits to logical roots and reports registered entities, world bounds, dimensions, collision/walkable state and camera pose.

However, the current inspector explicitly reports incomplete coverage:
- registered inventory is not the complete render scene;
- unregistered scene objects are not fully classified;
- AABB overlaps are broad-phase findings;
- mesh inventory is descriptive, not triangle-level collision validation;
- InstancedMesh instances are not expanded into individual feature records;
- feature metadata may be absent or incomplete.

The Surveyor must preserve these limitations in the UI and export schema. Do not show a global green “all clear” state from partial coverage.

Source: [Spatial inspector implementation and coverage declaration](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17240-L17305)

## 3. User workflows

### 3.1 Identify a feature

1. Enable Surveyor.
2. Aim at a visible object and select it.
3. Resolve the hit mesh to its logical building/site/infrastructure root.
4. Display stable ID, type, name, parent chain and confidence.
5. Show geographic, body-local and world-space location.
6. Show dimensions, bounds, orientation and physical registration.

### 3.2 Locate by coordinates

1. Enter body + latitude + longitude + altitude, or a stable feature ID/waypoint.
2. Resolve and display the target's location.
3. Preview a camera inspection location and/or route.
4. If player navigation is later supported, show route assurance and request explicit user approval before taking control.

Camera navigation and player movement must be separate actions and separately labeled. No teleportation in the ordinary Surveyor workflow.

### 3.3 Measure

1. Select a point on a surface.
2. Set one or more measurement anchors.
3. Read straight-line distance, ENU deltas, vertical difference, slope and heading.
4. Save measurement with frame/origin metadata.
5. Optionally associate the measurement with selected feature IDs.

### 3.4 Record a finding

1. Select a feature or location.
2. Add a short note and issue category.
3. Capture screenshot(s) with the active camera pose.
4. Export a survey record and associated evidence manifest.
5. Attach the record to a GitHub audit/report later.

## 4. HUD layout

The HUD should be compact and collapsible. It must not obscure normal gameplay or take over the screen by default.

### 4.1 Always-available compact strip

- active body ID;
- latitude / longitude;
- terrain-relative altitude;
- region ID;
- selected feature ID (shortened in the HUD, full ID in details);
- survey mode indicator.

### 4.2 Expanded details panel

**Location**
- canonical body ID;
- geographic coordinates;
- region ID and bounds;
- body-local XYZ;
- world XYZ;
- active ENU origin and East/North/Up coordinates;
- heading and orientation.

**Selected feature**
- stable logical ID;
- display name and kind;
- parent ID chain;
- world transform and local transform;
- world AABB and dimensions;
- mesh/instance identity where relevant;
- selection confidence and resolution path.

**Physical**
- One World entity present/absent;
- collision required/registered/unknown;
- walkable required/registered/unknown;
- support surface ID;
- collider proxy IDs and logical owner;
- access/door state if a future content definition provides it;
- last observed physics/cache revision if exposed.

**Evidence**
- baseline release/source blob;
- capture/session ID;
- timestamp;
- camera pose;
- screenshot references;
- notes and issue tags.

## 5. Tool modes

### 5.1 Observe

Default mode. Shows player coordinates and selected feature details. No world mutation.

### 5.2 Regional grid

Displays existing 30° geographic region boundaries and region labels. This is for large-scale orientation only. It is not a construction grid.

### 5.3 Local metric grid

Displays a tangent ENU grid relative to a named survey origin. Spacing is configurable (100 m, 10 m, 1 m, 0.1 m presets plus custom value). The panel always shows the active origin ID and grid spacing.

### 5.4 Measure

Allows one-point, two-point and multi-point measurement:
- point-to-point distance;
- East/North/Up deltas;
- horizontal distance;
- vertical difference;
- heading/bearing;
- slope/grade;
- approximate object dimensions;
- clearance between selected bounds.

A measurement must identify whether it is Euclidean world distance, geodesic surface distance, vertical terrain-relative difference or ENU component distance.

### 5.5 Construction survey (future read-only preview)

Displays parcel/site footprints, setbacks, placement envelopes, circulation corridors and utility reservations from authored definitions. This mode does not place objects in v1.

## 6. Selection and logical identity resolution

A raw raycast hit is a mesh, not necessarily a building. Resolve selection in this order:

1. exact One World identity on the hit object;
2. explicit `logicalEntityId` / feature-root metadata on the hit object;
3. nearest registered ancestor with an allowed logical kind;
4. explicit component-to-root mapping supplied by the construction definition;
5. unresolved scene-object record with mesh UUID/name and ancestry.

Do not assume the nearest `krSolidRoot` is always the correct building root. The new construction schema should provide an explicit logical-root pointer for every render component, collision proxy and interaction anchor.

Display the resolution method and confidence:
- `exact-entity`;
- `explicit-component-owner`;
- `registered-ancestor`;
- `unresolved-mesh`.

Never invent a stable feature ID from a Three.js UUID. UUID can be retained as session-scoped diagnostic identity only.

## 7. Measurement rules

- All internal distances are metres (current world scale: one world unit per metre).
- Display units may be metres or kilometres; exported values remain SI.
- Bounds must include the frame: `worldAabbM`, `objectLocalBoundsM`, etc.
- AABB overlap is only a broad-phase result. One World physical tags are not proof of solver membership: v0.6.177's `registerPhysicalEntity()` adds semantic tags but does not itself add a mesh to the movement solver's collider/support arrays.
- For rotated buildings and infrastructure, report OBB or transformed local bounds where supported.
- Triangle-level intersection is a separate validation operation, not implied by a Surveyor measurement.
- Terrain slope uses terrain normal; gravity-up/radial-up must be reported separately where they differ.
- ENU measurements require a persisted origin and a documented polar convention.

## 8. Proposed public API

The API below is a target design, not an existing v0.6.177 API.

```js
KeplerReach.surveyor = {
  describe(),
  status(),
  enable(options),
  disable(),
  setMode(mode),
  selectAt(screenPoint),
  selectEntity(featureId),
  clearSelection(),
  coordinates(position?, options?),
  setSurveyOrigin(origin),
  grid(options),
  measurePoint(position, options),
  measureBetween(a, b, options),
  inspectSelection(),
  addNote(note),
  saveBookmark(options),
  captureEvidence(options),
  exportRecord(options),
  exportBundle(options)
};
```

### 8.1 API safety rules

- `enable/disable`, mode and selection are local UI state.
- `selectEntity` is read-only and must not mutate world state.
- `coordinates` returns explicitly labeled frames.
- `grid` changes only Surveyor visualization.
- measurement calls do not alter transforms.
- bookmark/note writes are local to the current browser unless explicitly exported.
- evidence capture does not claim that GitHub has received an artifact until upload/archive confirmation exists.
- no camera movement or player control occurs unless explicitly requested through a separate API.

## 9. Export bundle

Proposed bundle schema: `kepler-haven-survey-bundle/1`.

Contents:
- `manifest.json` — baseline, session, capture timestamp, tool version, coverage.
- `records/*.json` — individual feature/location/measurement records.
- `screenshots/*` — screenshot images, with IDs referenced by records.
- `notes.md` — human-readable survey log.
- `checks.json` — registration, bounds, collision and support checks.
- `checksums.json` — SHA-256 for every bundle file.

Every record should carry:
- release and source blob;
- canonical body and region ID;
- stable feature ID if available;
- coordinate frame and units;
- camera pose and viewpoint;
- confidence/evidence type;
- limitations and unresolved fields.

The current browser download/export capability should be reused only after its lifecycle and archive workflow are verified. SpaceTool's existing GitHub Actions pipeline can validate/retain survey bundles, but the Surveyor should not assume direct arbitrary file writes from an external browser agent.

## 10. Evidence and coverage states

Use explicit statuses rather than a single pass/fail:
- `verified` — directly confirmed by source/runtime evidence within declared scope;
- `observed` — live visible/registered observation;
- `inferred` — derived from hierarchy or metadata, not independently confirmed;
- `unverified` — data unavailable or outside coverage;
- `warning` — a measurable issue needs investigation;
- `failed` — a defined acceptance criterion was tested and failed.

A survey bundle must include coverage metadata:
- registered entities inspected;
- scene meshes inspected;
- instanced objects expanded or not;
- colliders inspected;
- walkable surfaces inspected;
- bounds/intersections method;
- objects omitted due to limits;
- any raycast/occlusion/mesh-level checks not performed.

## 11. Performance requirements

The Surveyor must remain inexpensive:
- off by default;
- no full scene traversal every frame;
- coordinate HUD refresh at a bounded low rate;
- selection raycast only on explicit user input or controlled pointer movement;
- cache stable feature/parent metadata;
- update transforms only for selected/nearby features;
- grid geometry pooled and updated only when origin/spacing/mode changes;
- no duplicate collider registry or second world transform system;
- avoid per-frame allocations in the render loop;
- export/serialization occurs on demand, not continuously.

Measure overhead with Surveyor off/on on both desktop GPU and software-rendered browser sessions. Report CPU, frame time, memory and draw-call impact where instrumentation allows.

## 12. Acceptance tests

1. Selecting a building mesh resolves to the correct stable building ID.
2. Selecting a collider proxy resolves to its logical owner, not a generic collider.
3. Selecting an unregistered decorative mesh reports unresolved identity rather than inventing a feature.
4. Coordinate readouts match `KeplerReach.geography.at()` and terrain samples.
5. Body-local/world transforms round-trip through rotated parent hierarchies.
6. ENU axes and grid remain stable at equator, mid-latitudes and near poles.
7. Measurement results identify frame and unit and are repeatable.
8. Hidden/invisible objects are not accidentally selected unless an explicit diagnostic mode is active.
9. InstancedMesh selection reports instanceId where the raycaster provides one and maps to a deterministic generated feature key only if a generator definition supplies it.
10. Survey export includes baseline, source blob, timestamp, frame labels, coverage and checksums.
11. Surveyor off/on overhead is measured and stays within an agreed budget.
12. No Surveyor action changes player, vehicle, camera or world transforms unless a separately authorized navigation/camera action was explicitly invoked.

## 13. Implementation order

1. Finish source audit of spatial inspector, selection/raycast APIs, public exports and cleanup.
2. Finalize canonical body IDs and region identity contract.
3. Define feature component-to-root identity metadata.
4. Implement compact read-only HUD using existing geography/spatial APIs.
5. Implement selection and logical-root resolution.
6. Implement local ENU origin and regional/local grids.
7. Implement measurement anchors and dimension/clearance tools.
8. Implement survey records, notes and evidence bundle export.
9. Connect bundle validation and archival to existing SpaceTool workflow.
10. Add live acceptance and performance benchmarks.

---

## Appendix A — Related source and project records

- [Spatial inspector](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17240-L17305)
- [Geography and navigation API](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L18902-L18925)
- [Haven spatial reference system](HAVEN_SPATIAL_REFERENCE_SYSTEM.md)
- [Full source audit](audits/KEPLER_REACH_FULL_CODE_AUDIT_v0.6.177.md)


## 14. v0.6.181 implementation status

The first in-game Surveyor is integrated into the existing collapsible 🔭SpaceTool📐 panel in v-0-6-XXX/KEPLER-REACH_v0.6.181.js.

Implemented:
- Live player readout: canonical body, latitude/longitude, terrain-relative altitude, body-local XYZ, world XYZ, geographic region and a clearly labelled 100 m body-local Cartesian cell index.
- Coordinate entry for Haven and Luna, with a current-location fill action.
- SEND / GO TO resolves the entered geographic coordinate through the existing HavenCoordinateModel, deterministic terrain profile and rotating body transform, then moves the inspection camera to a stand-off position aimed at the exact target. It does not teleport the player or change gameplay movement state.
- Identify mode raycasts a clicked visible scene object, resolves registered One World ancestry where available, and records stable ID or explicitly unresolved/session-only identity, parent chain, instance ID, hit position, geographic location, world AABB, dimensions and direct collider/walkable membership indicators.
- Field notes and browser-local JSON download combining runtime/release/session, current player coordinates, selected object, notes, coordinate semantics and explicit coverage limitations.
- Identify pointer listener is removed during panel teardown.

Known limits:
- The 100 m cell is a body-local Cartesian index, not a tangent ENU construction parcel grid. The geographic 30° region ID is shown separately.
- Camera Go To is a visual inspection navigation action, not player teleportation.
- Object selection is a single visible raycast hit. InstancedMesh identity is reported only when Three.js supplies instanceId; it does not mint permanent instance feature IDs.
- AABB is broad-phase bounds only. Collider/walkable indicators show direct membership for the resolved root or hit object; they are not proof of solver-level collision correctness.
- The export is downloaded locally by the browser. It is not automatically uploaded to GitHub.
- Automated headless Chromium acceptance has passed in the live CyTube room. This validates the desktop browser path; mobile touch layout and actual user-session use remain separate checks.

Automated contract tests: tests/surveyor-ui.test.cjs plus the full npm test suite. Evidence classes must remain separate: syntax/static source checks do not prove successful live interaction.


## 15. Live browser acceptance — passed

GitHub Actions run #10:
https://github.com/komfypools/KPR_Frontier/actions/runs/49054506787

The Playwright runner opened the actual CyTube room at https://cytu.be/r/Kepler-Frontier. The room initially loaded v0.6.180; the runner cleanly destroyed that runtime and injected the checked-out v0.6.181 release file into the same live page. Therefore this validates the v0.6.181 game code and UI in the real CyTube page, but does not claim that the channel's persistent script URL has already been changed to v0.6.181.

Acceptance checks all passed:
- Runtime reports v0.6.181 and exposes camera navigation and spatial inspection.
- SpaceTool top-bar toggle is visible; panel expands and all Surveyor controls are present.
- Live location readout displays Haven latitude/longitude, altitude, body-local XYZ, world XYZ, 100 m body-local cell and region ID.
- Coordinate Go To navigates the inspection camera to Haven 0°, 0°, altitude 25 m and reports ARRIVED, aimed at the requested coordinate.
- Identify mode responds to a world click and resolves a registered object ID, name, type, hit position, dimensions and geographic position. The automated center-screen probe selected the registered Haven planet entity; it did not yet validate a specific building selection.
- JSON export downloads successfully, contains the live player location, selected-object record and notes, and parses as kepler-haven-survey-record/1.
- Screenshot evidence of the expanded panel was captured.
- No uncaught browser page errors were recorded.

The live test exposed and fixed a real UI defect: contextual HUD filtering set the SpaceTool toggle to display:none on every update because it was not treated as a persistent control. The runtime now explicitly preserves worldInfoToggle in every movement mode, and tests/surveyor-ui.test.cjs protects that behavior.

Browser evidence artifact:
surveyor-browser-acceptance-49054506787 (GitHub Actions run #10, retained 30 days).

The final successful report is artifacts/surveyor-acceptance/report.json inside that artifact. The acceptance runner treats the final screenshot as supplemental evidence so renderer screenshot timeouts cannot invalidate successful functional checks.


## 16. Surveyor accuracy and usability improvements — v0.6.182

The v0.6.182 pass improves the first in-game Surveyor without changing player movement or world simulation:

- The SpaceTool panel is wider and has a taller, still bounded scroll area; coordinate fields and notes have accessible labels and the Identify toggle exposes its pressed state.
- Go To rejects blank and non-finite coordinate input rather than silently interpreting an empty field as zero. Latitude and longitude controls expose their valid ranges.
- Object picking excludes objects hidden anywhere in the ancestor chain and objects whose materials are all invisible.
- Geographic body assignment compares the hit point's radial distance against each body's sampled terrain surface. It no longer chooses a body merely because its centre is closer. Points more than 50 km from either sampled body surface are explicitly left geographically unresolved.
- Identity resolution records whether the hit was an exact registered entity, an explicit component owner, a registered ancestor, or an unresolved mesh. Confidence is high, medium or none accordingly. A Three.js UUID is never presented as a stable world ID.
- Collider and walkable membership are checked through the selected object's ancestry. This remains registration evidence, not proof of collision solver behavior.
- Object dimensions are explicitly described as world-axis-aligned bounding-box extents, not oriented physical dimensions.
- Survey exports use schema `kepler-haven-survey-record/2` and declare these limits.

These changes are source-level improvements pending the v0.6.182 automated static and live-browser acceptance runs. The existing live-browser test's centre-screen selection is not, by itself, evidence of accurate building selection.


## 17. Field inspection workflow — v0.6.183

The Surveyor is the primary in-game interface for collaborative inspection of specific world locations. The separate legacy guided viewpoint calibration panel is no longer automatically mounted in the game display; its calibration API and evidence-validation pipeline remain available for explicit use, but the player-facing inspection flow is the Surveyor.

### Operator workflow

1. The project author supplies a named target, body, latitude, longitude and terrain-relative altitude. Stable feature ID and a short description are included when available.
2. The operator enters the coordinates in Surveyor and uses **GO TO**. This moves only the inspection camera to a stand-off position aimed at the requested coordinate; it does not teleport the player.
3. The operator enables **IDENTIFY OBJECT** and clicks the visible feature. The report records stable identity when resolvable, otherwise an explicitly unresolved/session-only identity, plus hit position, geographic location, bounds and dimensions.
4. The operator enables **MEASURE DISTANCE** and clicks two visible points. The tool records both world-space anchors, straight-line Euclidean distance, horizontal XZ component and vertical Y delta in metres. Multiple spans can be recorded in one inspection.
5. Field notes are retained locally in the browser between panel closes/reloads on the same origin. Notes are not synchronized to the game room or GitHub; the operator includes them in the export.
6. **EXPORT SURVEY JSON** downloads a machine-readable inspection record containing runtime/room identity, live player location, entered inspection target, selected feature, measurements, notes, camera pose, coordinate semantics and declared coverage limitations.
7. The operator sends the JSON to the project author with any separate screenshots. The author uses the coordinates, stable ID, measurements and notes to make a targeted change and returns an updated target/report for reinspection.

### v0.6.183 implementation and limits

- The legacy calibration widget is no longer auto-installed each render frame, so its “guided viewpoint capture” button and instructional text no longer appear in the game display. The underlying API remains callable explicitly for historical calibration workflows.
- Surveyor modes are mutually exclusive: Identify and Measure cannot both consume the same pointer event.
- Two-point measurement is a straight-line world-space distance, not terrain-following/geodesic distance, path distance, an oriented building dimension, or a collision-clearance proof. The exported coordinate frame and method are explicit.
- Notes are stored in browser localStorage under a Surveyor-specific key. They are local to that browser profile/origin and are not a shared collaboration channel. Export before clearing browser data or changing browsers.
- JSON export schema is `kepler-haven-survey-record/3`; it includes entered target coordinates, camera pose and an array of measurement records. The export remains a local browser download and is not automatically uploaded to GitHub.
- The browser acceptance test now exercises coordinate navigation, blank-coordinate rejection, object identification, two-point measurement, note retention in the export and JSON schema. Mobile touch usability and an operator-run inspection of a specific building remain separate acceptance items.


## 18. Measurement and export acceptance hardening — v0.6.184

The v0.6.183 live browser acceptance passed against the actual CyTube page. Its initial two-point probe clicked the same pixel twice and therefore recorded a valid but zero-length measurement. v0.6.184 strengthens the acceptance probe to click distinct screen positions and rejects a result of 0.01 m or less. It also verifies that field notes survive collapsing and reopening the Surveyor panel.

Exported inspection targets now preserve blank coordinate fields as `null` rather than converting an empty string to numeric zero. This prevents an incomplete target from being misrepresented as a deliberate coordinate. The acceptance runner restores and verifies the test target before export.

The live acceptance still selects a registered scene object (the automated centre-screen probe resolves the Haven body/planet). A specific user-created building has not yet been selected by the automated test; building-level selection and a real operator measurement of a building remain manual acceptance tasks.


## 19. Measurement pointer diagnostics — v0.6.185

The v0.6.184 live acceptance could acquire two raycast hits but reported identical world-space points even when Playwright clicked different screen pixels. v0.6.185 switches NDC calculation to canvas-local `offsetX/offsetY` when available (with client-coordinate fallback) and records each measurement anchor's screen pixel, normalized canvas point and ray direction. The live acceptance now requires distinct normalized pointer coordinates, distinct rays and a non-zero world distance. This makes the underlying issue observable instead of accepting a zero-length result.


## 20. Pointer-lock interaction fix — v0.6.186

The v0.6.185 live browser probe confirmed that repeated Playwright clicks at different requested coordinates were delivered to the canvas at the same screen coordinate and produced identical ray directions and world points. This is consistent with the game's pointer-lock interaction mode keeping the pointer centred. Surveyor now exits pointer lock when Identify or Measure mode is enabled, switches the canvas cursor to a crosshair, and restores the normal cursor when both modes are off. The user can then click distinct visible world points without the game recentering the pointer. The export retains screen-point and ray-direction diagnostics so future measurement tests can prove that anchors are distinct.


## 21. Pointer-lock reacquisition guard — v0.6.187

The v0.6.186 live acceptance still observed the browser delivering repeated clicks at the viewport centre after the one-time pointer-lock exit. v0.6.187 adds a `pointerlockchange` guard that exits any lock reacquired while Identify or Measure mode is active, and removes the guard on Surveyor teardown. Each measurement anchor now records whether pointer lock was active and the pointer movement delta. Acceptance requires pointer lock to remain inactive during both picks, distinct screen points/rays, and a non-zero measured distance.


## 22. Standard pointer coordinates and controlled browser probe — v0.6.188

The v0.6.187 acceptance still received viewport-centre coordinates from Playwright's mouse device despite pointer lock being inactive. v0.6.188 uses the standard `clientX/clientY` coordinates relative to the canvas rectangle (rather than relying on `offsetX/offsetY`) while retaining the pointer-lock guard. The browser acceptance now dispatches two controlled PointerEvents with distinct client coordinates directly to the actual renderer canvas. It verifies distinct normalized points/rays, inactive pointer lock and a non-zero world-space distance. This isolates the Surveyor raycast/measurement path from the headless browser's mouse-position behavior.


## 23. Nearby registered-object discovery — v0.6.189

A raycast can legitimately hit the planetary surface even when the operator is visually aiming at an object that is not individually registered or whose render mesh is not pickable. v0.6.189 adds a nearby-entity query around both the Go To target and the latest identified surface point. The Surveyor panel lists up to 12 nearby registered structures, vehicles and objects with stable IDs, kinds and distances. Selecting a row sets the active inspection target to that registered entity and exports its world position, identity, available bounds and collision/walkable tags.

The JSON record also carries the nearby registered-entity shortlist and the search centre/radius. If no registered objects are in range, the UI explicitly says so rather than pretending the planetary surface hit is a building. This keeps unregistered scene meshes distinguishable from stable world entities.


## 24. Nearby object shortlist quality and stable selection acceptance — v0.6.190

The v0.6.189 live browser probe discovered nearby stable entities at the target coordinate, including a railway station, bridge and train tender, alongside support-surface helper entities. v0.6.190 removes support-surface and solid-collider helpers from the default nearby shortlist so the operator sees meaningful structures, vehicles and objects first. The live acceptance now selects the first nearby registered entity and requires the exported record to preserve its stable ID and `nearby-registered-entity` identity resolution. This directly exercises the intended workflow of navigating to coordinates, choosing the actual building/vehicle, measuring and exporting actionable evidence.


## 25. Inspection status and coordinate-error recovery — v0.6.191

The nearby-entity selection status now renders as actual multiline text rather than escaped newline characters. Coordinate validation errors clear as soon as the operator edits a field, returning the status to “Coordinates updated. Ready to navigate.” This prevents an old validation error from remaining visible after the inputs have been corrected.


## Surveyor evidence and performance acceptance — 2026-12-17

The development candidate now emits the kepler-haven-survey-record/4 record. The v4 record explicitly separates:
- geographic coordinates (latitude/longitude and altitude above deterministic terrain),
- body-local metre coordinates (relative to the rotating body's centre), and
- world metre coordinates (runtime world origin).

Selected entities carry their canonical stable ID and both body-local and world position references. Two-point measurements identify both endpoints as world-frame metres. The source section identifies the versioned runtime file; the automated acceptance manifest adds the exact Git commit and Git blob SHA.

Coverage is deliberately declared incomplete. The record states that the inspection is limited to registered One World entities and pickable scene meshes; unregistered scene objects are excluded, AABBs are broad-phase bounds, and triangle-level collision/penetration is not claimed. Evidence is classified as measured, observed, inferred, or unverified rather than presenting inferred terrain/profile data as direct observation.

A read-only RUN PERFORMANCE CHECK control measures 120 animation-frame intervals and five spatial-inspection calls with the Surveyor collapsed and expanded. It records p50/p95/mean/max timings, WebGL draw calls/triangles/geometries/textures when exposed, JavaScript heap values when the browser exposes them, and active entity/collider/walkable counts. Reference budgets are derived from 60 Hz (16.667 ms), 30 Hz (33.333 ms), and a 100 ms on-demand inspection response target. The export records the measurements and budget results; it does not infer hardware capabilities when a metric is unavailable.

**Acceptance boundary:** CI browser measurements describe the software-rendered Chromium runner. They do not substitute for a hardware-GPU measurement in the user's local desktop browser. The v4 schema is docs/schemas/kepler-haven-survey-record-v4.schema.json; candidate browser acceptance verifies the export and performance report before release.
