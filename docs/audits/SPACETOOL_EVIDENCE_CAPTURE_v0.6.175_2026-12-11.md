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
- Initial v0.6.175 release verification run #353 passed (116 tests). The follow-up repeat-capture tooling changes were then verified by release run #364 (118 tests passed, 0 failed): https://github.com/komfypools/KPR_Frontier/actions/runs/48902509919.
- Initial SpaceTool report-validation run #46 passed. After the second report was archived, the MCP integration test was updated to expect a successful latest-report comparison; SpaceTool report-validation run #51 passed, including all 118 repository tests, accepted-condition validation and archived report validation: https://github.com/komfypools/KPR_Frontier/actions/runs/48902509929.
- Live capture workflow #2 succeeded: https://github.com/komfypools/KPR_Frontier/actions/runs/48901742135.
- Archived report: docs/reports/spatial/haven-spatial-2026-12-11T23-55-56-150Z.json.
- Archived screenshot: docs/reports/spatial/evidence/haven-evidence-2026-12-11T23-55-56-150Z.png.
- Report validated as ISSUES_FOUND: 1,479 inspected objects; 637 findings; 5,754 meshes; 323,620 vertices; 344,852 triangles; 5,000 detailed mesh records with truncation=true; 1,123 meshes with stable world IDs.
- Viewpoint captured at [-985.200, 50.888, -645.736] metres, looking approximately down -Z and 22.5 degrees below horizontal; viewport 1440x1000. The global ocean mesh bounds place Haven's centre near [0, 0, -650] with radius about 329 m. The camera is about 986.5 m from that centre and its forward vector is about 88.6 degrees away from the direction to Haven's centre. Therefore this recorded camera pose is not a reliable Haven-focused visual inspection viewpoint; the screenshot exists, but a useful multi-view visual audit still needs deliberate camera framing/waypoints.
- Coverage remains complete=false, registeredInventoryOnly=true, meshLevelConfirmation=false.
- The earlier v0.6.174 capture and this v0.6.175 capture both report 90 railway/spaceport and 14 settlement/railway broad-phase overlap pairs, with identical entity counts. After normalizing runtime-generated collider UUIDs, the semantic overlap pair sets match. This supports repeatability of those broad-phase counts across these two captures; it does not establish mesh penetration.
- The 5,000-record detail cap is reached; the 754 remaining meshes contribute to aggregate totals but do not have per-mesh records in this report.
- Screenshot was saved and linked by SHA-256, but automated visual interpretation has not yet been performed.
- Hardware GPU parity: not evaluated; CI requests headless Chromium with SwiftShader.

## Next acceptance step

Run the SpaceTool live scene capture workflow against https://cytu.be/r/Kepler-Frontier. Inspect the archived JSON and PNG together; verify camera pose, screenshot digest, mesh totals, truncation state and report validation. Then repeat a capture under comparable conditions and compare the two reports before using them as a baseline for physical-world reconstruction.


## Repeat-capture review

The second live capture matches the earlier capture's registered counts and broad-phase totals exactly: 1,479 inspected entities, 2,003 active entities, 90 railway/spaceport pairs and 14 settlement/railway pairs. The overlap findings reference runtime-generated collider UUIDs that differ between browser sessions. Those UUIDs are not stable physical identities; the report comparator was hardened to normalize only the collider UUID token while retaining stable endpoint IDs and multiplicity. Regression tests cover this behavior.

This is the first repeatability baseline. It is not yet a multi-view visual audit, a mesh intersection test, or a full-scene coverage claim.


## Comparator hardening and MCP regression

The second archived report exposed an outdated MCP integration-test assumption that fewer than two reports existed. The test now exercises `spacetool_compare_latest_reports` against the real two-report archive and asserts a valid diff with no coverage regression.

The repeat-capture comparison also exposed regenerated `collider:<uuid>` IDs in overlap evidence. The report comparator now normalizes those transient UUIDs in finding identity, fingerprints and message-change detection, while preserving stable endpoint identities and duplicate multiplicity. Regression tests cover UUID churn and distinct stable endpoints. CI run #364 and SpaceTool report-validation run #51 passed with 118 tests and no failures.
