# Haven Physical-World Inspection Report — v0.6.173

**Inspection date:** 2026-12-11  
**Target:** `main`, release `v0.6.173`  
**Release source commit:** `214ef53c688853e702f148d3322a1bd58c080054`  
**Inspection type:** source review + focused runtime regression test; not a live in-game scene capture.

## Executive result

The v0.6.172 SpaceTool inspector contained a runtime defect: `inspectHavenSpatialScene()` referenced an ancestry variable named `chain` without declaring it in the entity-addition scope. The surrounding `try/catch` silently swallowed the resulting ReferenceError, so the inspector could return an empty or incomplete report instead of exposing the failure.

**v0.6.173 fixes this defect** by building the ancestry chain from the inspected Object3D before resolving its logical building root, inherited metadata, ancestor IDs, and descendant collider/walkable registrations. A regression test executes the actual inspector function in an isolated Three.js/world-service harness and checks root/child identity, inherited building feature metadata, and collider registration.

## Findings register

| ID | Finding | Priority | Evidence | Status |
|---|---|---:|---|---|
| SPAT-001 | SpaceTool ancestry variable was undefined inside inspector scope; caught silently | P0 | v0.6.172 source; runtime regression test | **Fixed in v0.6.173** |
| BLDG-001 | Moon Man's Rx and Sancho's Armory are still billboard/block constructions, not complete walk-in buildings | P1 | `createShopBillboard()`; feature inventory explicitly marks walls/floor/doors/windows/interior absent | Open — reconstruction required |
| BLDG-002 | Whizz's Dance House has an open-front structure and a declared interior, but doors/windows and full enclosure are not represented as complete architectural systems | P1 | settlement construction code and declared feature inventory | Open — detailed architectural audit required |
| TOWN-001 | Main promenade generation was disabled in the prior source audit | P1 | v0.6.159 audit, `createHavenSettlement()` | Recheck against v0.6.173 live geometry |
| TRANS-001 | Equatorial railway corridor intersects the previously measured L'Astrolabe spaceport/deck envelope | P0 | v0.6.159 source-grounded coordinate/dimension analysis | Open — route/port redesign and live clearance verification |
| TRANS-002 | Settlement street-grid southern extent may approach the equatorial rail/landbelt corridor | P1 | v0.6.159 anchor/grid bounds analysis | Open — exact registered geometry survey |
| NPC-001 | Sancho and Moon Man character claims previously returned null bodies | P1 | v0.6.159 character-claim inspection | Open — body implementation and interaction audit |
| NPC-002 | Whizz was not yet verified as a fully embodied character | P1 | v0.6.159 audit | Open — verify body, animation, collision, interaction |
| AUDIT-001 | Registered-object AABBs cannot establish triangle-level collision, unregistered scene completeness, or real door/window functionality | P1 | SpaceTool coverage contract | Known limitation — requires live geometry/mesh-level checks |

## What was actually checked in this pass

1. Read the v0.6.172 release source and its inspector implementation.
2. Traced `registerWorldEntity()` to confirm stable object IDs are stored in `worldObjectIds` and active entity metadata is retained in `worldEntities`.
3. Confirmed that `inspectHavenSpatialScene()` used `chain` in its logical-root and ancestor calculations without defining it in that function's `add()` scope.
4. Corrected the scope defect in v0.6.173.
5. Added an executable regression test that invokes the extracted inspector function with a registered building root and a child collider.

## What was not checked

- No browser session or live Haven world was attached to this audit run.
- No live SpaceTool JSON report was captured from an active game session.
- No rendered mesh/triangle collision analysis was performed.
- No manual walk-through, door operation, window visibility, interior access, or NPC interaction test was performed.
- The earlier railway/spaceport measurements are carried forward as open findings, not represented as newly measured in v0.6.173.

## Next work order

1. Verify the v0.6.173 inspector against the live Haven scene and save its JSON output as a dated artifact.
2. Build a complete registered inventory for railway, spaceport, settlement parcels, roads, buildings, floors, doors, windows, interiors, collision meshes and walkable surfaces.
3. Resolve the railway/spaceport conflict and settlement/rail corridor clearance before adding decorative buildings.
4. Replace the two shop billboards with walk-in structures, then rebuild the town promenade and street hierarchy from a coherent parcel plan.
5. Implement and verify Sancho, Moon Man and Whizz as embodied characters.
6. Keep each subsequent source audit and live-scene report as a new immutable, versioned document.

## Interpretation

The v0.6.173 regression test establishes that the inspector's ancestry logic now executes against a representative registered root/child scene. It does **not** prove that the live Haven scene is fully registered or that all reported geometry is physically correct. The next milestone is a live-scene evidence capture, not a claim of completion.
