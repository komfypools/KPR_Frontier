# Haven Existing Built-Environment Register

**Date:** 2026-12-12  
**Source baseline:** `KEPLER-REACH_v0.6.179.js` on `main`  
**Purpose:** Source-derived inventory for the ground-up Haven built-environment redesign  
**Status:** Initial register — not a demolition instruction or final site plan

## 1. How to read this register

This register separates three kinds of information:

- **Source-confirmed:** explicitly named or constructed by the v0.6.179 runtime source.
- **Live-survey observation:** present in the six-view campaign or its spatial reports.
- **Planning inference:** a likely design dependency or question that must be checked before the master plan is approved.

Existing dimensions, coordinates, materials, and parameters below describe the old implementation. They are **not** approved design requirements for the replacement.

## 2. World and settlement frame

| Item | Existing implementation | Evidence / status |
|---|---|---|
| Haven planet | Radius configured as 330 world units; planet position configured at `[0, 0, -650]`. | Source-confirmed. |
| Main settlement anchor | Local frame uses longitude 0.08 rad and latitude 0.12 rad; settlement elements are placed in an east/north surface-relative frame. | Source-confirmed. |
| Terrain | Procedural terrain profile and embedded land/ocean heightfield; settlement placements sample terrain elevation. | Source-confirmed at system level; detailed parcel elevations still need extraction. |
| Surface water | Separate Haven surface-water rendering creates lake and river meshes from terrain-water geography; global ocean is a separate spherical surface. | Source-confirmed. |
| Main settlement | Generated as a district group attached to the Haven world. | Source-confirmed. |
| Ecological and decorative content | Flora, fauna, habitat reserve, resource nodes, and decorative mineral/rock features are generated alongside the settlement. | Source-confirmed; not all are structures and they must be classified separately. |

## 3. Main settlement built environment

### 3.1 Shops and businesses

| Existing asset | Current implementation | Redesign classification |
|---|---|---|
| Moon Man's Rx | A small registered shop group created at local settlement offset `(78, 34)`; proxy body, roof, signboards, and posts. Metadata declares walls, floor, doors, windows, and interior absent. | Retain the shop function/name only if desired; redesign the building from its footprint and access upward. |
| Sancho's Armory | A small registered shop group created at local settlement offset `(78, -34)`; proxy body, roof, signboards, and posts. Metadata declares walls, floor, doors, windows, and interior absent. | Retain the shop function/name only if desired; redesign the building from its footprint and access upward. |
| Whizz's Dance House | Registered open-front entertainment building at local settlement offset `(22, -34)); floor, side/rear walls, roof, DJ booth, lights, dance floor, and props are constructed. Metadata declares doors/windows absent and open-front true. | Preserve entertainment function as a design input; redesign complete venue, entry, circulation, envelope, and interior. |

**Important source detail:** the two shop proxies are not literally only flat billboards: each has a 9 × 3.4 × 6 body, a 10 × 0.42 × 6.8 roof, signboards, and posts. Their metadata nevertheless describes them as incomplete structures. The replacement should not inherit this proxy-stage construction.

### 3.2 Settlement civic and public realm

The source contains the following named design packages or construction groups:

- Settlement entrance gate and sign.
- Western town grid with straight streets, rectangular blocks, and sidewalks.
- Three modular buildings around a small plaza; exact individual building identities need a further source/runtime inventory.
- Central circular gathering court with tiered fountain.
- Raised planter beds and garden sculptures.
- Pedestrian arcade leading toward the outdoor cinema.
- Retro drive-in amphitheatre with screen, surround, low stage, speaker pylons, curved seat rows, and rear service block.
- Smaller side paths and illuminated guide studs.
- Alien ornamental trees and decorative mineral/rock features.

**Source warning:** the source comment describes a broad pedestrian promenade from the landing pad through the settlement gate toward the outdoor cinema, but the associated construction loop currently has a zero iteration limit (`i < 0`). Treat that promenade as an intended but currently unbuilt/disabled feature until live evidence proves otherwise. Do not assume it exists because the comment describes it.

### 3.3 Habitat and ecological interfaces

- Haven wildlife reserve with fenced habitat and an opening double gate.
- Habitat rails are described in source comments as physical barriers for small wildlife.
- Resource nodes and vegetation are placed with clearance logic intended to protect building footprints.
- Fauna and flora are generated with separate deterministic random streams.

These systems are not ordinary buildings. The redesign must reserve habitat and ecological zones and avoid accidentally placing structures, roads, or high-traffic paths through them. Whether the reserve boundary or location changes is a master-plan decision.

## 4. Other Haven destinations and landmarks

| Existing destination | Source-confirmed construction | Classification |
|---|---|---|
| North Pole Observatory | Polar site with raised circular deck, observatory tower, glazed pod, supports, beacon, lighting, and sign. | Built landmark; include in the global Haven destination plan. |
| Lemmy's Ranch / south-pole saloon | South-pole site with floor, rear and side walls, open front, porch, sign, lanterns, bar, shelves, and stage/performance area. The source section labels it both as the south-pole destination and the Last Chance Saloon in comments, while its visible sign says Lemmy's Ranch. | Built landmark/business; reconcile naming and gameplay identity before redesign. |
| Old Survey Relay | Named outer-Haven point of interest in source comments. | Landmark candidate; exact geometry and function need inventory. |
| Crystal Basin | Named outer-Haven point of interest. | Likely geological/natural destination; do not classify as a building without further inspection. |
| Ridge Arch | Named outer-Haven point of interest. | Natural-versus-constructed status requires inspection. |

## 5. Railway and equatorial frontier infrastructure

The railway is a distinct built-infrastructure package installed as `KR_HAVEN_EQUATORIAL_FRONTIER` under the Haven planet world.

### 5.1 Existing system components

Source confirms:
- Equatorial landbelt/rail corridor.
- Continuous rail path generated from terrain-following samples.
- Rail, sleepers/ballast, and support infrastructure.
- Water-crossing bridge modules, including fixed and movable span types.
- Bridge hinges and bascule counterweights for movable spans.
- Train/rail interlocks and vessel-passage controls.
- Stations and passenger platforms/boarding surfaces.
- Long Haul train consist, including locomotive, tender, carried spacecraft/launch car, freight car, and security car.
- Passenger and NPC interaction systems associated with the train.

The rolling stock and NPCs are moving/gameplay entities, not fixed structures. They remain outside automatic demolition scope. The track, bridge, station, platform, access, and support infrastructure are within the redesign scope.

### 5.2 Legacy parameters — record only, do not reuse automatically

| Parameter | v0.6.179 source value | Interpretation |
|---|---:|---|
| Track path sampling segments | 720 | Curve/path sampling resolution, not a count of bridges or stations. |
| Navigation channel width | 18.0 units | Legacy water-navigation constraint. |
| Bridge clearance | 5.8 units | Legacy under-bridge clearance. |
| Bridge deck width | 26.0 units | Legacy water-bridge deck width. |
| Track gauge | 4.6 units | Legacy track gauge. |
| Belt half-width | 24 units | Legacy corridor-generation parameter. |
| Train speed | 8.5 units/s | Legacy train simulation parameter. |

These values are useful when auditing compatibility with existing trains and vessels, but they are not automatically suitable dimensions for the new civil design.

### 5.3 Redesign questions

- Is the equatorial railway route retained, shifted, shortened, or substantially rerouted?
- Which destinations must have stations, and what passenger/freight functions do they serve?
- Which water crossings should be fixed bridges, movable spans, tunnels, ferries, or avoided?
- What vessel classes and air-draft/beam envelopes must the crossings support?
- What are the independent pedestrian, maintenance, emergency, and freight access routes?
- How should rail structures meet terrain and settlement parcels without forcing buildings into the railway clearance envelope?

## 6. Maritime and spaceport infrastructure

### 6.1 L'Astrolabe offshore spaceport

The source creates `KR_L_ASTROLABE_OFFSHORE_SPACEPORT` on the Haven ocean at approximately latitude 0.02 rad, longitude 1.75 rad.

Current major components include:
- Main deck: 76 × 1.8 × 56 units.
- Walkable deck-top surface: 73 × 0.12 × 53 units.
- Landing pad: radius 13 units.
- Tower with roof/cap surfaces.
- Service shed, crane, lighting, signage, pontoons, and legs/supports.
- Spacecraft landing marker and player landing/boarding interactions.

The live spatial audit repeatedly reports broad-phase AABB candidates between railway bridge/deck/walkway elements and the L'Astrolabe root/deck/support family. These are not confirmed mesh penetrations. For redesign, treat the port and railway as two independent systems whose geometry, navigation envelope, and interface must be planned together.

### 6.2 Mainland shore terminal

The source creates `KR_HAVEN_MAINLAND_SHIPPING_DOCK`, described as 92 m along the equatorial sea lane from L'Astrolabe.

Current components include:
- Shore dock group with local walk bounds.
- Main quay: 32 × 1.1 × 25 units.
- Solid-collider and walkable-surface registration.
- Passenger launch and personal watercraft systems connect to the maritime environment.

The 92 m separation is a legacy placement relationship, not an approved design constraint.

### 6.3 Maritime moving assets

- Eight-person passenger launch.
- Personal watercraft.
- Related boarding, driving, disembarkation, and movement logic.

These are not fixed structures. Preserve their gameplay functions while redesigning their docks, boarding points, navigation corridors, and shore/spaceport interfaces.

## 7. Live spatial evidence to carry into design

The v0.6.179 six-view campaign covers orbital overview, Haven approach, central settlement, railway corridor, spaceport interface, and terrain perimeter.

The instance-aware inventory reconciles 2,003 active entity records into 1,478 ordinary Object3D entries, 520 InstancedMesh physical instances, and five logical non-Object3D records.

The audit reports:
- 167 unique AABB overlap pairs across railway–spaceport and settlement–railway families;
- no building-to-building AABB overlap findings in the inspected report;
- incomplete building-feature metadata for Moon Man's Rx and Sancho's Armory;
- incomplete/limited registered-inventory and mesh-level coverage.

Use this evidence to prioritize interface planning and to define new validation tests. Do not treat the overlap pairs as confirmed collisions or use them to decide final building locations by themselves.

## 8. Items not yet fully inventoried

The following work is required before the master site plan can be considered complete:

1. Extract every registered structure, station, platform, bridge, support, dock, and building ID from the runtime source and live world.
2. Identify the three modular buildings around the central plaza and every other unnamed settlement structure.
3. Determine the exact station list, station positions, platform dimensions, and service roles.
4. Inventory the bridge count, individual spans, hinge positions, support footprints, and water-channel envelopes.
5. Inspect all polar and outer-Haven landmarks and resolve Lemmy's Ranch / Last Chance Saloon naming.
6. Map every structure's world-space footprint and terrain elevation; the source's local offsets alone are not a complete parcel map.
7. Separate built structures from decorative props, vegetation, fauna, resources, vehicles, and natural geological features.
8. Verify current live visual condition against source construction; source definitions do not prove that every object rendered or remained in the scene.

## 9. Preliminary retain/redesign policy

| Category | Default treatment for the redesign |
|---|---|
| Existing building geometry | Replace from scratch. |
| Existing building functions and names | Candidate inputs only; retain only where useful and approved. |
| Existing street/plaza/cinema layout | Replan as a connected public-realm system. |
| Railway civil infrastructure | Redesign as a complete transport system; preserve train compatibility deliberately. |
| L'Astrolabe and shore port structures | Redesign as a coordinated port/spaceport system; do not assume current placement is fixed. |
| Train, launch, boats, watercraft, spacecraft | Preserve as gameplay assets unless separately scoped. |
| Terrain, water, planetary geography | Treat as existing site conditions, not demolition targets. |
| Flora, fauna, habitat, natural POIs | Protect and coordinate with the master plan; change only through separate ecological/site decisions. |
| Economy, missions, inventory, entity registry, physics services | Preserve behavior unless a specific structural interface requires a scoped change. |

## 10. Next deliverable

Convert this register into a **Haven Master Site Plan** with district boundaries, transport corridors, public spaces, port/spaceport zone, station/parcel reservations, ecological exclusions, and elevation/access rules. Use live world-space measurements and the six-view evidence; do not hard-code legacy offsets as the new layout.
