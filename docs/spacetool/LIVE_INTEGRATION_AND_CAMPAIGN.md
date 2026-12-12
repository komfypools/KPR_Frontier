# SpaceTool live integration and automated campaign

## Purpose

The live integration is a shared browser-session interface for SpaceTool and future Game Agent consumers. SpaceTool uses it for observation, camera navigation and evidence capture. A Game Agent can use the same session for gameplay commands and, through a separate CyTube communication adapter, room chat and private messages.

The archive MCP server remains read-only. It analyzes committed evidence; it does not connect to or control a live browser.

## Verified v0.6.175 baseline

The current runtime exposes these APIs on `window.KeplerReach`:

- `state()` / `agent.state()`: current local gameplay observation.
- `agent.describe()`: action, intent, mode and controllable schemas.
- `agent.command(...)` / `agent.drive(...)`: local browser-session gameplay input and actions.
- `actions.list()` / `actions.run(...)`: discover and execute registered local game actions.
- `characters.list/claim/release/reclaim()`: local character ownership and handoff.
- `navigation.current/destinations/plan/planTo/planMultiLeg()`: navigation observations and route planning.
- `spatialInspection.inspect()`: live spatial report, including measured camera pose.

The current runtime does **not** expose a supported camera-pose navigation method. `cameraDirector` is a mode-transition/blend helper, not a viewpoint navigation API. The six viewpoint labels in the existing plan are metadata and instructions; they do not move the camera.

### Network boundary

The v0.6.175 source explicitly states that CyTube network synchronization is not implemented. The current game simulation and `agent.command()` therefore operate in the local browser session; they do not replicate gameplay state or world mutations to other viewers. CyTube chat and PM/DM are separate room communication channels. Do not describe local gameplay actions as shared multiplayer actions until an authoritative synchronization layer is implemented and tested.

## Shared live-bridge contract

The future browser bridge should expose a versioned capability contract under `window.KeplerReach.live`. Capability groups are deliberately independent:

| Capability | Purpose | Required behavior |
|---|---|---|
| `session` | Session identity and health | Report runtime version, room origin, session ID and readiness; never expose cookies or storage state. |
| `observation` | Read game state and SpaceTool reports | Read-only snapshots with explicit freshness and schema. |
| `camera` | Navigate and inspect the active browser camera | Set a world-space pose, interpolate safely, report completion/cancellation and measured final pose. |
| `gameplay` | Execute local game-agent commands | Delegate to the existing agent/action contracts; bounded intent TTL and explicit human handoff. |
| `communication` | CyTube room chat and PM/DM | Use the authenticated current room identity; distinguish public chat from private messages and report delivery status. |
| `permissions` | Capability authorization | Check the active room/session permission model for each operation; never infer authority from a UI label alone. |

A capability must be advertised only when its implementation is present and ready. Unsupported capabilities return a structured `CAPABILITY_UNAVAILABLE` result; callers must not silently fall back to simulated behavior.

### Camera navigation contract

The camera adapter is not yet implemented in v0.6.175. The intended method is:

```js
await KeplerReach.live.camera.navigate({
  positionM: [x, y, z],
  targetM: [x, y, z],
  upM: [x, y, z],
  durationMs: 1200,
  easing: "smooth"
});
```

It must:
- Validate finite vectors, non-zero view direction and bounded duration.
- Move only the active browser's camera; never attempt to control another viewer's browser.
- Coordinate with existing camera-mode systems so they do not overwrite the guided pose during a transition.
- Support cancellation and safe restoration of the previous camera mode.
- Return measured start/end poses, completion status and any framing-check results.
- Keep the player/avatar position and game simulation unchanged unless a separate gameplay capability is explicitly invoked.
- Avoid claiming framing success solely from a target vector. Framing checks must inspect the resulting image or use explicit, validated scene landmarks.

The six camera poses and framing rules must be calibrated against the real v0.6.175 scene (or a later release) before a live campaign can pass. The existing prose navigation descriptions are not precise camera coordinates.

## Automated six-viewpoint campaign

`tools/spacetool/campaign-runner.cjs` is the campaign coordinator. It runs all six plan entries in one adapter session, writes an immutable report and screenshot for each completed viewpoint, and maintains a resumable campaign manifest under:

`docs/reports/spatial/campaigns/<campaign-id>.json`

The coordinator requires an injected adapter implementing:

- `connect({ targetUrl, campaignId, plan })`
- `navigateToViewpoint(viewpoint, { session, campaignId })`
- `inspect({ session })`
- `screenshot({ session, viewpoint })`
- `close({ session })`

Navigation must return `{ status: "PASS", framingVerified: true }`. This is intentional: a label or successful camera command is not proof of correct framing. The coordinator brackets each screenshot with measured camera poses and rejects missing or unstable pose samples. It also runs campaign-scoped duplicate-pose preflight and normal report validation.

### Resume and evidence rules

- A campaign ID is immutable with respect to the exact target room URL and viewpoint-plan identity.
- Completed entries are skipped only after their report, screenshot and SHA-256 linkage are re-verified.
- A failed viewpoint pauses the campaign; later entries are not attempted.
- Resume reuses verified completed entries and retries only incomplete/failed entries.
- Every retry writes a new timestamped report and screenshot using exclusive-create semantics. Existing evidence is never overwritten.
- A corrupted completed entry is marked invalid and preserved; a replacement capture is a new archive file.
- The manifest is operational state, not evidence that the six views are correct. Final coverage audit and human/visual review remain required.

Run the coordinator from Node with a bridge adapter module supplied by the host:

```sh
SPACETOOL_CAMPAIGN_ID=haven-six-viewpoints-2026-12-13 \
SPACETOOL_TARGET_URL=https://cytu.be/r/Kepler-Frontier \
SPACETOOL_BRIDGE_MODULE=/absolute/path/to/bridge-adapter.cjs \
npm run spacetool:campaign
```

The adapter module must export an object implementing the five methods above. No production adapter is shipped yet because the current runtime has no camera-navigation API. The coordinator and adapter contract are covered by mock-based tests; that is orchestration testing, not live CyTube verification.

## Game Agent and communications

The Game Agent is a separate consumer of the same live bridge, not a SpaceTool submodule. It may use local gameplay controls through `agent.command()`. Public chat and private messages belong to the CyTube communication adapter and must be separately permission-checked and auditable.

Autonomous gameplay can later be evaluated with a feedback loop:

1. Agent reads state and proposes an action.
2. Agent executes through the gameplay capability.
3. SpaceTool independently captures the resulting state.
4. Report validation and coverage checks identify observed changes or evidence gaps.
5. Agent uses those observations to plan the next step.

Until game-state synchronization exists, this loop evaluates one local browser session, not a shared multiplayer world.

## Current implementation status

| Component | Status |
|---|---|
| Existing local gameplay/agent API | Implemented in v0.6.175 |
| Existing live spatial inspection API | Implemented in v0.6.175 |
| Read-only archive MCP | Implemented and CI-tested |
| Campaign coordinator, manifest, resume and evidence checks | Implemented; mock-tested |
| Production Playwright live-bridge adapter | Not implemented |
| Runtime camera navigation API | Not implemented |
| Six calibrated camera poses and visual framing checks | Not implemented |
| CyTube chat/PM communication adapter | Not implemented |
| Shared multiplayer game-state synchronization | Not implemented |

Do not mark the six-viewpoint campaign as live-operational until the production adapter, camera API, calibrated viewpoints and a real end-to-end CyTube run are complete.
