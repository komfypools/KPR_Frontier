# SpaceTool interoperability and report contract

## Runtime API

KEPLER REACH v0.6.174 exposes:

```js
window.KeplerReach.spatialInspection.describe()
window.KeplerReach.spatialInspection.inspect()
window.KeplerReach.spatialInspection.audit()
window.KeplerReach.spatialInspection.exportJSON()
window.KeplerReach.spatialInspection.downloadJSON()
```

The SpaceTool panel has RUN SPATIAL AUDIT, COPY JSON and DOWNLOAD JSON actions. The download is a browser-local JSON file; no report server or account credential is involved. Filename format: `haven-spatial-<UTC timestamp>.json`.

The inspection scope remains active registered world entities, registered solid colliders and registered walkable surfaces. Unregistered scene objects are excluded; AABB overlaps are broad-phase only. Coverage is not complete or mesh-confirmed.

## Consumers

- Other LLMs can read a saved JSON report and this contract.
- MCP-capable LLM clients can call the local read-only MCP server in [tools/spacetool/README.md](../tools/spacetool/README.md).
- GitHub Actions validates committed reports and runs the repository tests.
- External browser automation can call the runtime API in a loaded game session and save the exported JSON.

The MCP server reads only reports committed under `docs/reports/spatial/`. It exposes list, get, validate and compare tools. It does not provide live browser access.

GitHub Actions cannot inspect a live browser/WebGL world by itself. A live capture runner still needs a provisioned browser session able to load CyTube and execute the runtime API. No credentials, cookies or authenticated browser workflow are configured in this change.

## Report schema

Schema: [kepler-spatial-inspection-v1.schema.json](schemas/kepler-spatial-inspection-v1.schema.json)

Runtime payload identifier: `kepler-spatial-inspection/2`. The JSON schema filename is independently versioned v1.

Coverage safeguards:
- `registeredInventoryOnly: true` cannot be combined with `complete: true`.
- `complete: true` requires `meshLevelConfirmation: true`.
- Current runtime reports explicitly mark coverage incomplete.

## CLI, MCP and Actions

```sh
node tools/spacetool/report-tool.cjs validate path/to/report.json
node tools/spacetool/report-tool.cjs compare previous.json current.json
npm run test:spacetool
node tools/spacetool/mcp-server.cjs
```

Workflow: [SpaceTool report validation](../.github/workflows/spacetool-report-validation.yml). It validates committed JSON reports and uploads report/schema artifacts when present. The first real report must be downloaded from a running game session and committed under `docs/reports/spatial/` before Actions or MCP can query it.

## Evidence discipline

A report is evidence only for its stated scope and capture time. A successful schema validation is not evidence that the physical world is correct. The comparison tool is a triage aid, not proof that a physical defect was repaired.
