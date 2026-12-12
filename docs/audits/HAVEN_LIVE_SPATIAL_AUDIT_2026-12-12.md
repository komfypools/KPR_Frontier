# Haven Live Spatial Audit — 2026-12-12

**Status:** PARTIAL LIVE SURVEY — three of six calibrated viewpoints captured  
**Runtime:** KEPLER REACH v0.6.177  
**Campaign:** `haven-six-viewpoints-2026-12-12`  
**GitHub Actions run:** [#13 / 48955312317](https://github.com/komfypools/KPR_Frontier/actions/runs/48955312317)  
**Evidence archive commit:** `79131cf` (campaign runner's automatic partial-evidence commit)  
**Target:** `https://cytu.be/r/Kepler-Frontier`

## 1. Executive result

The calibrated campaign successfully navigated to and captured:

1. `orbital-overview`
2. `haven-approach`
3. `central-settlement`

All three captures passed their camera-pose stability brackets. All three passed the calibrated pose/framing preflight. The fourth viewpoint, `railway-corridor`, failed during Playwright screenshot rendering with `page.screenshot: Timeout 30000ms exceeded`; the campaign paused safely and left the final two viewpoints pending.

This is a **capture-tool timeout**, not evidence of a game-runtime crash or camera drift. The three successful reports and screenshots were committed to `main` and included in the workflow artifact. The campaign is not complete and must not be described as a six-viewpoint survey.

The captured viewpoints are distinct: campaign preflight measured large position/orientation differences between each newly captured pose and the earlier captures. The screenshot hashes are stored in the manifest and reports.

## 2. Immutable evidence

Campaign manifest:

- `docs/reports/spatial/campaigns/haven-six-viewpoints-2026-12-12.json`

Captured report/screenshot pairs:

| Viewpoint | Report | Screenshot |
|---|---|---|
| Orbital overview | `haven-spatial-2026-12-12T09-01-47-076Z.json` | `haven-evidence-2026-12-12T09-01-47-076Z.png` |
| Haven approach | `haven-spatial-2026-12-12T09-03-08-516Z.json` | `haven-evidence-2026-12-12T09-03-08-516Z.png` |
| Central settlement | `haven-spatial-2026-12-12T09-04-04-078Z.json` | `haven-evidence-2026-12-12T09-04-04-078Z.png` |

The manifest records three `COMPLETE` viewpoints, `railway-corridor` as `FAILED`, and `spaceport-interface` / `terrain-perimeter` as `PENDING`. The three reports identify release `0.6.177`, Chromium headless with SwiftShader requested, a 1440×1000 viewport, and SHA-256-linked PNG evidence.

## 3. Stable live inventory snapshot

All three reports returned the same principal inventory counts:

| Measure | Observed |
|---|---:|
| Inspected report objects | 1,479 |
| Active world entities (separate runtime count) | 2,003 |
| Railway entities | 846 |
| Spaceport entities | 22 |
| Settlement entities | 90 |
| Building entities | 3 |
| Registered solid colliders | 402 |
| Registered walkable surfaces | 710 |
| Scene meshes in mesh inventory | 5,755 |
| Visible / hidden scene meshes | 5,751 / 4 |
| Mesh vertices / triangles | 331,429 / 351,908 |
| Meshes with stable world IDs | 1,123 |

The difference between the 2,003 active-world-entity count and 1,479 inspected report objects needs reconciliation in a later source/runtime pass; these are distinct report fields and should not be treated as equivalent counts.

## 4. Spatial checks

The report performs broad-phase axis-aligned bounding-box (AABB) comparisons. Results varied slightly by camera capture, even though the inventory counts remained stable:

| Check | Orbital | Approach | Settlement |
|---|---:|---:|---:|
| Railway–spaceport AABB overlaps | 121 | 119 | 121 |
| Settlement–railway AABB overlaps | 26 | 29 | 29 |
| Building–building overlaps | 0 | 0 | 0 |
| Nearest building separation | 37.53 m | 37.95 m | 38.23 m |

The recurring railway–spaceport intersections include long Haven water-bridge deck/walkway segments against the `L'Astrolabe` offshore-spaceport root. The settlement–railway intersections include bridge segments against Sancho's Armory and Whizz's Dance House. These are meaningful **placement/collision investigation leads**, but the report itself labels them AABB broad-phase results. Rotated geometry, actual mesh penetration, intended vertical separation and component ownership have not been confirmed. Do not convert these counts directly into a claim of 150 confirmed physical penetrations.

Building-to-building AABBs showed no overlap in these captures. The closest measured pair was Sancho's Armory and Whizz's Dance House, separated by approximately 37.5–38.2 m.

## 5. Building feature metadata

The reports explicitly declare these features absent:

- **Moon Man's Rx:** walls, floor and interior; doors and windows are also marked absent.
- **Sancho's Armory:** walls, floor and interior; doors and windows are also marked absent.
- **Whizz's Dance House:** doors and windows are marked absent; walls, roof, floor and interior are declared present.

These are source/runtime metadata findings, not a complete visual inspection of every building face or interior. They confirm that Moon Man's Rx and Sancho's Armory are still billboard/proxy-stage businesses rather than completed physical buildings. This supports retaining the agreed plan: settle district/site architecture first, then construct each named business as a complete, individually addressable building.

## 6. Finding counts and interpretation

The three report snapshots all have status `ISSUES_FOUND`. Error totals were 153, 154 and 156 respectively; each also contains six warnings and 521 informational `UNCLASSIFIED_ENTITY` findings.

The error totals comprise broad-phase overlap findings plus explicit missing-building-feature metadata. The 521 informational records mostly identify fauna and support-surface entities not classified into one of the inspector's recognized spatial systems. They should be treated as classification/coverage work, not as 521 physical defects.

## 7. Coverage and limitations

Each report states:

- `coverage.complete: false`
- `registeredInventoryOnly: true`
- `meshLevelConfirmation: false`

The inspector's mesh inventory describes scene meshes, geometry sizes and registration flags, but it does not perform triangle-level intersection/penetration tests. AABB intersections are broad-phase evidence only. Frustum inclusion is checked, but mesh occlusion and semantic scene identity are not independently verified. One viewpoint cannot establish every building face, interior, route, access point or collision boundary.

The live survey therefore remains partial. The railway, spaceport and terrain-perimeter viewpoints are still required before the six-viewpoint coverage audit can be accepted.

## 8. Capture failure and tooling correction

The workflow failed at `railway-corridor` because Playwright's default screenshot timeout was 30 seconds. Source review found that the adapter did not pass the already-existing `screenshotTimeoutMs()` policy from `capture-runner.cjs` into `page.screenshot()`. The helper defaults to 90 seconds and bounds configured values to 30–180 seconds.

Tooling-only correction committed on `main`:

- `tools/spacetool/playwright-bridge-adapter.cjs` now passes `screenshotTimeoutMs(process.env.SPACETOOL_SCREENSHOT_TIMEOUT_MS)` to Playwright.
- `.github/workflows/spacetool-live-capture.yml` sets `SPACETOOL_SCREENSHOT_TIMEOUT_MS=120000`.
- A mocked-adapter test verifies that the configured timeout reaches Playwright's screenshot call.
- A stale MCP test assumption was corrected: a historical report's finding count must not be equated with the newest live report's finding count after fresh captures have been archived.

The original campaign manifest is resumable with the same campaign ID. Completed entries are hash-verified and skipped; failed/pending entries are recaptured. The next dispatch should retain `haven-six-viewpoints-2026-12-12` so the three valid captures remain immutable and only the missing viewpoints are attempted.

## 9. Next acceptance steps

1. Confirm the screenshot-timeout adapter test and both repository CI workflows pass on the latest `main`.
2. Dispatch the same calibrated campaign ID again.
3. Confirm the first three entries are hash-verified and skipped.
4. Capture `railway-corridor`, `spaceport-interface` and `terrain-perimeter`.
5. Validate all six reports, screenshot hashes, pose uniqueness and final coverage audit.
6. Reconcile AABB overlap candidates using oriented/mesh-level geometry and review the active-entity/inspected-object count difference.
7. Use the completed evidence to finalize the Haven district/parcel plan before beginning bespoke building construction.

**No game runtime source or versioned JavaScript release was changed as part of this capture correction.**
