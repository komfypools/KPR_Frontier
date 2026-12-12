# SpaceTool live integration and automated campaign

## Purpose and architecture

The live integration is a shared browser-session interface for SpaceTool and future Game Agent consumers.

- **SpaceTool** observes the active game session, navigates the camera, captures evidence and validates results.
- **Game Agent** is a separate consumer. It can use the existing local agent/gameplay API; future planning and autonomous gameplay remain separate from inspection.
- **CyTube communications** (room chat and PM/DM) are a distinct future adapter capability.
- **Archive MCP** remains read-only. It analyzes saved reports; it does not connect to or control a live browser.

The new browser bridge operates one dedicated Playwright Chromium session. It does not attach to, or control, a user's already-open browser tab. The browser can be authenticated manually or initialized from an external Playwright storage-state file. Storage-state files contain credentials/session tokens: keep them outside the repository and never commit them.

Both the browser-native capture wizard and the optional Playwright campaign adapter require the Kepler Frontier room's injected game script to be updated to v0.6.177. The Playwright adapter intentionally refuses an older runtime:

```
https://cdn.jsdelivr.net/gh/komfypools/KPR_Frontier@main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js
```

## v0.6.177 runtime capabilities

The current release exposes:

- `window.KeplerReach.cameraNavigation`: world-space camera navigation, snapshot, framing projection checks, cancellation and release.
- `window.KeplerReach.live`: versioned capability surface:
  - `session.snapshot()`: ephemeral session ID, runtime release, room origin/path, readiness and camera mode.
  - `observation.state()` and `observation.inspect()`: local game-agent state and SpaceTool spatial report.
  - `camera`: the same camera-navigation service.
  - `gameplay.command(...args)`: delegates to the existing local agent command API.
  - `capabilities`: explicitly reports communication and shared-world synchronization as unavailable.
- Existing `agent.command()`, action registry, navigation and spatial-inspection APIs remain available.

### Camera ownership and render order

Walk, ship and flight camera controllers update the camera during normal simulation frames. The new navigation service applies its pose **after those controllers and immediately before rendering**. It therefore owns the displayed camera while a guided move is active and holds the final pose until `release()` or `cancel()`.

The camera service:
- accepts world-space position, target and up vectors in metres;
- validates finite, bounded coordinates, a non-degenerate view direction and bounded duration;
- interpolates position and orientation with linear, smooth or cubic-in-out easing;
- returns a completion result and measured final pose;
- can cancel a move or release control back to the normal game camera;
- checks whether calibrated landmark points fall inside the camera frustum.

It does not move the avatar, spacecraft, other game entities, simulation clock or another user's browser. Frustum inclusion is not occlusion testing or semantic object recognition. The calibration process therefore includes an operator's explicit framing approval, and the automated check confirms that the approved focus landmarks remain inside the viewport.

## Network boundary

The v0.6.177 source still does not implement CyTube game-state synchronization. The game simulation and `agent.command()` operate in the local browser session; they do not replicate gameplay state or world mutations to other viewers. CyTube chat and PM/DM are separate room communication channels. Do not describe local agent actions as shared multiplayer changes until an authoritative synchronization layer is implemented and tested.

The `live.capabilities` object reports `communication: false` and `sharedWorldSync: false`. These are honest capability declarations, not policy restrictions. Room communication can be added as a separate adapter, and shared game-state synchronization can be designed as its own future milestone.

## Production Playwright bridge

`tools/spacetool/playwright-bridge-adapter.cjs` implements the campaign adapter contract:

- `connect({ targetUrl, campaignId, plan })`
- `navigateToViewpoint(viewpoint, { session, campaignId })`
- `inspect({ session })`
- `screenshot({ session, viewpoint })`
- `close({ session })`

It launches a dedicated Chromium context, opens the exact requested CyTube room, waits for the v0.6.177 runtime and camera API, verifies the target room did not redirect, and uses the same browser page for all six captures.

The adapter defaults to a visible browser so the operator can log in and approve CyTube's room-script permission prompt. It **does not auto-accept** that prompt. Headless mode is opt-in and should be used only after a valid session state and the room's script permission are already available.

Optional authentication:
- `SPACETOOL_STORAGE_STATE_PATH`: absolute path to a Playwright storage-state JSON file, kept outside the repository.
- Without it, log in manually in the visible Chromium window.
- No username or password is accepted on the command line or written to reports.

## Browser-native six-viewpoint calibration (v0.6.177)

The preferred calibration path now runs inside the user's existing authenticated CyTube page. It does not require a second Chromium instance, Playwright installation, terminal commands or saved browser credentials.

Update the Kepler Frontier room's injected script to the v0.6.177 URL above and reload the room. A **📷 GUIDED VIEWPOINT CAPTURE** control appears in the game page. Open it and follow its six checkpoints in order:

1. Orbital overview
2. Haven approach
3. Central settlement
4. Railway corridor
5. Spaceport interface
6. Terrain perimeter

For each checkpoint, the panel displays the original viewpoint navigation guidance and evidence checks. Move the camera using the normal game controls, inspect the visible scene, check the approval box, enter a short framing note and press **APPROVE FRAMING & CAPTURE**. The panel records the actual world-space camera pose and a JPEG screenshot from the game's own WebGL canvas. It rejects unstable captures and camera poses duplicated against earlier checkpoints. No pose or visual approval is fabricated.

After all six captures, download the single JSON evidence bundle. The bundle contains the six camera poses, operator approvals, screenshot bytes and SHA-256 hashes. The in-page tool does not need a GitHub token and does not transmit the evidence to a third party.

### GitHub Actions validation and archival

Upload the downloaded JSON file to:

`docs/reports/spatial/inbox/`

Commit it to `main` using the GitHub website or another normal Git client. The `SpaceTool browser capture bundle` workflow starts automatically. It verifies:

- exact v0.6.177 runtime and Kepler Frontier room URL;
- all six required viewpoint IDs in plan order;
- finite camera poses and distinct measured viewpoints;
- explicit framing approval and required evidence checks;
- screenshot MIME signatures, size limits and SHA-256 integrity;
- calibration schema and exact guided-viewpoint plan fingerprint.

On success, the workflow expands the bundle into an immutable calibration archive containing `camera-presets.json` and six screenshot files, then commits those normalized files to `main`. The workflow cannot access the live browser; all live capture happens inside CyTube before the bundle is uploaded.

A bundle is limited to 24 MiB total and 5 MiB per screenshot. Calibration IDs must be unique; existing archives are never overwritten.

## Automated six-viewpoint campaign

After calibration, run the complete campaign as one operation:

```sh
SPACETOOL_CAMPAIGN_ID=haven-six-viewpoints-2026-12-11 \
SPACETOOL_TARGET_URL=https://cytu.be/r/Kepler-Frontier \
SPACETOOL_CAMERA_PRESETS=docs/reports/spatial/calibrations/<calibration-id>/camera-presets.json \
npm run spacetool:campaign
```

The production Playwright adapter is the default; no custom bridge module is needed. The campaign coordinator:

1. Opens one dedicated browser session and validates the camera calibration against the exact target room, release and plan.
2. Navigates to each of the six calibrated poses.
3. Checks measured position/orientation against calibration tolerances and checks approved landmarks against the camera frustum.
4. Samples spatial report before and after screenshot capture and rejects unstable camera poses.
5. Performs campaign-scoped duplicate-pose preflight and report-contract validation.
6. Archives immutable JSON/PNG evidence and updates the resumable manifest.
7. Stops safely on failure; resume reuses only entries whose report, screenshot and SHA-256 linkage still verify.
8. Runs the final six-viewpoint coverage audit and records PASS or COMPLETE_WITH_FINDINGS.

The campaign manifest is stored under:

`docs/reports/spatial/campaigns/<campaign-id>.json`

Useful optional settings:
- `SPACETOOL_HEADLESS=true`: opt into headless Chromium; default is visible/headed.
- `SPACETOOL_WAIT_TIMEOUT_MS`: runtime readiness timeout, default 180 seconds.
- `SPACETOOL_SCREENSHOT_TIMEOUT_MS`: Playwright screenshot-render timeout, default 90 seconds, bounded to 30–180 seconds; the GitHub campaign workflow sets 120 seconds.
- `SPACETOOL_CAMERA_MOVE_DURATION_MS`: camera interpolation duration, default 1,400 ms.
- `SPACETOOL_CAMERA_POSITION_TOLERANCE_M`: calibrated position tolerance, default 0.15 m.
- `SPACETOOL_CAMERA_ANGLE_TOLERANCE_DEG`: orientation tolerance, default 0.75 degrees.

A campaign can be automated after calibration; calibration itself is intentionally operator-guided. The operator-approved six-viewpoint calibration is archived for v0.6.177 at `docs/reports/spatial/calibrations/haven-camera-calibration-2026-12-12/`. The manually dispatched [SpaceTool calibrated live workflow](../../.github/workflows/spacetool-live-capture.yml) now invokes the campaign coordinator and production Playwright bridge, using those exact presets. It preserves completed and partial reports, screenshots and the resumable manifest even when a later viewpoint fails. The first live campaign run captured and archived three of six viewpoints successfully, then paused at the railway-corridor screenshot because the adapter had not applied the configured screenshot timeout. That tooling defect is corrected: the adapter now applies the shared timeout policy and the GitHub workflow sets 120 seconds. Resume the same campaign ID to preserve the three verified captures and collect the remaining viewpoints. Static CI does not substitute for a complete authenticated room session.

## Game Agent and future communications

The Game Agent remains a separate consumer of the shared live integration. It may use local gameplay controls through `live.gameplay.command()`. SpaceTool can independently inspect and validate the resulting local session state.

Public room chat and private messages belong in a future CyTube communication adapter, with delivery status and permission checks. The current runtime does not expose that capability through `KeplerReach.live`.

A later autonomous evaluation loop can be:

1. Agent reads state and proposes an action.
2. Agent executes through the gameplay capability.
3. SpaceTool independently captures the resulting state.
4. Validation identifies observed changes or evidence gaps.
5. Agent uses those observations to plan the next step.

Until game-state synchronization exists, this loop evaluates one local browser session, not a shared multiplayer world.

## Implementation status

| Component | Status |
|---|---|
| Existing local gameplay/agent API | Implemented |
| Live spatial inspection API | Implemented |
| Versioned `KeplerReach.live` capability surface | Implemented in v0.6.177 |
| World-space camera navigation and final-pose hold | Implemented in v0.6.177 |
| Camera frustum landmark check | Implemented; does not test occlusion |
| Playwright live browser adapter | Live-session verified for three calibrated captures; screenshot-timeout correction pending rerun |
| Operator-guided six-viewpoint calibration tool | Implemented; requires a real operator session |
| Six calibrated camera poses | Captured and archived; operator-approved v0.6.177 calibration |
| Automated resumable six-viewpoint campaign | Partially live-verified: 3/6 captures; resume after screenshot-timeout correction |
| CyTube chat/PM communication adapter | Not implemented |
| Shared multiplayer game-state synchronization | Not implemented |

Do not mark the six-viewpoint campaign as complete/live-verified until all six viewpoints are captured and the final coverage audit passes. The 2026-12-12 first run is a partial success (3/6), not final acceptance.


### 2026-12-12 — six-viewpoint campaign completed

The calibrated campaign `haven-six-viewpoints-2026-12-12` completed successfully in [workflow run #48956557214](https://github.com/komfypools/KPR_Frontier/actions/runs/48956557214). Its manifest reports `COMPLETE`; the coverage audit reports `PASS` with 6/6 required viewpoints captured, six measured distinct poses, no duplicates, no failures and no warnings. The three captures from the initial attempt were hash-verified and retained; the corrected 120-second screenshot timeout allowed the remaining three to finish.

This confirms completion of the **camera campaign**, not acceptance of Haven's physical environment. All six source reports remain `ISSUES_FOUND` and explicitly report incomplete registered-inventory/mesh-level coverage. See `docs/audits/HAVEN_LIVE_SPATIAL_AUDIT_2026-12-12.md` for the six report links/paths, screenshot hashes, repeated AABB overlap candidates, building feature metadata, operator notes and remaining verification work.
