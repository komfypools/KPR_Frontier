# Haven Live Spatial Audit — 2026-12-11

## Capture provenance

- Live target: `https://cytu.be/r/Kepler-Frontier`
- GitHub Actions run: [48891608662](https://github.com/komfypools/KPR_Frontier/actions/runs/48891608662)
- Captured at: `2026-12-11T22:44:03.737Z`
- Runtime release: `0.6.174`
- Runner: `spacetool-playwright-capture/1`
- Browser: headless Chromium; SwiftShader requested (software rendering)
- Archived machine report: [haven-spatial-2026-12-11T22-44-03-737Z.json](../reports/spatial/haven-spatial-2026-12-11T22-44-03-737Z.json)
- Workflow result: success; report validated and committed to `main`; artifact uploaded.

This is the first successful capture from the actual CyTube room. It is not a hand-authored or mocked report. The browser loaded the room, handled the CyTube third-party-script permission prompt, called the live `KeplerReach.spatialInspection.inspect()` API, validated the returned JSON, and archived it.

## Scope and coverage

The report inspected 1,479 registered objects representing 2,003 active world entities:

| Inventory | Count |
|---|---:|
| Railway entities | 846 |
| Spaceport entities | 22 |
| Settlement entities | 90 |
| Declared buildings | 3 |
| Registered solid colliders | 402 |
| Registered walkable surfaces | 710 |

All 402 collision-tagged entities were registered as solid colliders; all 710 walkable-tagged entities were registered as walkable surfaces.

Coverage is deliberately marked incomplete:
- `registeredInventoryOnly: true`
- `meshLevelConfirmation: false`
- Unregistered or non-Object3D scene objects are excluded.
- AABB intersections are broad-phase findings; rotated geometry and actual mesh penetration require oriented- or mesh-level confirmation.
- Registration counts do not prove every rendered mesh has correct collision or support behavior.

## Live findings

The report status is `ISSUES_FOUND`: 110 errors, 6 warnings and 521 informational unclassified-entity findings.

### TRANS-001 — Railway / L'Astrolabe

The railway-spaceport check produced 90 broad-phase AABB overlap pairs across 18,612 comparisons. The closest pair is:
- `support:haven-water-bridge-deck-74`
- `l-astrolabe` (`KR_L_ASTROLABE_OFFSHORE_SPACEPORT`)

Both have intersecting world-space AABBs. The spaceport bounds are approximately:
- min `[-100.893, -27.703, -347.353]`
- max `[-17.313, 111.310, -299.446]`

Bridge segment 74 deck bounds are approximately:
- min `[-18.644, -13.000, -314.923]`
- max `[-10.720, 13.000, -313.859]`

The AABB intersection is relatively narrow on the X axis, so do not interpret all 90 pairs as 90 separate physical collisions. They include bridge components, support surfaces and colliders. The evidence confirms a corridor-envelope conflict that requires geometric inspection and redesign, but not yet mesh-level penetration.

### TRANS-002 — Settlement / railway

The settlement-railway check produced 14 broad-phase overlap pairs across 2,538 comparisons. All 14 involve Whizz's Dance House and railway-related objects. The listed overlaps include:
- bridge/deck/walkway segments 0, 1 and 2;
- bridge/deck/walkway segment 287;
- `haven-station-0`;
- `haven-long-haul-locomotive`.

Whizz's Dance House world bounds are approximately:
- min `[325.791, -5.844, -654.564]`
- max `[338.999, 17.411, -636.246]`

This is strong evidence that the current settlement structure occupies the railway corridor envelope. The report is AABB broad phase, so the next inspection must determine whether the meshes physically penetrate, whether the house is built across a route, and what relocation or railway alignment change provides safe clearance.

### BLDG-001 — Moon Man's Rx and Sancho's Armory

The live building feature inventory explicitly declares the following absent for both shops:
- walls: false
- floor: false
- doors: false
- windows: false
- interior: false

Both declare a roof. This corroborates the need to replace the billboard/block constructions with complete walk-in structures. This metadata is evidence of the current declared feature inventory, not a substitute for mesh inspection.

### Whizz's Dance House

The live feature inventory declares walls, roof, floor and interior, but doors and windows are false and `openFront: true`. Together with the railway overlaps, this building needs both architectural completion and a site/corridor decision before detailed rebuilding.

## Recommended engineering order

1. Preserve this capture as the baseline; do not edit or replace it.
2. Inspect the railway/spaceport conflict around bridge segments 74 onward with oriented bounds or mesh-level geometry. Establish a protected spaceport operating envelope and continuous railway right-of-way before moving either system.
3. Resolve the settlement conflict around Whizz's Dance House and bridge segments 0–2 / 287. Decide the town parcel and railway alignment together; do not simply patch individual bridge pieces.
4. Rebuild Moon Man's Rx and Sancho's Armory as actual structures with floors, walls, openings, doors, windows, interiors, lighting, collision and walkable surfaces.
5. Re-run the same live capture after each meaningful layout change and compare immutable reports. Do not mark either transport finding resolved until a new report shows clearance and mesh-level inspection confirms it.

## Findings not settled by this capture

- Main promenade generation (TOWN-001) is not established by this report.
- NPC body/embodiment findings (NPC-001 / NPC-002) require character-specific inspection.
- This run used headless Chromium with SwiftShader requested. It proves the capture workflow against the live room, not hardware-GPU rendering parity.
- No screenshot or visual scene review is included in this JSON capture.

## Summary

The live pipeline is functional end-to-end and has delivered its first real report. The physical world is not yet cleared: the scan found transport-corridor conflicts and confirmed missing building features. The next work should focus on spatial design and physical structures, not further SpaceTool button/UI changes.
