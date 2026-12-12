# SpaceTool live integration and automated campaign

## Purpose and architecture

The live integration is a shared browser-session interface for SpaceTool and future Game Agent consumers.

- **SpaceTool** observes the active game session, navigates the camera, captures evidence and validates results.
- **Game Agent** is a separate consumer. It can use the existing local agent/gameplay API; future planning and autonomous gameplay remain separate from inspection.
- **CyTube communications** (room chat and PM/DM) are a distinct future adapter capability.
- **Archive MCP** remains read-only. It analyzes saved reports; it does not connect to or control a live browser.

The new browser bridge operates one dedicated Playwright Chromium session. It does not attach to, or control, a user's already-open browser tab. The browser can be authenticated manually or initialized from an external Playwright storage-state file. Storage-state files contain credentials/session tokens: keep them outside the repository and never commit them.

Before running calibration or a campaign, make sure the Kepler Frontier room's injected game script is updated to v0.6.176. The adapter intentionally refuses an older runtime:

```
https://cdn.jsdelivr.net/gh/komfypools/KPR_Frontier@main/v-0-6-XXX/KEPLER-REACH_v0.6.176.js
```

## v0.6.176 runtime capabilities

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

The v0.6.176 source still does not implement CyTube game-state synchronization. The game simulation and `agent.command()` operate in the local browser session; they do not replicate gameplay state or world mutations to other viewers. CyTube chat and PM/DM are separate room communication channels. Do not describe local agent actions as shared multiplayer changes until an authoritative synchronization layer is implemented and tested.

The `live.capabilities` object reports `communication: false` and `sharedWorldSync: false`. These are honest capability declarations, not policy restrictions. Room communication can be added as a separate adapter, and shared game-state synchronization can be designed as its own future milestone.

## Production Playwright bridge

`tools/spacetool/playwright-bridge-adapter.cjs` implements the campaign adapter contract:

- `connect({ targetUrl, campaignId, plan })`
- `navigateToViewpoint(viewpoint, { session, campaignId })`
- `inspect({ session })`
- `screenshot({ session, viewpoint })`
- `close({ session })`

It launches a dedicated Chromium context, opens the exact requested CyTube room, waits for the v0.6.176 runtime and camera API, verifies the target room did not redirect, and uses the same browser page for all six captures.

The adapter defaults to a visible browser so the operator can log in and approve CyTube's room-script permission prompt. It **does not auto-accept** that prompt. Headless mode is opt-in and should be used only after a valid session state and the room's script permission are already available.

Optional authentication:
- `SPACETOOL_STORAGE_STATE_PATH`: absolute path to a Playwright storage-state JSON file, kept outside the repository.
- Without it, log in manually in the visible Chromium window.
- No username or password is accepted on the command line or written to reports.

## One-time viewpoint calibration

The existing six-viewpoint plan contains human-readable navigation instructions, not measured camera coordinates. It is not safe to invent those positions. Calibrate the real scene once using:

```sh
npm install --no-save playwright
npx playwright install chromium
SPACETOOL_TARGET_URL=https://cytu.be/r/Kepler-Frontier npm run spacetool:calibrate
```

The calibration tool opens the room in Chromium and walks the operator through the six viewpoints in plan order. For each one:

1. Move the camera using the game controls.
2. Review the viewpoint's evidence checks in the terminal.
3. Explicitly type `YES` to approve the actual framing and provide a short approval note.
4. The tool samples camera pose before and after the screenshot and rejects unstable captures.
5. It archives a screenshot and records world-space position, target, up vector, quaternion, approval and SHA-256 evidence.

The output is a new immutable calibration archive, by default:

`docs/reports/spatial/calibrations/<calibration-id>/camera-presets.json`

The tool refuses to overwrite an existing calibration output. Use a new calibration ID for a new calibration run. The preset document is pinned to the exact room URL, runtime release and SHA-256 fingerprint of the guided-viewpoint plan.

Calibration approval is an operator assertion about the visual content. The runtime can verify camera pose and that approved focus landmarks remain in the frustum; it does not infer whether the scene subject is semantically correct or unobstructed.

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
- `SPACETOOL_CAMERA_MOVE_DURATION_MS`: camera interpolation duration, default 1,400 ms.
- `SPACETOOL_CAMERA_POSITION_TOLERANCE_M`: calibrated position tolerance, default 0.15 m.
- `SPACETOOL_CAMERA_ANGLE_TOLERANCE_DEG`: orientation tolerance, default 0.75 degrees.

A campaign can be automated after calibration; calibration itself is intentionally operator-guided. The adapter and coordinator are implemented, but no live CyTube run has been claimed or performed by CI. CI uses unit tests and static release checks, not the user's authenticated room session.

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
| Versioned `KeplerReach.live` capability surface | Implemented in v0.6.176 |
| World-space camera navigation and final-pose hold | Implemented in v0.6.176 |
| Camera frustum landmark check | Implemented; does not test occlusion |
| Playwright live browser adapter | Implemented; not yet live-session verified |
| Operator-guided six-viewpoint calibration tool | Implemented; requires a real operator session |
| Six calibrated camera poses | Not yet captured |
| Automated resumable six-viewpoint campaign | Implemented; requires approved calibration |
| CyTube chat/PM communication adapter | Not implemented |
| Shared multiplayer game-state synchronization | Not implemented |

Do not mark the six-viewpoint campaign as live-verified until the operator completes calibration and a real end-to-end run in the Kepler Frontier room passes its final audit.
