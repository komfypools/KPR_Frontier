# SpaceTool Evidence Capture v2 — Guided Viewpoints

## Goal

Turn a single screenshot capture into a repeatable six-checkpoint visual inspection route. The plan is deliberately separate from runtime camera control: an operator navigates the live scene to the named viewpoint, checks framing, then dispatches the capture workflow with that viewpoint ID.

## Checkpoints

The canonical machine-readable plan is guided-viewpoints-v2.json.

| Order | ID | Inspection focus |
|---:|---|---|
| 1 | orbital-overview | Global Haven context and orbital footprint |
| 2 | haven-approach | Approach and landing context |
| 3 | central-settlement | Settlement layout and public space |
| 4 | railway-corridor | Track, supports, crossings and adjacency |
| 5 | spaceport-interface | Spaceport/landing interface and connections |
| 6 | terrain-perimeter | Developed-area edge and surrounding terrain |

Each checkpoint includes purpose, focus, navigation guidance, evidence checks and explicit limitations.

## Capture procedure

1. Open the target CyTube room and load the configured KEPLER REACH client.
2. Navigate manually to the first checkpoint using normal game controls.
3. Confirm the framing against that checkpoint's evidence checks. Avoid capturing while the camera is moving.
4. In GitHub Actions, run **SpaceTool live scene capture** against the same room and choose the matching viewpoint_id.
5. Repeat for the remaining checkpoints. Keep the same target room, runtime release, browser viewport and comparable loading conditions.
6. Review each report and screenshot together. Confirm capture.guidedViewpoint.id, viewpoint.positionM, viewpoint.forward, viewport, screenshot SHA-256 and report validation.
7. Compare reports only after considering camera pose, loading/streaming, animation and scene lifecycle differences.

Each run creates a new timestamped JSON report and PNG. Existing captures are immutable and are not overwritten.

## Evidence semantics

- capture.guidedViewpoint records the selected checklist checkpoint and the operator's intended inspection focus.
- Top-level viewpoint remains the measured camera pose reported by the live runtime. It is not inferred from the selected checkpoint.
- The runner does not automatically move the camera or claim that a viewpoint was successfully framed. The operator must verify the screenshot.
- A missing or mislabeled checkpoint is a workflow/process error, not evidence that a physical feature is absent.
- Six screenshots are six sampled views, not complete 3D coverage.
- The capture still relies on the runtime's reachable-scene inventory and existing 5,000 detailed-mesh cap.
- No triangle-triangle intersection, mesh penetration, watertightness, collision response or hidden-interior verification is added.

## Reproducibility and comparison

For meaningful comparison, capture all six viewpoints against the same runtime release and room state. Record any intentional differences in loading time, player state or camera mode. Compare matching viewpoint IDs rather than treating every report as an interchangeable whole-scene snapshot.

A viewpoint mismatch, incomplete checklist, changed viewport or substantially different camera pose should be called out before interpreting visual differences as world changes. The report comparator's existing coverage-regression safeguards remain authoritative for report-level findings; they do not certify visual equivalence.

## Versioning

Guided Viewpoints v2 is a SpaceTool capture/runbook enhancement. It does not change the KEPLER REACH runtime release number. The current capture runner identifies itself as spacetool-playwright-capture/3; the measured runtime remains 0.6.175.


## Pose comparison thresholds and count semantics

The default duplicate envelope is **1 metre and 2 degrees**: two viewpoints are considered duplicate only when both their camera positions and orientations fall within those limits. These are conservative initial engineering thresholds, not calibrated Haven framing envelopes; revisit them after a clean reference capture set exists.

The audit normalizes quaternions before comparison, including direct helper calls, and treats opposite-sign quaternion representations as the same orientation. `duplicatePosePairs` is the authoritative list of pairwise matches. `distinctMeasuredPoses` counts connected components in the pairwise-duplicate graph (transitive closure), so a chain A–B and B–C groups all three even when A–C is outside tolerance. This count is a grouping summary, not a substitute for inspecting the pair list.


## Campaign reset and recovery

A capture campaign is a named evidence set. Use a new explicit ID for a clean replacement campaign; never edit or delete old captures.

1. Choose a campaign ID containing only letters, numbers, dot, underscore or hyphen (1–80 characters), for example `haven-six-viewpoints-2026-12-13`.
2. Set the GitHub Actions `capture_campaign` input to that exact ID for every capture. Do not mix IDs within one six-viewpoint set.
3. Capture the six viewpoints in plan order. Manually navigate and verify framing before each dispatch; the label does not move the camera.
4. If preflight blocks a duplicate, reposition and retry. Do not override merely to complete the checklist. An intentional override remains visible in the audit and never turns duplicate coverage into PASS.
5. If a capture fails before report and screenshot are committed, inspect the workflow log and repository for partial output. The runner uses exclusive-create semantics; retry with a new timestamped capture and do not overwrite.
6. If malformed historical JSON is found, preflight now fails closed and names the file and parse error. Repair it in a reviewed commit or move it out of the candidate report set with a documented archival decision. Do not silently ignore or delete evidence.
7. After all six captures are committed, run `npm run spacetool:coverage` and inspect the full JSON output, screenshots, measured poses and override list. Green CI does not make a FAIL coverage audit pass.

A campaign reset changes only the campaign ID used for new preflight comparisons. It never rewrites previous JSON reports, screenshots or review records. Archive coverage still evaluates the latest capture per viewpoint ID across the full report archive.

## Screenshot/pose temporal consistency

The runner samples the runtime camera pose immediately before and after screenshot capture. A guided capture is rejected unless both samples are available and differ by no more than **0.10 m** and **0.5 degrees**. These initial stability tolerances are separate from the broader 1 m / 2 degree duplicate-viewpoint thresholds.

This is a before/after stability check, **not an atomic screenshot-plus-pose transaction**. The screenshot is rendered between the two pose samples, and a brief movement that returns to the original pose could evade detection. The report records both samples, the measured delta and this limitation. A future runtime API could provide a stronger synchronized capture primitive.


## Automated campaign coordinator

The repository now includes a resumable one-session campaign coordinator in `tools/spacetool/campaign-runner.cjs`. It iterates the canonical six-viewpoint plan, requires the bridge to confirm navigation and framing, samples camera pose around each screenshot, performs campaign-scoped duplicate preflight, archives immutable JSON/PNG evidence, and resumes from a manifest without recapturing verified completed viewpoints.

The coordinator is tested with a mock adapter. **It is not yet a live six-viewpoint operation.** The v0.6.175 runtime exposes gameplay-agent and spatial-inspection APIs but no supported camera-pose navigation API. The current prose navigation instructions are not calibrated camera poses. A production browser adapter, runtime camera navigation capability, six measured/calibrated poses and visual framing checks must be implemented before the campaign can be run against CyTube. See [LIVE_INTEGRATION_AND_CAMPAIGN.md](LIVE_INTEGRATION_AND_CAMPAIGN.md).

Also note that v0.6.175 explicitly has no CyTube game-state synchronization. Agent gameplay commands affect the local browser simulation only; they do not replicate world changes to other viewers. Chat and PM/DM are separate CyTube communication capabilities.
