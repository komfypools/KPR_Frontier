# SpaceTool Evidence Capture Implementation Audit — 2026-12-11

## Scope

Implemented the next evidence layer for KEPLER REACH v0.6.175. The scope was to make live spatial reports more inspectable and reproducible without presenting the existing broad-phase system as exact physical verification.

## Delivered

1. **Runtime scene mesh inventory** in v0.6.175:
   - Traverses reachable Three.js Mesh objects from the active scene.
   - Captures per-mesh identity/name, visibility, world position and AABB, geometry type, vertex/triangle counts, index/group/morph metadata, material types, and collider/walkable registration ancestry.
   - Captures aggregate totals across the traversal.
   - Caps detailed records at 5,000 and exposes truncation.
2. **Camera viewpoint**:
   - World position, quaternion, forward/up vectors, projection values and renderer viewport.
3. **Screenshot-linked Playwright capture**:
   - Captures a PNG in the same live browser session as the JSON inspection.
   - Computes SHA-256 and byte size.
   - Links screenshot path/digest/size/viewport in report.capture.evidence.
   - Writes screenshot and JSON with a shared UTC timestamp stem.
   - Exposes both paths to GitHub Actions, which validates JSON and commits both files together.
4. **Contract, tests and documentation**:
   - Extended JSON schema with optional meshInventory, viewpoint and capture properties.
   - Updated capture runner tests and canonical release integrity test for v0.6.175.
   - Updated package version and SpaceTool interoperability/runbook documentation.
   - Updated physical-world findings register.

## Evidence semantics and limitations

This is a meaningful evidence upgrade, not a completed mesh physics engine.

- Mesh bounds are world-space AABBs. They are not oriented bounding-box, triangle-triangle or penetration tests.
- No mesh watertightness, UV, normal, topology, collision response or visual quality validation is performed.
- Scene traversal only sees objects reachable from the active Three.js scene.
- InstancedMesh is inventoried as its parent mesh; individual instances are not expanded.
- Detailed per-mesh records are capped at 5,000; aggregate totals remain available.
- A screenshot is one viewport at one instant, not proof of hidden interiors or all physical behavior.
- coverage.meshLevelConfirmation must remain false and coverage.complete must not be promoted by this release.

## Verification status

- Runtime release file: committed as v0.6.175 under the canonical versioned path.
- Runner, workflow, schema, tests and documentation: committed to main.
- GitHub release-verification workflow: run #353 completed successfully (116 tests passed, 0 failed). Run: https://github.com/komfypools/KPR_Frontier/actions/runs/48900192081.
- SpaceTool report-validation workflow: run #46 completed successfully, including the repository test suite, accepted-condition register validation and archived spatial report validation. Run: https://github.com/komfypools/KPR_Frontier/actions/runs/48900192146.
- Live screenshot capture: not yet run. It requires a manual dispatch of SpaceTool live scene capture against the target CyTube room.
- Hardware GPU parity: not evaluated; CI requests headless Chromium with SwiftShader.
- No claim is made that the new mesh inventory has been validated against the full live Haven scene until a v0.6.175 capture is archived and reviewed.

## Next acceptance step

Run the SpaceTool live scene capture workflow against https://cytu.be/r/Kepler-Frontier. Inspect the archived JSON and PNG together; verify camera pose, screenshot digest, mesh totals, truncation state and report validation. Then repeat a capture under comparable conditions and compare the two reports before using them as a baseline for physical-world reconstruction.
