# SpaceTool interoperability and report contract

## Current runtime entry point

KEPLER REACH v0.6.173 already exposes a read-only runtime interface:

```js
window.KeplerReach.spatialInspection.describe()
window.KeplerReach.spatialInspection.inspect()
window.KeplerReach.spatialInspection.audit()
window.KeplerReach.spatialInspection.exportJSON()
```

The interface is available only after the game client has loaded and initialized. It inspects the active registered world entities, registered solid colliders and registered walkable surfaces. It does not enumerate unregistered scene objects, and its AABB overlap checks are broad-phase only.

## Consumers

- Browser UI: use the existing SpaceTool panel to run the scan and copy its JSON output.
- Other LLMs: consume a saved JSON report and this document; do not infer missing coverage as a clean result.
- GitHub Actions: run the repository test suite and validate JSON reports committed under `docs/reports/spatial/`.
- External automation: invoke the runtime API in an authenticated browser session, export JSON, then hand the report to a repository workflow or commit it for review.

GitHub Actions cannot inspect the live browser/WebGL world by itself. Live capture requires a separately provisioned browser runner that can authenticate to CyTube, load the game and execute the runtime API. That capture runner is intentionally not claimed or configured by this change.

## Report schema

Schema: [kepler-spatial-inspection-v1.schema.json](../schemas/kepler-spatial-inspection-v1.schema.json)

Runtime payload identifier remains `kepler-spatial-inspection/2`; the repository schema filename is independently versioned as v1 because it formalizes that existing payload.

Required top-level fields: `schema`, `status`, `scope`, `coordinateFrame`, `counts`, `checks`, `findings`, `auditCounts`, `registrationAudit`, `objects`, `coverage`, and `limitations`.

Coverage safeguards:
- `registeredInventoryOnly: true` cannot be combined with `complete: true`.
- `complete: true` requires `meshLevelConfirmation: true`.
- Current runtime reports explicitly mark coverage incomplete.

## CLI

```sh
node tools/spacetool/report-tool.cjs validate path/to/report.json
node tools/spacetool/report-tool.cjs compare previous.json current.json
```

The comparator matches findings by stable code and evidence identity, and emits added, resolved and persisting findings. It is a triage aid, not proof that a physical defect was repaired.

## GitHub Actions

Workflow: [SpaceTool report validation](../../.github/workflows/spacetool-report-validation.yml)

- Runs on relevant pushes and pull requests.
- Runs the full Node test suite.
- Validates every JSON report under `docs/reports/spatial/`.
- Supports manual validation of a selected repository report path.
- Uploads report/schema files as a workflow artifact when present.

No live Haven capture has been produced by this integration. The first real JSON report must be exported from a running game session and reviewed before it is treated as live-scene evidence.
