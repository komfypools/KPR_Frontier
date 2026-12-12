# Haven Built-Environment Redesign Brief

**Date:** 2026-12-12  
**Repository:** `komfypools/KPR_Frontier`  
**Baseline runtime:** KEPLER REACH v0.6.179  
**Status:** Planning baseline — no demolition or construction changes authorized by this document

## 1. Purpose

Haven is moving from incremental repair of the existing built environment to a ground-up redesign. Existing structures are reference material, not assets that must be preserved or repaired.

The objective is to design a coherent, functional built environment first, then replace the existing structures deliberately and validate the new environment as an integrated system.

This is a planning and documentation milestone. It does not authorize deleting, moving, disabling, or modifying live structures.

## 2. Design principle

**Retain what is useful about the world; do not inherit the old construction.**

Existing structures may be studied for:
- useful destinations, landmarks, gameplay functions, and player expectations;
- terrain, shoreline, elevation, and access relationships;
- transport destinations and required connections;
- scale references and spatial context.

They should also be studied for failure patterns:
- awkward or obstructed circulation;
- unclear entrances and inaccessible interiors;
- poor building-to-terrain transitions;
- accidental intersections or ambiguous vertical layering;
- incomplete collision, support, or walkability definitions;
- buildings that exist as visual proxies without complete physical structure.

The old AABB overlap findings are historical diagnostic evidence only. They are not a list of confirmed defects, and they are not a requirement to reproduce the old placements.

## 3. Scope

The redesign covers the built environment as a connected system, not just the three currently classified building records.

### 3.1 Included in the redesign

- Settlement buildings and businesses, including the existing Moon Man's Rx, Sancho's Armory, and Whizz's Dance House locations/functions.
- Public, civic, commercial, residential, industrial, and service structures that are part of Haven.
- Railway civil infrastructure: track alignment, rail beds, bridges, movable spans, piers, platforms, stations, access paths, and passenger interfaces.
- Spaceport and port structures, including the L'Astrolabe interface, decks, supports, docks, quays, and shore connections.
- Walkways, stairs, ramps, plazas, retaining structures, foundations, and other fixed or movable built connections.
- Building interiors, doors, windows, floors, roofs, collision geometry, and walkable/support surfaces.

### 3.2 Not automatically included in demolition

The following are not buildings or fixed civil structures and must not be removed merely because the built environment is being redesigned:
- the planet, terrain heightfield, coastlines, water, and other natural world geometry;
- trains, ships, spacecraft, vehicles, NPCs, fauna, and other moving entities;
- economy, inventory, mission, time, gravity, and other gameplay systems;
- the underlying world/entity registries and diagnostic tooling.

Their interfaces with the new structures will be designed and tested. If a later design decision requires changing one of these systems, that change must be separately scoped.

## 4. Verified baseline

The baseline is the six-view live campaign `haven-instanced-inventory-2026-12-12`, run #17, using KEPLER REACH v0.6.179.

- Six calibrated viewpoints were captured: orbital overview, Haven approach, central settlement, railway corridor, spaceport interface, and terrain perimeter.
- The campaign manifest reports six of six captures, six distinct measured camera poses, stable camera brackets, and a passing campaign coverage audit.
- The six spatial reports consistently account for 2,003 active entity records:
  - 1,478 ordinary Object3D entries;
  - 520 individually identified InstancedMesh physical instances;
  - five logical non-Object3D records.
- The five logical records are world-boundary/gravity-field definitions, not missing building meshes.
- The live spatial inspector is registered-inventory-only. It does not establish complete render-scene coverage or mesh-level penetration.
- The 167 unique AABB overlap pairs are broad-phase candidates, not confirmed mesh intersections. They should not be treated as a demolition repair queue.
- Existing building-feature metadata identifies Moon Man's Rx and Sancho's Armory as roof-only/incomplete physical structures. Whizz's Dance House has more declared structure but lacks door/window declarations and has an open-front flag.
- Operator notes on the campaign include a spaceport boundary-layer concern and a report that towns appeared underwater. These are investigation prompts, not independently verified diagnoses.

### 4.1 What the baseline proves — and does not prove

It proves that the six planned camera viewpoints and the registered entity inventory were captured and reconciled.

It does not prove:
- complete inventory of every render-scene object;
- correct terrain, shoreline, or water placement;
- correct collision, support, or walkability for every mesh;
- correct door, window, interior, or access functionality;
- that any AABB overlap is a real physical penetration;
- that the existing site plan is the best location plan for the redesign.

The baseline is therefore a reference snapshot, not acceptance of the current environment.

## 5. Redesign workflow

### Phase A — Preserve and classify the baseline

1. Keep the six original reports, screenshots, manifest, and v0.6.179 release immutable.
2. Build a structure and infrastructure register from source definitions and live evidence.
3. Classify each item by function, location, footprint, elevation, dependencies, access, and gameplay interfaces.
4. Separate fixed structures from terrain, moving entities, decorative props, and logical gameplay records.
5. Record what should be retained conceptually, redesigned, relocated, consolidated, or retired.

**Exit condition:** every known built-environment system has an inventory entry and a clear classification; unknowns are explicitly marked.

### Phase B — Establish the Haven master plan

1. Define the overall site framework and district boundaries.
2. Reserve transport corridors, public spaces, service routes, utility zones, and future expansion areas.
3. Decide the relationship between settlement, railway, coast, port, and spaceport.
4. Establish parcel/structure footprints and elevation datums.
5. Define pedestrian, vehicle, rail, ship, and emergency access.
6. Set design-scale conventions and clearance rules.

**Exit condition:** an approved site plan exists before detailed building construction begins.

### Phase C — Design the structural systems

Design the major systems as coordinated packages:
1. terrain interfaces, foundations, retaining and shoreline structures;
2. railway alignment, bridges, stations, platforms, and movable spans;
3. port/spaceport decks, supports, docks, and access;
4. public realm and circulation;
5. individual buildings and their interiors.

The exact order may change after the master plan, but interfaces and datums must be shared rather than invented independently by each structure.

**Exit condition:** each package has dimensions, placement, connections, access, and collision/support requirements.

### Phase D — Replace incrementally

1. Keep the existing world available as the comparison baseline.
2. Implement replacement structures in controlled, testable groups.
3. Validate each group's geometry, transforms, collision, support, access, and visual integration.
4. Only retire corresponding old structures after the replacement passes its acceptance checks.
5. Repeat until the old built environment has been fully superseded.

**Exit condition:** no required gameplay destination or interface is lost, and the replacement passes the agreed environment checks.

## 6. Required standards for every new structure

Each structure must have a design record containing:

- stable ID and display name;
- purpose and gameplay function;
- district and parcel;
- world position, orientation, dimensions, and elevation datum;
- footprint and foundation/terrain interface;
- entrances, exits, circulation, and accessibility;
- exterior and interior components;
- doors and windows where applicable;
- collision geometry and collision ownership;
- walkable/support surfaces and their ownership;
- interfaces to roads, railway, docks, utilities, and adjacent structures;
- dependencies and neighboring clearances;
- construction tests and live acceptance evidence.

A visually complete model is not considered complete if its access, collision, support, or gameplay interfaces are missing.

## 7. Acceptance principles

The redesigned environment should be accepted against explicit checks rather than appearance alone:

- no unintended mesh intersections;
- deliberate and documented structural connections where objects meet;
- continuous, usable circulation routes;
- valid terrain contact and foundations;
- correct collision and walkable/support registration;
- working doors, entrances, interiors, platforms, and boarding interfaces;
- adequate clearance for trains, ships, spacecraft, vehicles, and pedestrians;
- stable transforms and reproducible live inspection;
- no regression to unrelated economy, entity, or gameplay systems.

Broad-phase bounds checks remain useful for candidate detection but cannot alone certify mesh-level correctness.

## 8. Open design decisions

These remain open and must be resolved during master planning rather than guessed in code:

- architectural style and visual language;
- district names, boundaries, density, and intended character;
- which existing destinations retain their function and which are retired;
- whether the railway route and station locations remain, move, or are reconfigured;
- the long-term role and placement of L'Astrolabe and the shore port;
- shoreline, water, and settlement elevation policy;
- building scale, parcel dimensions, and expansion strategy;
- required vehicle classes and clearance envelopes;
- which moving entities and gameplay systems need new structural interfaces.

## 9. Immediate next deliverable

Create a **Haven Existing Built-Environment Register** from the current v0.6.179 source and six-view evidence. It should list structures and infrastructure by system, distinguish known facts from inferred relationships, identify dependencies, and record what is worth retaining as a function versus what should be redesigned.

This register will feed the master site plan. No live-world demolition or game-runtime changes are part of this first planning milestone.

## 10. Source references

- Live spatial audit: `docs/audits/HAVEN_LIVE_SPATIAL_AUDIT_2026-12-12.md`
- Six-view campaign manifest: `docs/reports/spatial/campaigns/haven-instanced-inventory-2026-12-12.json`
- Runtime baseline: `v-0-6-XXX/KEPLER-REACH_v0.6.179.js`
- Campaign: `haven-instanced-inventory-2026-12-12`, GitHub Actions run [#17 / 48969079045](https://github.com/komfypools/KPR_Frontier/actions/runs/48969079045)
