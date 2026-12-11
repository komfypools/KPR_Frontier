# SpaceTool interoperability and report contract

## Runtime API

KEPLER REACH v0.6.175 exposes:

```js
window.KeplerReach.spatialInspection.describe()
window.KeplerReach.spatialInspection.inspect()
window.KeplerReach.spatialInspection.audit()
window.KeplerReach.spatialInspection.exportJSON()
window.KeplerReach.spatialInspection.downloadJSON()
```

The SpaceTool panel has RUN SPATIAL AUDIT, COPY JSON and DOWNLOAD JSON actions. The download is a browser-local JSON file; no report server or account credential is involved. Filename format: `haven-spatial-<UTC timestamp>.json`.

The inspection retains the registered-entity/collider/support inventory and now also emits a descriptive scene-wide meshInventory plus a viewpoint snapshot (camera world position, quaternion, forward/up vectors, projection settings and renderer viewport). Mesh records include geometry type, vertex/triangle counts, index/group/morph counts, material types, world bounds and collider/walkable registration ancestry. This is a geometry inventory—not triangle-level intersection testing. coverage.meshLevelConfirmation remains false; AABB overlaps remain broad-phase findings.

## Consumers

- Other LLMs can read a saved JSON report and this contract.
- MCP-capable LLM clients can call the local read-only MCP server in [tools/spacetool/README.md](../tools/spacetool/README.md).
- GitHub Actions validates committed reports, the accepted-condition register and the repository test suite.
- External browser automation can call the runtime API in a loaded game session and save the exported JSON.

The MCP server reads only reports committed under `docs/reports/spatial/` and the accepted-condition register at `docs/spacetool/accepted-conditions.json`. It exposes list, get-latest, compare-latest, get-by-path, validate, compare-by-path and get-accepted-conditions tools. It does not provide live browser access. Its stdio protocol test initializes the server, lists tools, invokes each tool, checks validation and comparison output, rejects unexpected arguments and rejects path traversal.

GitHub Actions cannot inspect a live browser/WebGL world by itself. A live capture runner still needs a provisioned browser session able to load CyTube and execute the runtime API. No credentials, cookies or authenticated browser workflow are configured by default.

## Report schema

Schema: [kepler-spatial-inspection-v1.schema.json](schemas/kepler-spatial-inspection-v1.schema.json)

Runtime payload identifier: `kepler-spatial-inspection/2`. The JSON schema filename is independently versioned v1.

Coverage safeguards:
- `registeredInventoryOnly: true` cannot be combined with `complete: true`.
- `complete: true` requires `meshLevelConfirmation: true`.
- Current runtime reports explicitly mark coverage incomplete.

## Comparison and regression semantics

The report comparator uses stable finding identities and preserves duplicate occurrences instead of collapsing them into a single map entry. It reports added, resolved, unverified and persisting findings; severity and message changes; count deltas; and coverage-regression reasons.

If coverage regresses, findings that disappear from the new report are classified as **unverified**, not resolved. A decrease in inspected objects, active world entities, solid colliders or walkable surfaces triggers conservative coverage-regression handling. This prevents a smaller or less complete scan from making the world appear healthier.

## Accepted conditions

Register: [accepted-conditions.json](spacetool/accepted-conditions.json)  
Schema: [kepler-spatial-accepted-conditions-v1.schema.json](schemas/kepler-spatial-accepted-conditions-v1.schema.json)

An accepted condition is a documented, time-bounded exception—not a suppression. It requires a stable finding key or evidence ID, code, rationale, evidence reference, owner, acceptance time, review time and expiry time. Optional feature narrows a match. The register starts empty.

Matched findings remain in all finding totals and remain visible. Comparison annotates them as `ACCEPTED`, `REVIEW_DUE` or `EXPIRED`; expiry does not silently close the underlying finding. The CLI and MCP expose the register and validation. See [the SpaceTool runbook](../tools/spacetool/README.md#accepted-conditions).

## CLI, MCP and Actions

```sh
node tools/spacetool/report-tool.cjs validate path/to/report.json
node tools/spacetool/report-tool.cjs validate-accepted docs/spacetool/accepted-conditions.json
node tools/spacetool/report-tool.cjs compare previous.json current.json docs/spacetool/accepted-conditions.json
npm run test:spacetool
node tools/spacetool/mcp-server.cjs
```

Workflow: [SpaceTool report validation](../.github/workflows/spacetool-report-validation.yml). It validates committed JSON reports, validates the accepted-condition register, runs the full repository test suite, and uploads report/schema artifacts when present. The first real report must be downloaded from a running game session and committed under `docs/reports/spatial/` before Actions or MCP can query it.

## Audit record

The comparator, accepted-condition and MCP changes are recorded in [the SpaceTool Report Intelligence Audit — 2026-12-11](audits/SPACETOOL_REPORT_INTELLIGENCE_AUDIT_2026-12-11.md). The audit distinguishes implemented code from CI, external MCP-host and live-world verification.

## Evidence discipline

A report is evidence only for its stated scope and capture time. A successful schema validation is not evidence that the physical world is correct. The comparison tool is a triage aid, not proof that a physical defect was repaired. Accepted conditions do not make defects disappear; they record who accepted what, why, and until when.

## Opt-in live capture

The repository includes a Playwright runner at `tools/spacetool/capture-runner.cjs` and a manually dispatched workflow at `.github/workflows/spacetool-live-capture.yml`.

The workflow accepts an HTTPS CyTube room URL, detects the specifically described CyTube third-party-script permission prompt, checks **Remember my choice for this channel**, clicks **Allow**, and then waits for the real in-page `window.KeplerReach.spatialInspection.inspect()` API. It only acts on that exact permission prompt; if the prompt is absent it leaves the page alone. If the prompt is present but the remember checkbox or Allow control cannot be identified, it fails closed. It does not inject a fake report or fabricate missing runtime data. If the API does not appear before timeout, the run fails without archiving a report.

Setup:
- The default allowed host is `cytu.be`. For a different trusted CyTube host, set the repository variable `SPACETOOL_ALLOWED_HOSTS` to a comma-separated host allowlist.
- If the room requires an authenticated browser session, add repository secret `SPACETOOL_STORAGE_STATE_B64` containing base64-encoded Playwright storage-state JSON. The secret is passed only to the capture process; it is not printed, committed or uploaded as an artifact. Do not use a personal session unless you are comfortable granting the repository's Actions environment access to it.
- Dispatch **SpaceTool live scene capture** and supply the room URL. The workflow uses headless Chromium with SwiftShader requested; this is a software-rendered CI environment, not a guarantee of hardware-GPU parity. Each capture saves a PNG screenshot under docs/reports/spatial/evidence/, records its relative path, SHA-256, byte size and viewport in the JSON report, and commits both files together. The report also preserves the runtime camera viewpoint and scene-mesh inventory. Screenshot evidence is a single captured viewport, not a complete visual walkthrough.

On success, the runner validates the report, writes a uniquely named immutable JSON capture under `docs/reports/spatial/`, and the workflow commits it to `main`. The normal report-validation workflow then runs. The permission-prompt handler is covered by automated tests; the first successful live capture is recorded in [the live spatial audit](audits/HAVEN_LIVE_SPATIAL_AUDIT_2026-12-11.md).


## SpaceTool Evidence Capture v0.6.175

The runtime report now includes:
- meshInventory: a scene traversal of reachable Three.js Mesh objects, with geometry counts, world bounds, materials, visibility and registered collider/walkable ancestry. The inventory is capped at 5,000 detailed mesh records while retaining aggregate totals and a truncation flag.
- viewpoint: camera world-space position, quaternion, forward/up vectors, projection values and renderer viewport.
- Existing registered-object findings and coverage declarations remain unchanged.

The Playwright runner captures a PNG at the same inspection session, computes SHA-256, and links the screenshot to the report through capture.evidence. The workflow commits the immutable JSON and PNG together. Captures remain comparable through the existing report comparator; differences in object counts and coverage must still be interpreted conservatively.

**Important boundary:** v0.6.175 does not perform triangle-triangle intersection, mesh penetration, watertightness, UV, normal, or visual quality checks. World-space mesh AABBs are descriptive broad-phase evidence only. A screenshot is one viewport at one instant; it does not prove hidden interiors, collision behavior, or complete scene coverage. Do not mark meshLevelConfirmation true on this basis.


### Repeated-capture collider identities

Some registered collider IDs are generated UUIDs and change between browser sessions even when the associated physical arrangement is unchanged. The report comparator normalizes only the `collider:<uuid>` portion of finding identities/fingerprints while retaining stable endpoint IDs and duplicate counts. This avoids false added/resolved/message-changed churn across equivalent captures. Raw UUIDs remain in the archived source reports for traceability.
