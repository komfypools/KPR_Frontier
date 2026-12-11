# SpaceTool Evidence Capture v0.6.175

## Purpose

Add an evidence layer to the existing SpaceTool inspection and live Playwright capture. This is a development/LLM inspection facility, not a player-facing feature.

## Runtime additions

KeplerReach.spatialInspection.inspect() and exportJSON() now include:

- **meshInventory** — traverses the active Three.js scene and records reachable Mesh objects. Per-mesh data includes stable world ID when available, UUID, name/parent, visibility, world position and AABB, geometry type, vertex and triangle counts, indexed status, groups, morph attributes, material types, and whether the mesh or an ancestor is registered as a solid collider or walkable surface.
- **Aggregate totals** — scene mesh count, visible/hidden count, total vertices/triangles, registered collider/walkable mesh counts and count with stable IDs.
- **Bounded detail** — at most 5,000 mesh records; aggregate totals continue across the full traversal and truncated indicates when the detailed list was capped.
- **viewpoint** — camera world-space position, quaternion, forward/up vectors, projection settings and renderer viewport.

## Live capture additions

The Playwright runner loads the configured HTTPS CyTube room, waits for the real in-page inspection API, captures its JSON report, captures a PNG screenshot of the current viewport, computes screenshot SHA-256 and byte size, and adds capture.evidence with the screenshot repository-relative path, digest, byte size and viewport. It writes the report and screenshot under docs/reports/spatial/ and docs/reports/spatial/evidence/. GitHub Actions validates the JSON and commits both files to main.

The screenshot and JSON share the same UTC timestamp stem. The JSON report is the manifest linking the screenshot digest and path. Historical evidence is not overwritten.

## What this does not prove

This release deliberately does not claim triangle-level geometry verification. It does not calculate triangle-triangle intersections, mesh penetration, watertightness, UV integrity, normal consistency, collision response, or visual correctness. The mesh inventory uses world-space AABBs for descriptive bounds. Existing AABB overlaps remain broad-phase findings.

coverage.meshLevelConfirmation remains false and coverage.complete must remain false unless a future, independently validated inspection system justifies stronger claims. Scene traversal only covers objects reachable from the active Three.js scene; detached, unregistered, unloaded, hidden-by-streaming or otherwise absent objects are not discovered. The inventory is capped at 5,000 detailed records, with aggregate totals retained.

A screenshot is a single viewport at one moment. It cannot show every side/interior, establish walkability, prove collision, or substitute for multiple planned viewpoints.

## Reproducibility

For each capture, preserve UTC capture timestamp and target origin; runtime release and runner version; screenshot SHA-256, byte size and viewport; camera pose and projection values; scene mesh aggregate totals and detailed inventory; original findings and coverage declaration.

Use two or more captures from the same room/release under comparable conditions before interpreting differences as world changes. Differences can also result from player/camera movement, streaming, animation, scene initialization timing or registration lifecycle. Existing report comparison must continue to classify disappeared findings as unverified when coverage regresses.

## Verification status

- Runtime implementation: committed in KEPLER-REACH_v0.6.175.js.
- Runner/workflow/schema/tests: committed.
- Static CI execution: passed; release verification run #353 (116 tests, 0 failures) and SpaceTool report validation run #46 both succeeded.
- Live screenshot capture: pending a manually dispatched workflow run in the target CyTube room.
- Triangle-level geometry verification: not implemented.
