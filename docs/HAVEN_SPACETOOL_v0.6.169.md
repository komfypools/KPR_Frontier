# Haven SpaceTool spatial audit — v0.6.169

## Purpose
SpaceTool is a development instrument for inspecting Haven's registered physical world. This release expands the read-only spatial report into a structured audit.

## New audit model
- Inventory of active registered world entities, solid colliders and walkable surfaces.
- Classification of railway, spaceport, settlement and other entities.
- Pairwise AABB broad-phase checks for railway/spaceport, settlement/railway and building/building intersections.
- Findings with severity, stable codes and object evidence.
- Registration checks when entity metadata explicitly declares collision or walkability requirements.
- Building feature checks when metadata.features declares walls, roof, floor, doors, windows and interior. Explicit false values are findings; absent metadata is UNVERIFIED, never assumed missing.
- Counts and coverage statement are included in every report.
- Public API: KeplerReach.spatialInspection.inspect(), audit(), analyze(entries), exportJSON().

## Report semantics
- ISSUES_FOUND: one or more error-level findings, including broad-phase AABB overlaps.
- WARNINGS: warning-level findings without errors.
- REVIEW_REQUIRED: checks ran, but no error/warning establishes a clean result.
- UNVERIFIED: no relevant pair could be compared.
- coverage.complete remains false. The inspector cannot see unregistered scene objects and does not perform oriented-box or triangle-level collision confirmation.

## Navigation foundation
The existing terrain-sampled route planner remains. CLEAR applies only to sampled terrain and registered collider coverage; it is not turn-by-turn guidance and does not imply complete geometry coverage. Travel time remains unestimated pending validated movement-speed data.

## Validation
Automated tests cover overlap detection, feature-metadata semantics, missing registration declarations, unverified coverage, route sampling and waypoint behavior. CI and live in-game Haven geometry inspection must be verified separately; this code-only change does not claim a successful live-world scan.
