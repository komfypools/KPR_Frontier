# SpaceTool MCP server and report CLI

## MCP server

Run from the repository root:

```sh
node tools/spacetool/mcp-server.cjs
```

Configure an MCP-capable client with a stdio server command of `node`, argument `tools/spacetool/mcp-server.cjs`, and the repository root as its working directory.

Available read-only tools:

- `spacetool_list_reports` — list archived reports.
- `spacetool_get_report` — retrieve a report and validation results.
- `spacetool_validate_report` — validate structure and coverage claims.
- `spacetool_compare_reports` — compare two reports by stable finding identity.

For safety, report paths are restricted to `docs/reports/spatial/`; symlinks resolving outside that directory are rejected. The MCP server cannot read arbitrary repository files, write files, or connect to a live game session.

## CLI

```sh
node tools/spacetool/report-tool.cjs validate docs/reports/spatial/report.json
node tools/spacetool/report-tool.cjs compare docs/reports/spatial/previous.json docs/reports/spatial/current.json
npm run test:spacetool
```

The CommonJS module exports `validate`, `compare`, and `stableFindingKey` without running the CLI when imported.

## Live-scene boundary

The game client must first export a report using the SpaceTool panel's DOWNLOAD JSON action or `window.KeplerReach.spatialInspection.downloadJSON()`. The MCP server then makes that archived report available to compatible LLM clients. It does not itself capture the active browser/WebGL scene.
