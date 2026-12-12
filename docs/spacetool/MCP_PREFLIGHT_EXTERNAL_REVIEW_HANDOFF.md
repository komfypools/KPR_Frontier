# SpaceTool MCP and Capture Preflight — External Review Handoff

## Purpose

Perform an independent two-phase review of the MCP server expansion and guided-viewpoint capture preflight at the exact repository commit below. The reviewer must use a disposable clone and must not modify the repository.

## Exact baseline

- Repository: https://github.com/komfypools/KPR_Frontier
- Branch: `main`
- Review commit: `4e6e571f14a489fcb3672410524a4d27072fcb3b`
- Commit subject: `Pin MCP protocol era per stdio connection`
- Node.js in CI: Node 20 for report validation; Node 22 for the opt-in Playwright capture workflow.
- MCP protocol support in final implementation: modern `2026-07-28` plus legacy `2025-11-25`, `2025-06-18`, `2025-03-26`, and `2024-11-05`.
- Dependencies: no MCP SDK dependency is required by the server; it uses Node built-ins and local report modules.

### Known CI evidence

- MCP expansion and pose-audit hardening commit: `0681ca5df393acda0bb6c39e5c2242be8761b909`
  - SpaceTool report validation: https://github.com/komfypools/KPR_Frontier/actions/runs/48915272748 (success)
  - Release verification: https://github.com/komfypools/KPR_Frontier/actions/runs/48915272662 (success)
- Capture-preflight commit initially had three test failures caused by a missing `node:os` test import:
  - https://github.com/komfypools/KPR_Frontier/actions/runs/48915339798 (failure; 130 passed, 3 failed)
- Follow-up import fix:
  - SpaceTool report validation: https://github.com/komfypools/KPR_Frontier/actions/runs/48915376697 (success; 133 passed, 0 failed)
  - Release verification: https://github.com/komfypools/KPR_Frontier/actions/runs/48915376580 (success)
- Initial modern-protocol implementation exposed two test-detected compatibility issues (discovery envelope validation, then per-connection era pinning):
  - https://github.com/komfypools/KPR_Frontier/actions/runs/48915571375 (failure)
  - https://github.com/komfypools/KPR_Frontier/actions/runs/48915601403 (failure)
- Final era-pinning fix at the review commit:
  - SpaceTool report validation: https://github.com/komfypools/KPR_Frontier/actions/runs/48915702896 (success; 133 passed, 0 failed)
- The earlier failed run is retained in this handoff for transparency; verify the final commit independently.

## Phase 1 — Execution Report

Clone and check out the exact commit in a disposable directory:

```sh
git clone https://github.com/komfypools/KPR_Frontier.git KPR_Frontier_review
cd KPR_Frontier_review
git checkout 4e6e571f14a489fcb3672410524a4d27072fcb3b
git rev-parse HEAD
node -v
npm -v
npm test
npm run test:spacetool
npm run spacetool:coverage
```

The coverage command is expected to return FAIL / exit 1 on the currently archived evidence. This is an expected evidence result, not automatically a test-suite failure. Record the exact status and counts.

### MCP execution checks

Run the stdio server:

```sh
npm run spacetool:mcp
```

Use an independent MCP client implementation or the official MCP Inspector / SDK in the disposable clone if feasible. Do not rely solely on the repository's own protocol test. Verify:

1. Modern discovery with `server/discover` and `_meta.io.modelcontextprotocol/protocolVersion = 2026-07-28`; verify `supportedVersions`, resultType, cache hints and server identity metadata.
2. Modern per-request metadata on every request; reject missing/wrong protocol envelope. Verify every modern result has `resultType: complete`, and cacheable results have `ttlMs` and `cacheScope`.
3. Legacy initialize negotiation for all four advertised legacy versions, including an unsupported-version counter-offer to `2025-11-25`; send `notifications/initialized` after initialization.
4. Legacy `ping` only; modern protocol has removed ping.
5. `tools/list` and invocation of all eight tools in both protocol eras.
6. `resources/list`, `resources/read`, and `resources/templates/list` in both eras.
7. Read the report index, a specific archived report, viewpoint plan, accepted-condition register, and latest coverage audit.
8. `prompts/list` and `prompts/get` for both prompts.
9. Unknown methods, unknown tools, malformed JSON, invalid arguments, unsupported protocol versions, URI traversal/encoding attempts, and report-path traversal.
10. Confirm stdout contains only JSON-RPC protocol messages and that notifications receive no response.
11. Confirm the server is read-only and cannot access arbitrary files, write archive data, control the game camera, or attach to a live browser.

If the official client/Inspector is unavailable, state that limitation and do not claim host interoperability.

### Capture-preflight execution checks

The preflight is campaign-scoped. Existing historical reports without `capture.preflight.campaignId` are deliberately ignored so an operator can establish a clean campaign without rewriting old evidence.

Verify:
- Missing or invalid measured pose blocks a labeled capture.
- A duplicate pose against another viewpoint in the same campaign blocks before screenshot/report files are written.
- Captures in other campaigns do not affect the new campaign.
- A documented override of at least 10 characters changes preflight status to `OVERRIDDEN` and is recorded in report metadata.
- The override does not suppress `DUPLICATE_CAMERA_POSE` in the coverage audit.
- A reshoot of the same viewpoint ID is not compared against itself.
- Unassigned captures report preflight as skipped.
- Invalid campaign IDs are rejected.
- A malformed historical report does not crash the preflight; assess whether silently skipping it is sufficiently conservative.

No live CyTube capture is required for Phase 1. Do not claim it was attempted unless a real Playwright run against the actual game session occurred.

Save the report as:

`SPACETOOL_MCP_PREFLIGHT_EXECUTION_REPORT.md`

Include environment, exact commands, actual outputs, test counts, protocol-client identity/version, every check result, failures, and untested items. Separate direct observations from assumptions.

## Phase 2 — Independent Analysis Report

After Phase 1, inspect the implementation and operator workflow independently. Do not modify files or create commits.

### MCP protocol review

- Is the newline-delimited stdio transport correct for MCP stdio?
- Is the server's declared protocol version and capability set accurate?
- Are initialization, notifications, requests, errors and shutdown behavior compliant?
- Are tools, resources, resource templates and prompts shaped correctly?
- Are tool errors returned with appropriate MCP semantics?
- Are resources stable, discoverable, and safely scoped?
- Are there missing standard features that are necessary for this use case?
- Does the test suite exercise actual MCP client interoperability rather than only a hand-written JSON-RPC client?
- Does the server clearly communicate its archive-only boundary?

### Security and reliability

- Path traversal, encoded traversal, symlink escapes, malformed URI handling.
- File-size/resource exhaustion from multi-megabyte reports.
- Malformed JSON and malformed report structures.
- Read-only guarantees.
- Stdout/stderr discipline and process lifecycle.
- Protocol version negotiation and request ID validation.
- Any possibility of arbitrary file reads or writes.

### Capture preflight review

- Correct quaternion normalization and tolerance comparisons.
- Campaign isolation and historical evidence semantics.
- Whether latest-per-viewpoint selection is appropriate.
- Whether malformed captures should be ignored, warned, or block preflight.
- Override reason quality, length limits, audit visibility and whether an override could be misrepresented as acceptance.
- Whether preflight truly runs before any artifact file is written.
- Whether a failed preflight can leave partial files.
- Whether the same-viewpoint reshoot exception is correct.
- Whether the preflight baseline needs a campaign reset/runbook.

### Camera/screenshot evidence

- Pose is currently sampled by `inspect()` before the screenshot. Assess temporal skew and propose a minimal reliable mitigation.
- Do not claim pose metadata proves screenshot framing.
- Do not claim a screenshot hash proves a distinct viewpoint.

### Coverage audit

- Recheck non-unit quaternion behavior.
- Recheck connected-component semantics for `distinctMeasuredPoses`.
- Confirm `duplicatePosePairs` remains the authoritative pairwise result.
- Review the new CI summary visibility.
- Check the 1 m / 2° threshold rationale and documentation.

### Deliverable

Save as:

`SPACETOOL_MCP_PREFLIGHT_INDEPENDENT_ANALYSIS.md`

Include severity-ranked findings, exact file/function references, reproducible evidence, confirmed defects versus design preferences, recommended fixes, and remaining limitations. Do not implement fixes.

## Restrictions

- Do not modify the repository.
- Do not create branches, commits, pull requests, or releases.
- Do not alter archived reports or screenshots.
- Do not claim live browser/game access unless actually established.
- Preserve the two reports as separate deliverables.
- The repository's current main branch is the source of truth; verify that it still points to the stated review commit before execution.
