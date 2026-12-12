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

## Guided viewpoint calibration archive

Operator-approved six-viewpoint calibration bundles are submitted under `inbox/`. The browser-capture GitHub Action validates each bundle and writes immutable normalized presets and screenshot evidence under `calibrations/<calibration-id>/`.

These calibration files are not spatial inspection reports and are intentionally excluded from the report-schema validator and the historical capture-coverage audit. They provide measured camera poses and approved screenshot evidence for the subsequent live capture campaign.

Current calibration:
- `calibrations/haven-camera-calibration-2026-12-12/camera-presets.json`
- Six original JPEG captures in the same directory.
- [Visual review and per-view framing findings](../../spacetool/calibration-reviews/2026-12-12/HAVEN_CAMERA_CALIBRATION_VISUAL_REVIEW.md).

Do not edit or replace a calibration archive. The original submitted bundle remains in `inbox/` as the source record.
