# Haven Geographic and Transport Survey — Initial Capture

**Date:** 2026-12-12  
**Runtime:** KEPLER REACH v0.6.179  
**Source capture:** `haven-spatial-2026-12-12T11-32-59-373Z.json`  
**Viewpoint:** Orbital overview  
**Status:** Initial measured snapshot — not yet a stable planet-local atlas  
**Change scope:** Read-only source/report analysis. No runtime or live-world changes.

## 1. Executive findings

The first live spatial report provides a concrete initial transport and destination inventory:

- 12 registered railway stations with names, specializations, route positions, world-space positions, and measured bounds.
- 203 registered ocean railway bridge spans.
- 120 spans are fixed, 42 are drawbridges, and 41 are bascule spans. Span type is derived from the v0.6.179 source rule using the bridge index.
- The bridge generator iterates indices 0–287. It skips samples where the terrain sampler reports land. The 85 absent indices are therefore expected land samples, not missing bridge records.
- Three registered settlement buildings are present in this report.
- Two principal port/spaceport nodes are registered: L'Astrolabe and the mainland shipping dock.

The complete selected measurements are in the companion machine-readable file:
`docs/reports/spatial/HAVEN_GEOGRAPHIC_TRANSPORT_SURVEY_2026-12-12.json`.

## 2. Coordinate-frame warning

The spatial report records positions in **Three.js world space, metres (approximately one world unit per metre)** at capture time.

These values must not yet be treated as permanent planet-local coordinates. The source updates `planetWorld.rotation.y` as Haven rotates during simulation. A world-space position can therefore change with capture time even when the object remains fixed on Haven's surface.

The source-defined settlement anchor is longitude 0.08 rad / latitude 0.12 rad in the settlement's planet-local construction frame. The live report's world-space coordinates are affected by the current parent transform. This is not evidence of a misplaced settlement; it is a coordinate-frame distinction.

**Required next step:** capture the full `planetWorld.matrixWorld` (or its rotation/quaternion) and transform every measured point into planet-local coordinates. Then derive stable latitude/longitude and surface-relative offsets. Do not set new parcel locations from the current world-space coordinates alone.

## 3. Railway station inventory

The source builds 12 stations evenly around the equatorial route. Each station is generated at:
- `theta = (index / 12) × 2π`;
- route position `theta × 330` metres;
- station frame offset of 0.8 metres from the route centerline.

The following positions and route distances are from the orbital-overview capture. Coordinates are world-space `[x, y, z]` in metres at the capture timestamp.

| Index | Station | Existing specialization | Route position (m) | World position (x, y, z) m |
|---:|---|---|---:|---|
| 0 | Iron Junction | Rail depot | 0.00 | [-157.158, -71.845, -526.263] |
| 1 | Red Dust | Saloon | 172.79 | [-231.489, -5.723, -669.270] |
| 2 | Cattle Cross | Ranch market | 345.58 | [-217.474, 61.929, -829.192] |
| 3 | Badlands | Sheriff and jail | 518.36 | [-118.562, 112.988, -963.237] |
| 4 | Neon Mile | Brothel, cabaret and adult entertainment | 691.15 | [38.631, 133.773, -1035.465] |
| 5 | Blackwater | Spaceport and freight transfer | 863.94 | [211.985, 118.713, -1026.523] |
| 6 | Copper Run | Mining | 1036.73 | [355.051, 71.845, -938.808] |
| 7 | Sundown | Truck stop | 1209.51 | [429.494, 5.725, -795.822] |
| 8 | Salt Flats | Pharmacy and chemical works | 1382.30 | [415.367, -61.929, -635.878] |
| 9 | Ghost Rock | Outlaw exchange | 1555.09 | [320.988, -115.343, -497.026] |
| 10 | High Noon | Weapons and repair | 1727.88 | [159.262, -133.773, -429.606] |
| 11 | Last Chance | Freight terminal | 1900.66 | [-14.092, -118.713, -438.547] |

### Station planning implications

- The existing station functions are strongly themed and vary substantially. They should be treated as legacy gameplay/destination concepts, not as a final approved land-use plan.
- Blackwater's current specialization is spaceport/freight transfer, but the existence of a separate offshore L'Astrolabe facility means the future role of this station needs explicit review.
- Iron Junction is the first route stop and a rail depot; its relationship to the primary settlement should be checked after converting the positions to planet-local coordinates.
- The new master plan may retain, relocate, consolidate, rename, or retire stations. This survey does not decide that question.

## 4. Ocean bridge inventory

The v0.6.179 generator samples the equatorial route every 7.2 metres and creates a bridge module only where the terrain sample is ocean. The captured report contains 203 registered spans across generated indices 0–287.

| Span type | Count | Source rule |
|---|---:|---|
| Fixed | 120 | All indices except those matching the two movable rules |
| Drawbridge | 42 | `index % 5 === 0` |
| Bascule | 41 | `index % 5 === 2` |
| **Total** | **203** | Live report object inventory |

The remaining 85 indices are skipped because their source terrain sample is land. They are not missing bridge entities.

Each span has an individual world-space position, bounds, and stable ID in the JSON dataset. The bridge type is source-derived because the report's bridge metadata does not itself publish the type field.

### Bridge design implications

- The existing system is a long sequence of small modules, not a handful of conventional long-span bridges.
- The old bridge type pattern is generated by index, not by a recorded vessel or navigation requirement.
- The current source sets 18 m navigation channel width, 5.8 m clearance, and 26 m deck width. These are legacy settings only.
- The redesign should replace this automatic span pattern with explicit water-crossing projects derived from measured waterways, vessel envelopes, rail alignment, structural supports, and maintenance needs.
- The source notes that swept ship-hull collision and dynamic bridge mechanics are not fully modeled. The redesign must not assume the current visual bridge operation proves complete vessel clearance.

## 5. Settlement structures in the capture

The report contains three registered building entities:

| Existing building | World position (x, y, z) m | Measured dimensions (m) | Source metadata |
|---|---|---|---|
| Moon Man's Rx | [-104.650, -19.544, -477.525] | [11.692, 12.351, 11.710] | Walls/floor/doors/windows/interior absent; roof present. |
| Sancho's Armory | [-114.350, -80.233, -499.172] | [10.736, 12.791, 12.593] | Walls/floor/doors/windows/interior absent; roof present. |
| Whizz's Dance House | [-151.734, -62.920, -533.558] | [22.167, 28.191, 27.873] | Walls/roof/floor/interior present; doors/windows absent; open front. |

These dimensions are measured world-space AABB dimensions, not architectural floor-plan dimensions. The three buildings are slated for redesign; their measurements are useful only as legacy scale references.

The report's `counts.buildings` value is 3. This does not establish that the full render scene contains only three building-like objects; the inspector covers registered entities and registered physical/support objects, not every unregistered scene object.

## 6. Port and spaceport nodes

| Node | Kind | World position (x, y, z) m | Measured dimensions (m) |
|---|---|---|---|
| L'Astrolabe | Offshore spaceport | [-65.528, 127.449, -988.218] | [82.841, 119.987, 88.667] |
| Mainland shipping dock | Coastal port | [-40.004, 207.790, -951.182] | [46.132, 61.320, 48.582] |

These are measured world-space AABBs. The dimensions include rotated and elevated geometry; they are not simple deck plan dimensions.

The passenger launch and personal watercraft are also present as moving vehicle entities in the same report. They are gameplay assets, not fixed structures.

## 7. What this first survey does and does not establish

### Established

- The report includes 12 station entities and their live positions.
- It includes 203 ocean bridge span entities and their live positions.
- It includes the three registered building records and the two principal port nodes.
- Source logic explains the station spacing and why some bridge indices are absent.
- The live object records are reconciled within the registered inventory.

### Not established

- Stable planet-local latitude/longitude for these positions.
- Complete scene-wide inventory of all unregistered building-like or decorative objects.
- Full route geometry and exact navigable water polygons.
- Terrain slope, shoreline, water depth, and foundation suitability around every station or bridge.
- Final passenger demand, freight demand, or whether each existing station function should remain.
- Mesh-level clearance or actual penetration from broad-phase AABB overlap findings.
- Whether the current railway or any existing station should be retained in the new plan.

## 8. Immediate follow-up survey work

1. Capture the planet transform and derive planet-local coordinates for all selected objects.
2. Compare the six campaign snapshots to quantify transform/time drift and verify whether the inventory positions are stable after normalization.
3. Export the authoritative terrain and water samples around the settlement, all stations, all bridge spans, and the port nodes.
4. Extract the railway route centerline, water-crossing segments, and station approach envelopes.
5. Expand the settlement inventory beyond the three registered building records, using render-scene traversal and live imagery.
6. Build a gameplay dependency table for every station and named destination before any are removed.



## 10. Second-capture transform check

A second report, `haven-spatial-2026-12-12T11-34-16-310Z.json`, was compared with the orbital-overview report captured at `11:32:59.373Z`. The second capture was at `11:34:16.310Z`, 76.937 seconds later.

All 12 station IDs were present in both captures. Their Three.js world-space positions shifted by approximately 7.94–8.21 m (mean 8.002 m) between the two captures. The source updates `planetWorld.rotation.y` during simulation, so this is consistent with the planetary transform rotating while the stations remain attached to the planet.

**Survey consequence:** a static world-space position is not a reliable parcel coordinate. Before the atlas can assign final geographic coordinates, the capture must include the planet transform and each structure's planet-local transform (or an equivalent stable latitude/longitude and surface-relative frame). The companion JSON now records the per-station displacement vectors.

## 11. Source references

- Live source report: `docs/reports/spatial/haven-spatial-2026-12-12T11-32-59-373Z.json`
- Machine-readable measurements: `docs/reports/spatial/HAVEN_GEOGRAPHIC_TRANSPORT_SURVEY_2026-12-12.json`
- Runtime source: `v-0-6-XXX/KEPLER-REACH_v0.6.179.js`
- Master plan: `docs/design/HAVEN_MASTER_SITE_PLAN_2026-12-12.md`
- Campaign manifest: `docs/reports/spatial/campaigns/haven-instanced-inventory-2026-12-12.json`
