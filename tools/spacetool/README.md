# SpaceTool MCP server and report CLI

## MCP server

Run from the repository root:

```sh
node tools/spacetool/mcp-server.cjs
```

Configure an MCP-capable client with a stdio server command of `node`, argument `tools/spacetool/mcp-server.cjs`, and the repository root as its working directory.

Available read-only tools:

- `spacetool_list_reports` — list archived reports.
- `spacetool_get_latest_report` — retrieve the newest report without knowing its filename.
- `spacetool_compare_latest_reports` — compare the two newest reports by stable finding identity.
- `spacetool_get_report` — retrieve a report and validation results.
- `spacetool_validate_report` — validate structure and coverage claims.
- `spacetool_compare_reports` — compare two reports by stable finding identity.

For safety, report paths are restricted to `docs/reports/spatial/`; symlinks resolving outside that directory are rejected. The MCP server cannot read arbitrary repository files, write files, or connect to a live game session. Latest-report tools operate only on JSON files already archived in the permitted report directory.

## CLI

```sh
node tools/spacetool/report-tool.cjs validate docs/reports/spatial/report.json
node tools/spacetool/report-tool.cjs compare docs/reports/spatial/previous.json docs/reports/spatial/current.json
npm run test:spacetool
```

The CommonJS module exports `validate`, `compare`, and `stableFindingKey` without running the CLI when imported.

## Live capture

An opt-in Playwright runner and manually dispatched GitHub Actions workflow can capture a real in-page `window.KeplerReach.spatialInspection.inspect()` report from an HTTPS CyTube room. See [the capture runbook](../../docs/HAVEN_SPACETOOL_INTEROPERABILITY.md#opt-in-live-capture) for host allowlisting, optional session-state configuration, and limitations. The runner fails closed if the live API is unavailable or the report fails validation.

## Live-scene boundary

The game client must first export a report using the SpaceTool panel's DOWNLOAD JSON action or `window.KeplerReach.spatialInspection.downloadJSON()`. The MCP server then makes that archived report available to compatible LLM clients. It does not itself capture the active browser/WebGL scene.
