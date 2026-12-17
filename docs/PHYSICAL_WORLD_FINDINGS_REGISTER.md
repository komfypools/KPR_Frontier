# Haven Physical-World Findings Register

This is the running index of known physical-world findings. Historical reports and release artifacts are preserved; update this register only when evidence changes a finding's status.

| ID | Area | Priority | Current status | First recorded |
|---|---|---:|---|---|
| SPAT-001 | SpaceTool inspector ancestry runtime defect | P0 | Fixed in v0.6.173; regression test added | v0.6.173 |
| TRANS-001 | Railway / L'Astrolabe spaceport corridor overlap | P0 | Live capture reports 107 railway–spaceport AABB findings; M5 source review confirms the port deck footprint crosses the equatorial corridor in plan view; pair-level 3D clearance and corridor redesign remain open | v0.6.159 |
| BLDG-001 | Rx and Sancho's Armory billboard buildings | P1 | Live feature inventory confirms walls, floor, doors, windows and interior are declared absent for both; rebuild as complete walk-in structures | v0.6.159 |
| TOWN-001 | Missing main promenade generation | P1 | Open; live recheck required | v0.6.159 |
| TRANS-002 | Settlement / equatorial rail corridor clearance | P1 | Live capture confirms 14 broad-phase overlap pairs involving Whizz's Dance House, bridge segments 0–2 / 287, station and locomotive; mesh confirmation and site redesign required | v0.6.159 |
| NPC-001 | Sancho and Moon Man missing embodied character bodies | P1 | Open; implement and verify | v0.6.159 |
| NPC-002 | Whizz embodiment and interaction verification | P1 | Open; verify and complete | v0.6.159 |
| AUDIT-001 | Registered AABB coverage is not mesh-level physical verification | P1 | v0.6.175 live capture inventories 5,754 meshes (5,000 detailed records; truncated) and records camera pose/screenshot; triangle-level intersection/penetration verification remains open | v0.6.159 |

## Report history

- [M5 Railway / L'Astrolabe root-cause investigation — 2026-12-16](audits/HAVEN_M5_RAILWAY_SPACEPORT_ROOT_CAUSE_2026-12-16.md)
- [Physical World Audit v0.6.159](PHYSICAL_WORLD_AUDIT_v0.6.159.md)
- [SpaceTool comparison correction v0.6.172](HAVEN_SPACETOOL_v0.6.172.md)
- [Physical-World Inspection Report v0.6.173](audits/PHYSICAL_WORLD_INSPECTION_v0.6.173.md)
- [SpaceTool interoperability and report contract](HAVEN_SPACETOOL_INTEROPERABILITY.md)
- [Haven Live Spatial Audit — 2026-12-11](audits/HAVEN_LIVE_SPATIAL_AUDIT_2026-12-11.md)
- [Raw live capture JSON — v0.6.174](reports/spatial/haven-spatial-2026-12-11T22-44-03-737Z.json)
- [Repeat live capture JSON — v0.6.175](reports/spatial/haven-spatial-2026-12-11T23-55-56-150Z.json)
- [Repeat live capture screenshot — v0.6.175](reports/spatial/evidence/haven-evidence-2026-12-11T23-55-56-150Z.png)
- [SpaceTool Evidence Capture v0.6.175](HAVEN_SPACETOOL_EVIDENCE_CAPTURE_v0.6.175.md)

## Reporting rule

Every substantial source audit, live spatial scan, and release validation gets its own versioned report. Never overwrite a previous report. Update this register only with a report link and evidence-backed status change.
