# SpaceTool spatial report archive

Store only genuine exports from a running KEPLER REACH session here.

Suggested naming:
- `haven-spatial-YYYY-MM-DDTHH-MM-SSZ.json` for immutable captures.
- Keep earlier captures; do not overwrite them.
- A Markdown interpretation may accompany a JSON capture, but the JSON is the machine-readable source.

Before committing a capture, run:

```sh
node tools/spacetool/report-tool.cjs validate docs/reports/spatial/<capture>.json
```

GitHub Actions validates every committed JSON report in this directory. A report must retain its declared scope, limitations and incomplete-coverage flags. Never relabel a source-only/mock inspection as a live Haven scan.

After a capture is committed, MCP-capable LLM clients can list, retrieve, validate and compare it through `tools/spacetool/mcp-server.cjs`. The MCP server reads only files in this archive directory. No live report has been fabricated or pre-populated by CI.
