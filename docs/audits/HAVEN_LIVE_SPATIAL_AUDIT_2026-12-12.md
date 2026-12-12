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


---

## 10. Final six-viewpoint campaign acceptance — 2026-12-12

**Campaign status: COMPLETE.** The resumed calibrated campaign finished successfully in [GitHub Actions run #48956557214](https://github.com/komfypools/KPR_Frontier/actions/runs/48956557214), commit `b528ae46ed1589db84058d0231309035d2425756`. The final manifest is `docs/reports/spatial/campaigns/haven-six-viewpoints-2026-12-12.json`.

The manifest reports `status: COMPLETE` and a coverage audit of `PASS`:

- 6 required viewpoints; 6 captured.
- 6 measured camera poses; 6 distinct poses.
- 0 duplicate pose pairs, 0 unassigned captures, 0 overridden captures.
- 6 source reports inspected; 0 campaign failures; 0 campaign warnings.
- Every viewpoint has a before/after camera sample and passed its stability bracket.
- All captures target runtime release `0.6.177`, Chromium headless (SwiftShader requested), 1440×1000 viewport.

The six immutable report/screenshot pairs are:

| Viewpoint | Report timestamp | Screenshot SHA-256 |
|---|---|---|
| Orbital overview | `09-01-47-076Z` | `f4bb1db5af8092cc110fccf373a5512c3369635fa673aa0c70c60dac79e1c503` |
| Haven approach | `09-03-08-516Z` | `c19a415a721525c1d11fa7ad8e96ef8ab0e5258dfa6c2a5bfaeee00ea5f9b25b` |
| Central settlement | `09-04-04-078Z` | `cf30200e11fe3827728176277401d8c2c67086293e81030816e8e16aa33a52f5` |
| Railway corridor | `09-16-15-804Z` | `3ad5063679230ebeedda0372c8439a025abf00b0442d1ee0cd0f609c0ea1d1ea` |
| Spaceport interface | `09-18-42-467Z` | `8270e9f3149178508d8764ca71e0dda39c971c45f5970948a48615f6abb532f4` |
| Terrain perimeter | `09-20-49-219Z` | `5dd5590abfa8b7da31d98c158389eb32a9db266e4eb8038bdfee9d7f1fc3e20c` |

The original first run's three captures were retained and hash-verified; the resumed campaign captured the three missing viewpoints. The screenshot timeout correction was effective. The report-validation workflow and release-verification workflow for the final source commit both passed.

### 10.1 Final viewpoint findings

All six per-viewpoint reports remain `ISSUES_FOUND`; this is distinct from the campaign coverage audit. Campaign coverage means the six planned camera locations were captured and measured. It does **not** mean the physical environment passed inspection.

The final terrain-perimeter report provides a useful final comparison:

| Check | Earlier observed range | Terrain-perimeter |
|---|---:|---:|
| Railway–spaceport AABB candidates | 119–121 | 114 |
| Settlement–railway AABB candidates | 26–29 | 25 |
| Building–building AABB overlaps | 0 | 0 |
| Closest building pair clearance | 37.53–38.23 m (earlier reports) | 40.78 m |

The terrain-perimeter report's closest building pair is Sancho's Armory ↔ Whizz's Dance House, 40.7766 m. These values vary by viewpoint and registered inventory bounds. The report's collision checks remain broad-phase AABB comparisons, not oriented-box or triangle-level collision confirmation.

The railway–spaceport candidates repeatedly include Haven water-bridge deck/walkway/rail segments against the `L'Astrolabe` offshore-spaceport root. Settlement–railway candidates repeatedly include water-bridge segments against settlement structures, including Sancho's Armory. These are now six-viewpoint-repeated spatial investigation targets. They are not yet proven mesh penetrations or necessarily invalid if intended vertical/structural separation exists.

### 10.2 Confirmed building metadata

The final report's three building records provide explicit dimensions and feature metadata:

| Building | Dimensions (approx. m) | Metadata state |
|---|---:|---|
| Moon Man's Rx | 7.62 × 12.52 × 11.46 | Roof only; walls, floor, doors, windows and interior absent |
| Sancho's Armory | 7.80 × 12.38 × 10.62 | Roof only; walls, floor, doors, windows and interior absent |
| Whizz's Dance House | 19.62 × 26.18 × 20.69 | Walls, roof, floor and interior present; doors/windows absent; open-front flag |

These are explicit source/runtime metadata, not a visual proof of every surface. Moon Man's Rx and Sancho's Armory are not ready to be treated as finished physical businesses. Whizz's Dance House has more structure but still lacks door/window declarations and requires railway-clearance review.

### 10.3 Final registered-inventory snapshot

The terrain-perimeter report records:

| Measure | Count |
|---|---:|
| Inspected registered objects | 1,479 |
| Active world entities (separate field) | 2,003 |
| Railway entities | 846 |
| Spaceport entities | 22 |
| Settlement entities | 90 |
| Buildings | 3 |
| Registered solid colliders | 402 |
| Registered walkable surfaces | 710 |
| Collision-tagged entities | 402 |
| Walkable-tagged entities | 710 |

The 1,479 inspected-object count and 2,003 active-world-entity count are separate measures. The report scope is active registered world entities plus registered solid colliders and walkable surfaces; unregistered scene objects are excluded. The difference remains unexplained and is a source/runtime audit item.

### 10.4 Operator notes and evidence limitations

The operator-approved notes associated with the six views include:
- Railway corridor: train visible in the background.
- Spaceport interface: "Stuck in two boundary layers."
- Terrain perimeter: "Towns underwater."

These notes should guide a targeted visual/runtime investigation. They are not independently established diagnoses: the capture preflight verifies camera pose and a focus point in the frustum, but it does not check mesh occlusion or semantic scene identity.

Every report continues to state `coverage.complete: false`, `registeredInventoryOnly: true`, and `meshLevelConfirmation: false`. Thus the **six-viewpoint camera campaign is complete**, while the **physical-environment audit is still incomplete**. Mesh-level penetration, complete unregistered-scene inventory, access/door/window checks, support correctness and full-terrain coverage remain outside the present evidence.

### 10.5 Next engineering sequence

1. Reconcile the 1,479 inspected objects against 2,003 active world entities and inventory excluded/unregistered scene objects.
2. Inspect the `L'Astrolabe` offshore-spaceport root and Haven water-bridge geometry using oriented/mesh-level tests; determine whether overlap candidates represent real intersections or legitimate layered construction.
3. Inspect the railway corridor against Sancho's Armory and Whizz's Dance House, including actual deck elevation, clearances and access.
4. Investigate the operator-reported spaceport boundary-layer and underwater-town observations using targeted runtime inspection and screenshots.
5. Finalize the physical site frame, district boundaries, parcels, transport corridors, and utility/access reservations.
6. Only then begin the agreed one-building-at-a-time bespoke construction workflow.

**Acceptance conclusion:** the six-viewpoint live capture campaign is complete and its manifest-level coverage audit passes. The Haven physical environment itself is not yet accepted as collision-, support-, access-, or terrain-correct.


## 11. Active-entity inventory reconciliation instrumentation — v0.6.178

The source trace now narrows the 2,003-versus-1,479 discrepancy without assuming that the 524-record difference represents unregistered scene objects.

In v0.6.177, `activeWorldEntities` counted every world-registry record whose lifecycle was `active`. The inspected-entry builder then admitted only records whose `object` was an Object3D, had not already been encountered by object identity, and produced a non-empty finite world-space bounding box. It subsequently supplemented those entries with registered solid-collider and walkable-surface objects, using the same shared identity set. The original report did not record why individual candidates were skipped.

The v0.6.178 diagnostic release adds `inventoryReconciliation` to the spatial report. It separately accounts for active entity records and supplemental physical objects, with mutually exclusive outcomes:

- included;
- missing Object3D reference;
- non-Object3D reference;
- duplicate Object3D reference;
- empty or non-finite bounds;
- inspection exception.

Each group reports candidate and accounted totals plus an `accountingComplete` invariant. The report also records how many inspected entries came from active entities versus supplemental physical objects. This should make the inventory arithmetic explicit without changing the existing spatial classification or collision checks.

**Verification:** the v0.6.178 release-integrity/syntax workflow passed, including the new counter unit test and report-wiring assertions. This is static verification only; no new live v0.6.178 spatial report has been captured yet.

**Live acceptance still required:** load the v0.6.178 client in the Kepler-Frontier CyTube room, then run the calibrated live-capture workflow using its new campaign ID `haven-inventory-reconciliation-2026-12-12`. A new campaign ID is required because the earlier six-viewpoint campaign is already complete and immutable; rerunning it would verify the old archive and return without capturing the new runtime. The existing six calibrated camera presets remain the approved poses.

The resulting live report must show both accounting groups complete and reconcile:
`entriesFromActiveEntityObjects + entriesFromSupplementalPhysicalObjects = totalInspectedEntries`.
Only then can we state which causes account for the 524-record difference. This diagnostic does not yet inventory unregistered render-scene objects or prove mesh-level collision geometry.

## 12. SpaceTool runtime-version regression — v0.6.178

The first v0.6.178 inventory-reconciliation campaign (`haven-inventory-reconciliation-2026-12-12`, GitHub Actions run [#15 / 48961267228](https://github.com/komfypools/KPR_Frontier/actions/runs/48961267228)) captured zero of six viewpoints and paused before the first capture. The browser job timed out while waiting for the exact runtime version and required APIs.

The regression was a stale tooling constant, not a demonstrated CyTube permission failure:

- The room had been updated to KEPLER REACH v0.6.178.
- `tools/spacetool/camera-presets.cjs` still declared `RUNTIME_RELEASE = "0.6.177"`.
- `playwright-bridge-adapter.cjs` imports that constant and requires `window.KeplerReach.version` to match it before proceeding.
- The approved camera calibration document correctly retains `runtimeRelease: "0.6.177"`, recording the release on which its poses were measured.
- The capture metadata helper also still labelled reports as release 0.6.177.

The earlier six-viewpoint campaign completed on 0.6.177, confirming the capture workflow had worked before the room update. Source comparison then verified that the v0.6.178 `CameraNavigationService` block and public `spatialInspection` API block are byte-for-byte identical to v0.6.177. The v0.6.178 runtime change in this area is the added inventory-reconciliation instrumentation, not a camera API change.

### Tooling correction committed to main

- Set the active runtime expected by SpaceTool to `0.6.178`.
- Kept the calibration file's original `runtimeRelease: "0.6.177"` unchanged as provenance.
- Added an explicit calibration compatibility allowlist for `0.6.177` and `0.6.178`, justified by the byte-for-byte camera/API comparison. Other runtime releases are rejected until separately verified.
- Updated capture-report metadata to identify the actual active runtime as `0.6.178`.
- Added tests for the active runtime, accepted calibration provenance, rejection of an unverified older calibration release, adapter runtime wait target, and report release metadata.
- Left the existing CyTube permission handler unchanged.

Commits:
- `31a92c0` — runtime target and explicit calibration compatibility.
- `fc9ddf4` — capture metadata release correction.
- `e393743`, `e96cc21`, `5e0c244` — regression tests.

**Verification:** the full repository test suite passed in the SpaceTool report-validation workflow's “Run repository test suite” step. The static release-verification workflow also passed its release-integrity and syntax tests. The report-validation workflow was still completing its remaining validation steps when this section was prepared.

**Next live step:** do not change the room script or recalibrate the cameras. Run the inventory-reconciliation campaign again using the same paused campaign ID `haven-inventory-reconciliation-2026-12-12`. The manifest has zero completed viewpoints, so it can resume from the first viewpoint. The adapter should now wait for 0.6.178 while accepting the existing, provenance-preserving 0.6.177 camera calibration. A successful connection must still prove the runtime API is present; only a completed fresh campaign can establish the new inventory reconciliation counts.

## 13. v0.6.178 live inventory reconciliation — six viewpoints complete

**Campaign:** `haven-inventory-reconciliation-2026-12-12`  
**GitHub Actions:** [run #16 / 48963974937](https://github.com/komfypools/KPR_Frontier/actions/runs/48963974937)  
**Manifest:** `docs/reports/spatial/campaigns/haven-inventory-reconciliation-2026-12-12.json`  
**Runtime:** KEPLER REACH v0.6.178

The resumed live campaign completed successfully. The manifest is `COMPLETE`; all six required viewpoints were captured, all six have measured stable camera poses, all six poses are distinct, and the coverage audit is `PASS` (zero duplicate pose pairs, unassigned captures, overridden captures, failures or warnings). Each of the six reports identifies runtime release 0.6.178.

### 13.1 Reconciliation result

All six independent viewpoint reports returned exactly the same inventory accounting:

| Active world-entity registry outcome | Records |
|---|---:|
| Active entity records examined | 2,003 |
| Included as unique inspected Object3D entries | 1,479 |
| Duplicate Object3D references | 519 |
| Non-Object3D references | 5 |
| Missing object references | 0 |
| Invalid bounds | 0 |
| Inspection exceptions | 0 |
| **Accounted total** | **2,003** |

The arithmetic is complete: **1,479 + 519 + 5 = 2,003**. Thus the original 524-record difference is explained by 519 active entity records that point to Object3D instances already counted through another active entity record, plus five references that are not Three.js Object3D instances. No active entity records were excluded for missing references, invalid bounds or inspection exceptions in these captures.

The separate supplemental physical-object pass examined 1,112 registered solid-collider and walkable-surface candidates. It included zero additional entries because all 1,112 object references were already present in the shared identity set populated by active world entities. This is expected de-duplication by object identity, not evidence that the collider or walkable registries are empty.

| Supplemental physical-object accounting | Candidates | Included | Duplicate references |
|---|---:|---:|---:|
| Solid-collider and walkable-surface candidates | 1,112 | 0 | 1,112 |

Every report has `accountingComplete: true` for both groups and for the combined inventory. The final inspected total remains 1,479 unique entries, all sourced from active entity Object3D references; supplemental registries add no new object identities.

### 13.2 Six-viewpoint consistency

| Viewpoint | Runtime | Inspected | Active records | Errors | Warnings | Camera stable |
|---|---:|---:|---:|---:|---:|---|
| Orbital overview | 0.6.178 | 1,479 | 2,003 | 140 | 6 | Yes |
| Haven approach | 0.6.178 | 1,479 | 2,003 | 144 | 6 | Yes |
| Central settlement | 0.6.178 | 1,479 | 2,003 | 144 | 6 | Yes |
| Railway corridor | 0.6.178 | 1,479 | 2,003 | 144 | 6 | Yes |
| Spaceport interface | 0.6.178 | 1,479 | 2,003 | 144 | 6 | Yes |
| Terrain perimeter | 0.6.178 | 1,479 | 2,003 | 145 | 6 | Yes |

The counts and reconciliation outcomes are stable across all six reports. Finding totals vary slightly by viewpoint because spatial checks depend on the sampled view and its report context; they do not affect the inventory accounting.

### 13.3 Interpretation and limits

The 2,003-versus-1,479 discrepancy is now reconciled at the registry-record/object-identity level. It is not a count of missing render meshes, and the 519 duplicates should not be described as 519 missing objects: they are multiple active entity records sharing Object3D references already included in the inspection set. The five non-Object3D references are accounted for but this aggregate counter does not identify their entity IDs or explain why those records carry non-Object3D values; that can be a targeted follow-up if those records need remediation.

The 1,112 supplemental candidates likewise do not represent 1,112 additional scene objects. They are collider/walkable registry references that resolve to object identities already included through active world entities.

All six per-view reports still have status `ISSUES_FOUND`. Their `coverage` remains `complete: false`, `registeredInventoryOnly: true`, and `meshLevelConfirmation: false`. This is not a contradiction with the campaign manifest's six-viewpoint coverage audit `PASS`: the campaign coverage audit means the six planned camera viewpoints were captured correctly; it does not mean the physical environment passed collision, support, terrain, building-feature or full-scene inspection.

**Acceptance conclusion:** the six-viewpoint v0.6.178 live capture is complete, and the 2,003 active entity records are fully accounted for. The original 524-record difference is explained as 519 duplicate object references plus five non-Object3D references. The broader Haven physical-environment audit remains open.


## 14. Instance-aware physical inventory — v0.6.179

### 14.1 Confirmed source model

The v0.6.178 source publishes each asteroid as an individual active One World entity with a stable entity ID, physical properties, and an integer `instanceId`, while all 520 records reference one shared Three.js `InstancedMesh`. The world registry explicitly labels these records `representation: "instanced-mesh-instance"`. The five non-Object3D records in the later operator snapshot are logical gravity-field/world-boundary definitions and remain valid data objects.

The previous spatial inspector deduplicated every entity solely by parent Object3D reference. That rule was appropriate for ordinary Object3D records but collapsed distinct instance records into one entry. The v0.6.179 change corrects the diagnostic identity model; it does not change asteroid creation, transforms, mining, physical registration, gravity, collision resolution, rendering, or simulation.

### 14.2 v0.6.179 diagnostic changes

- Ordinary Object3D records continue to deduplicate by JavaScript object identity.
- Instanced physical records deduplicate by the pair (parent InstancedMesh object, instanceId).
- Instance IDs are validated against the InstancedMesh count and its instance-matrix API.
- Each accepted instance obtains a world matrix from parent `matrixWorld × instanceMatrix`.
- The geometry bounding box is transformed by that world matrix to produce per-instance world-space AABBs and positions.
- Each entry retains its entity ID, representation, instance ID, shared parent UUID, local position, and available physical mass/density/material data.
- Reconciliation distinguishes duplicate ordinary object references, duplicate instance identities, invalid instance records, invalid bounds, and inspection exceptions.
- The report adds `representationSummary.uniqueInstancedMeshParents` and `representationSummary.instancedMeshInstancesIncluded`.
- Parent render-mesh inventory remains a separate measure. The report explicitly states that shared-parent collider/walkable registration does not establish per-instance collision or support coverage.

The five logical data objects are still counted as non-Object3D records. They are not converted into meshes or removed.

### 14.3 Regression coverage

The new tests cover:
- 520 distinct instance IDs sharing one parent InstancedMesh, all accepted as unique identities;
- repeated parent/instance pairs rejected as duplicate instances;
- ordinary Object3D reference de-duplication remaining independent;
- world-space instance bounds incorporating both parent and instance transforms;
- explicit invalid-instance and invalid-bounds reconciliation outcomes;
- diagnostic reporting that does not overstate per-instance collision coverage.

The previous v0.6.178 release remains preserved. The new release is `v-0-6-XXX/KEPLER-REACH_v0.6.179.js`; package metadata, SpaceTool runtime wait target, capture metadata, and camera-preset compatibility checks are advanced to 0.6.179. The existing 0.6.177 calibration provenance is retained; the camera-navigation implementation was not changed by this inventory-only release.

### 14.4 Live acceptance — six viewpoints complete

**Campaign:** `haven-instanced-inventory-2026-12-12`  
**GitHub Actions:** [run #17 / 48969079045](https://github.com/komfypools/KPR_Frontier/actions/runs/48969079045)  
**Manifest:** `docs/reports/spatial/campaigns/haven-instanced-inventory-2026-12-12.json`  
**Runtime:** KEPLER REACH v0.6.179

The live campaign completed successfully. Its manifest is `COMPLETE`, with six of six required viewpoints captured, no viewpoint errors, and six stable camera brackets. Every report identifies runtime release 0.6.179. The camera poses are distinct and passed campaign preflight; the evidence screenshots are SHA-256 recorded in the manifest.

### 14.5 Live instance-aware reconciliation

All six independent reports returned the same active-entity accounting:

| Active entity record outcome | Records |
|---|---:|
| Active entity candidates | 2,003 |
| Included spatial entries | 1,998 |
| Ordinary Object3D entries | 1,478 |
| InstancedMesh physical instances | 520 |
| Non-Object3D logical records | 5 |
| Duplicate ordinary object references | 0 |
| Duplicate instance identities | 0 |
| Missing object references | 0 |
| Invalid instance records | 0 |
| Invalid bounds | 0 |
| Inspection exceptions | 0 |
| **Accounted total** | **2,003** |

The included-entry arithmetic is **1,478 ordinary Object3D entries + 520 instance entries = 1,998**; adding the five legitimate non-Object3D records accounts for all 2,003 active records. Every report has `accountingComplete: true`.

The 520 instance entries have 520 distinct entity IDs and 520 distinct instance IDs covering 0–519, all associated with one shared InstancedMesh parent UUID. All 520 also have distinct computed world-space AABBs. The previous 519 false duplicate exclusions are gone.

The five non-Object3D records remain counted as logical data entities (the world-boundary/gravity-field records identified in the operator snapshot). They are not missing meshes and were not forced into the render inventory.

The supplemental physical-object pass again examined 1,112 collider/walkable candidates. All 1,112 were recognized as already represented object references; zero additional entries were added. Both supplemental and active-entity accounting are complete.

### 14.6 Six-view report consistency and remaining findings

| Viewpoint | Inspected | Active records | AABB overlap errors | Building-feature errors | Warnings | Camera stable |
|---|---:|---:|---:|---:|---:|---|
| Orbital overview | 1,998 | 2,003 | 143 | 6 | 6 | Yes |
| Haven approach | 1,998 | 2,003 | 148 | 6 | 6 | Yes |
| Central settlement | 1,998 | 2,003 | 150 | 6 | 6 | Yes |
| Railway corridor | 1,998 | 2,003 | 151 | 6 | 6 | Yes |
| Spaceport interface | 1,998 | 2,003 | 151 | 6 | 6 | Yes |
| Terrain perimeter | 1,998 | 2,003 | 154 | 6 | 6 | Yes |

The report-level error totals are respectively 149, 154, 156, 157, 157 and 160. The AABB overlap error subtotal varies by viewpoint: railway–spaceport intersections range from 108 to 114; settlement–railway intersections range from 35 to 40.

Across the six reports there are 167 distinct entity-pair overlap findings: 114 railway–spaceport pairs and 53 settlement–railway pairs. 135 pairs recur in all six views; 32 appear in one to five views. These are still AABB broad-phase findings. Each finding explicitly says to confirm with oriented or mesh-level geometry. They are investigation leads, not 167 proven physical penetrations or collision failures. Repeated pairs largely involve the Haven water-bridge rail/deck/walkway segments and the L'Astrolabe offshore spaceport/deck or registered collider objects.

The six reports continue to identify the same explicit building-feature metadata:
- **MOON MAN'S RX:** walls, floor and interior marked absent as errors; doors and windows marked absent as warnings.
- **SANCHO'S ARMORY:** walls, floor and interior marked absent as errors; doors and windows marked absent as warnings.
- **Whizz's Dance House:** doors and windows marked absent as warnings.

Across the 167 unique overlap pairs, the railway–spaceport family is concentrated around the L’Astrolabe offshore-spaceport root (29 pairs), one repeatedly referenced collider (29), and the L’Astrolabe deck support (28). The settlement–railway family is concentrated around Whizz’s Dance House (37 pairs) and Sancho’s Armory (16 pairs). This supports investigating a small number of bridge/spaceport and building/railway spatial clusters rather than treating every AABB pair as an independent construction defect.
The reports also emit 1,040 informational `UNCLASSIFIED_ENTITY` records per viewpoint. These are informational classification results, not errors. They should be reviewed by entity kind and assigned to meaningful spatial categories where appropriate, rather than suppressed indiscriminately.

### 14.7 Collision and geometry limits

The 520 asteroid entries are present in the spatial inventory with independent bounds and physical mass/density metadata. A follow-up source-path audit of v0.6.179 establishes the following distinction:

- Asteroids are registered through `PhysicalBodyRegistryService.register` with `instanceId`, mass, density and material. That ledger publishes each instance to One World, but the default world tags are only `["physical"]`; the asteroid registration does not mark the shared InstancedMesh as a solid collider.
- `rebuildSolidColliderCache()` builds the shared movement-collision set from objects explicitly marked `userData.krSolidCollider` or meshes under `userData.krSolidRoot`. Walkable surfaces are separately selected by `userData.krWalkableSurface`. The asteroid-belt construction/registration path does not set these collider or walkable markers.
- `resolveSolidMovement()` tests candidates from that solid-collider set. It does not iterate the physical-body ledger or expand its instance records into capsule-collision shapes.
- The mining laser has a separate, explicit per-instance raycast path: `ray.intersectObject(asteroidBelt, false)` reads the returned `instanceId` and passes it to `damageBeltAsteroid()`. This proves mining-target hit detection, not general actor/vehicle collision.

**Source-audit conclusion:** individual asteroid identity, physical properties and mining-raycast interaction are implemented. Per-instance collision against the shared swept-capsule movement solver is not implemented by the inspected v0.6.179 path. This is now a concrete capability gap in that shared movement path, not merely an uncertainty in the spatial report. Whether asteroids should block characters, vehicles, ships, or all of them is a gameplay/physics requirement that must be decided before implementing collision; ship flight has separate movement code and should not be assumed to use the capsule solver.

The reports remain `status: "ISSUES_FOUND"`, with `coverage.complete: false`, `registeredInventoryOnly: true`, and `meshLevelConfirmation: false`. The campaign manifest's six-view capture completion proves that all planned camera viewpoints were captured; it does not certify collision correctness, mesh penetration, support, terrain or building completeness.

**Acceptance conclusion:** the v0.6.179 instance-aware inventory correction is accepted by CI and verified in all six live viewpoints. All 2,003 active entity records are accounted for, including 520 individual asteroid instances and five logical non-Object3D records. The wider Haven physical-environment audit remains open. The next engineering task is to group and validate the AABB overlap families and audit instance-level physics/collision semantics before changing bridge, spaceport or building geometry.
