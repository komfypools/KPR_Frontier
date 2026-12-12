# SpaceTool browser capture inbox

Upload the single JSON bundle exported by KEPLER REACH's **📷 GUIDED VIEWPOINT CAPTURE** panel into this directory and commit it to `main`.

The `SpaceTool browser capture bundle` GitHub Action runs automatically. It validates the room/runtime identity, six required viewpoints, camera-pose uniqueness, operator approvals, screenshot signatures and SHA-256 hashes. On success it expands the bundle into an immutable calibration archive under `docs/reports/spatial/calibrations/<calibration-id>/` and commits the normalized camera presets and screenshots.

Do not edit or replace an existing calibration archive. Use a new calibration ID for a new capture. Do not place credentials, browser storage-state files or unrelated data in this directory.
