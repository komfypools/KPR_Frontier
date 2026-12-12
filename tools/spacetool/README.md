# SpaceTool MCP server and report CLI

## MCP server

Run from the repository root:

```sh
npm run spacetool:mcp
```

Configure an MCP-capable host with a **stdio** server command of `node` and the absolute path to `tools/spacetool/mcp-server.cjs`. The server resolves the repository root relative to its own file, so a working-directory setting is not required. Example host configuration:

```json
{
  "mcpServers": {
    "kepler-reach-spacetool": {
      "command": "node",
      "args": ["/absolute/path/to/KPR_Frontier/tools/spacetool/mcp-server.cjs"]
    }
  }
}
```

Replace the placeholder with the actual local clone path. The server supports both the modern MCP `2026-07-28` discovery/per-request-metadata protocol and legacy `2024-11-05` through `2025-11-25` initialize-handshake clients. It implements tools, resources, resource templates and prompts over newline-delimited stdio; modern responses include the required `resultType`, server identity metadata and conservative cache hints. It uses Node built-ins and the repository's existing report modules; no runtime dependency or API key is required.

### Modern protocol request envelope

A modern stdio connection must begin with `server/discover`. The protocol era is pinned for that connection. Every subsequent modern request, including tools, resources and prompts, must carry both metadata keys and a JSON-RPC `id`.

Discovery example:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "server/discover",
  "params": {
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientCapabilities": {},
      "io.modelcontextprotocol/clientInfo": { "name": "example-client", "version": "1.0.0" }
    }
  }
}
```

Every later request repeats the same envelope. Example tool call:

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "spacetool_audit_viewpoint_coverage",
    "arguments": {},
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientCapabilities": {},
      "io.modelcontextprotocol/clientInfo": { "name": "example-client", "version": "1.0.0" }
    }
  }
}
```

A legacy connection cannot switch to modern discovery, and a modern connection cannot fall back to legacy initialization. Legacy clients use the ordinary `initialize` handshake without modern metadata. The server intentionally does not implement `ping` on the modern protocol path; legacy `ping` is supported.

Available read-only tools include listing, retrieving, validating and comparing archived reports, retrieving accepted conditions, and running the guided-viewpoint coverage audit. Resources expose the report index, individual immutable reports, the six-viewpoint plan, accepted-condition register and latest coverage audit. Prompts provide repeatable instructions for reviewing a capture or assessing viewpoint coverage.

For safety, report paths are restricted to `docs/reports/spatial/`; symlinks resolving outside that directory are rejected. The accepted-condition register is separately restricted to `docs/spacetool/`. The server cannot read arbitrary repository files, write files, move the live camera, access a running browser, or capture the live WebGL scene. Unknown tool arguments are rejected. This is an archive-analysis MCP server, not a live-game control bridge.

### Official MCP Inspector smoke test

With Node.js `22.23.4+` (or a supported newer line), run the official Inspector CLI:

```sh
npx --yes @modelcontextprotocol/inspector@2.5.0 --cli node tools/spacetool/mcp-server.cjs --method tools/list
npx --yes @modelcontextprotocol/inspector@2.5.0 --cli node tools/spacetool/mcp-server.cjs --method resources/list
npx --yes @modelcontextprotocol/inspector@2.5.0 --cli node tools/spacetool/mcp-server.cjs --method prompts/list
```

Pin the Inspector version for repeatability. These are operator smoke-test commands; do not claim they ran unless a CI or local execution record confirms it.

## Comparison semantics

The comparison engine uses stable finding identities while preserving repeated occurrences. It reports:

- added, resolved, unverified and persisting findings;
- severity changes and message changes;
- per-count deltas and coverage-regression reasons;
- accepted-condition annotations and their review/expiry state.

A finding absent from a later capture is **not** marked resolved if coverage regresses. It is marked **unverified**. A decrease in inspected objects, active world entities, solid colliders or walkable surfaces is treated conservatively as a coverage regression.

## Accepted conditions

Register: [accepted-conditions.json](../../docs/spacetool/accepted-conditions.json)  
Schema: [kepler-spatial-accepted-conditions-v1.schema.json](../../docs/schemas/kepler-spatial-accepted-conditions-v1.schema.json)

An accepted condition must identify a finding by `findingKey` or by `code` plus `evidenceId` (optionally narrowed by `feature`). It requires:

- a non-empty rationale, evidence reference and accountable owner;
- an acceptance timestamp;
- a review timestamp;
- an expiry timestamp, not earlier than the review timestamp.

Conditions are annotations, **not suppressions**. Accepted findings remain in added/persisting totals and remain visible to LLMs and reports. The diff marks each matched condition as `ACCEPTED`, `REVIEW_DUE` or `EXPIRED`. No default conditions are pre-approved; the committed register starts empty.

Validate it with:

```sh
npm run spacetool:validate-accepted
```

Compare reports with an optional register:

```sh
node tools/spacetool/report-tool.cjs compare previous.json current.json docs/spacetool/accepted-conditions.json
```

## CLI

```sh
node tools/spacetool/report-tool.cjs validate docs/reports/spatial/report.json
node tools/spacetool/report-tool.cjs validate-accepted docs/spacetool/accepted-conditions.json
node tools/spacetool/report-tool.cjs compare previous.json current.json
npm run test:spacetool
```

The CommonJS module exports `validate`, `compare`, `stableFindingKey`, `validateAcceptedConditions` and `coverageRegression` without running the CLI when imported.

## Live capture

The manually dispatched [SpaceTool live workflow](../../.github/workflows/spacetool-live-capture.yml) runs the calibrated six-viewpoint campaign through `tools/spacetool/campaign-runner.cjs` and `tools/spacetool/playwright-bridge-adapter.cjs`. It loads the approved v0.6.177 camera presets, navigates the active camera to each measured pose, verifies pose/framing, captures JSON plus PNG evidence, and preserves partial campaign state for safe resumption. The optional `SPACETOOL_STORAGE_STATE_B64` GitHub secret is decoded to a temporary runner file and is never committed or uploaded. The legacy `npm run spacetool:capture` command remains a single-shot diagnostic path; it does not navigate to calibrated viewpoints. See [the evidence-capture specification](../../docs/HAVEN_SPACETOOL_INTEROPERABILITY.md#spacetool-evidence-capture-v06175) and [the capture runbook](../../docs/HAVEN_SPACETOOL_INTEROPERABILITY.md#opt-in-live-capture) for the report contract, host allowlisting and limitations.


## MCP and capture-preflight external review

For an independent two-phase execution and engineering review of the expanded MCP interface and campaign-scoped capture preflight, use [MCP_PREFLIGHT_EXTERNAL_REVIEW_HANDOFF.md](../../docs/spacetool/MCP_PREFLIGHT_EXTERNAL_REVIEW_HANDOFF.md). It requests separate execution and analysis reports; the reviewer must not modify the repository.

## External LLM review

For an independent execution and engineering review, use [VIEWPOINT_COVERAGE_EXTERNAL_REVIEW_HANDOFF.md](../../docs/spacetool/VIEWPOINT_COVERAGE_EXTERNAL_REVIEW_HANDOFF.md). It requests two separate deliverables: an execution report and a subsequent independent analysis report. The reviewer must not modify the repository.

## Guided viewpoint coverage audit

Run the coverage audit locally:

```sh
npm run spacetool:coverage
```

The command scans archived `haven-spatial-*.json` captures in `docs/reports/spatial/`, selects the newest capture for each required viewpoint ID, validates the source report and referenced screenshot SHA-256, and compares measured camera positions and normalized quaternions across the six selected captures. It writes a JSON report to stdout only as a compact summary by default; supply an output path to save the full machine-readable result:

```sh
node tools/spacetool/viewpoint-coverage.cjs docs/reports/spatial docs/reports/spatial/viewpoint-coverage-latest.json
```

The default duplicate-pose tolerance is 1 metre and 2 degrees. A missing required viewpoint, invalid report, tampered screenshot, or duplicate camera pose produces `FAIL`; a missing camera pose or screenshot file produces `WARNING`. The command exits non-zero on `FAIL`. Use `--allow-findings` when generating an advisory report in CI so existing archived evidence can be inspected without masking the findings.

A screenshot hash proves file integrity only. It never proves a distinct viewpoint, and a distinct camera pose does not prove correct framing. The audit compares the latest capture per viewpoint ID; older captures remain archived and are not overwritten. CI publishes the generated JSON coverage report and includes its summary in the workflow run.

## Live-scene boundary

The game client must first export a report using the SpaceTool panel's DOWNLOAD JSON action or `window.KeplerReach.spatialInspection.downloadJSON()`. The MCP server then makes that archived report available to compatible LLM clients. It does not itself capture the active browser/WebGL scene.

## External reviews

Independent execution and analysis reports are version-controlled under [docs/spacetool/reviews/](../../docs/spacetool/reviews/). Each dated package preserves the reviewer identity, exact commit SHA, commands run, test results, and separate project disposition of findings.

- [2026-12-12 review index](../../docs/spacetool/reviews/2026-12-12/REVIEW_INDEX.md) — Grok viewpoint-coverage and MCP/preflight reviews
- [2026-12-12 project disposition](../../docs/spacetool/reviews/2026-12-12/PROJECT_DISPOSITION.md)

Do not overwrite prior review packages. Add a new dated directory for each review cycle.

## Audit history

- [SpaceTool Report Intelligence Audit — 2026-12-11](../../docs/audits/SPACETOOL_REPORT_INTELLIGENCE_AUDIT_2026-12-11.md)


### Repeat-capture identity normalization

The report comparator normalizes runtime-generated UUIDs in `collider:<uuid>` identifiers to a stable runtime-collider token for finding identity and fingerprint comparison. The stable counterpart (for example, a named railway support segment) and multiplicity are retained. This prevents a fresh browser session's regenerated collider UUIDs from being reported as physical-world changes. It does not merge distinct stable endpoints or erase multiplicity changes.


## Guided Viewpoints v2

The six required checkpoints are orbital overview, Haven approach, central settlement, railway corridor, spaceport interface and terrain perimeter. The preferred v0.6.177 browser-native wizard presents their navigation guidance and evidence checks in the existing CyTube page, records the measured camera pose and screenshot, and requires explicit framing approval. The legacy CLI capture runner still supports selecting a viewpoint ID and campaign-scoped duplicate-pose preflight. Historical captures without that campaign ID are excluded so a clean replacement campaign can be built without rewriting old evidence. Duplicate overrides remain visible and do not suppress findings in the coverage audit. See [GUIDED_VIEWPOINTS_V2.md](../../docs/spacetool/GUIDED_VIEWPOINTS_V2.md) and the [machine-readable viewpoint plan](../../docs/spacetool/guided-viewpoints-v2.json).


The live capture workflow exposes a separate Chromium screenshot-render timeout through `SPACETOOL_SCREENSHOT_TIMEOUT_MS` (default 90 seconds, bounded to 30–180 seconds). The calibrated GitHub campaign sets it to 120 seconds. The production adapter passes this value directly to Playwright `page.screenshot()`. This is independent of the SpaceTool API readiness timeout.


## Browser-native guided viewpoint calibration

The preferred calibration workflow runs inside the existing authenticated CyTube page. Update the room's injected script to v0.6.177 and reload. Open the **📷 GUIDED VIEWPOINT CAPTURE** control, follow the six on-screen viewpoint descriptions, move the camera using normal game controls, approve the framing, add a short note and capture each view.

The game page exports one JSON bundle containing measured poses, approvals, JPEG screenshots and SHA-256 hashes. No local Playwright install, second browser, terminal commands or GitHub token are required.

Upload that bundle to `docs/reports/spatial/inbox/` and commit it to `main`. The `SpaceTool browser capture bundle` GitHub Action validates the six-viewpoint contract, runtime/room identity, pose uniqueness, explicit approval and screenshot hashes. It then expands the bundle into an immutable calibration archive under `docs/reports/spatial/calibrations/<calibration-id>/` and commits the normalized camera presets and screenshots. GitHub Actions validates archived evidence; it does not connect to the live CyTube browser.

Run the validator locally, if desired:

```sh
npm run spacetool:bundle -- docs/reports/spatial/inbox/<bundle>.json
```

## Shared live integration and automated campaigns

See [LIVE_INTEGRATION_AND_CAMPAIGN.md](../../docs/spacetool/LIVE_INTEGRATION_AND_CAMPAIGN.md) for the v0.6.177 camera-navigation API, live capability surface, production Playwright adapter, calibration procedure and campaign runbook.

The CLI Playwright adapter remains an optional developer fallback for a later automated recapture campaign. It is not required for the browser-native calibration bundle or its GitHub Actions validation.

If a developer explicitly chooses the Playwright campaign runner, install its optional dependency:

```sh
npm install --no-save playwright
npx playwright install chromium
```

After a valid calibration archive exists, the optional local campaign runner can recapture all six viewpoints through one dedicated browser session:

```sh
SPACETOOL_CAMPAIGN_ID=haven-six-viewpoints-2026-12-11 \
SPACETOOL_TARGET_URL=https://cytu.be/r/Kepler-Frontier \
SPACETOOL_CAMERA_PRESETS=docs/reports/spatial/calibrations/<calibration-id>/camera-presets.json \
npm run spacetool:campaign
```

The production adapter is the default; `SPACETOOL_BRIDGE_MODULE` is only needed to inject an alternative adapter. The browser opens visibly by default so the operator can log in and approve CyTube's room-script permission prompt. The adapter does not auto-accept that prompt. An optional Playwright storage-state file may be supplied with `SPACETOOL_STORAGE_STATE_PATH`; keep that sensitive file outside the repository. Headless mode is opt-in via `SPACETOOL_HEADLESS=true`.

The calibration and campaign evidence are immutable. Calibration output is pinned to the exact room URL, v0.6.177 runtime and guided-viewpoint plan fingerprint. The campaign rechecks pose tolerance and landmark frustum inclusion, brackets screenshots with camera-pose samples, archives reports/screenshots and runs the final coverage audit. Frustum checks do not detect occlusion or semantic scene identity; the operator's approval is retained with the calibration record.

**Current live boundary:** the six real camera presets have now been operator-calibrated and archived for v0.6.177. The calibrated campaign workflow is wired, but its end-to-end live run is still pending. The game still does not synchronize gameplay state over CyTube. Local agent actions affect the local browser simulation; room chat and PM/DM remain separate future communication capabilities. The archive MCP remains read-only.
