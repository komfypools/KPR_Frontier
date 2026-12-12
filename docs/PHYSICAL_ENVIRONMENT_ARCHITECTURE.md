# KEPLER REACH Physical Environment Architecture

**Project:** KEPLER REACH / Haven Equatorial Frontier  
**Repository:** `komfypools/KPR_Frontier`  
**Branch:** `main`  
**Baseline:** `v-0-6-XXX/KEPLER-REACH_v0.6.177.js`  
**Status:** DRAFT v0.1 — target architecture; implementation and API mapping pending completion of source audit  
**Related:** [Redesign masterplan](HAVEN_PHYSICAL_ENVIRONMENT_REDESIGN_MASTERPLAN.md), [Spatial reference system](HAVEN_SPATIAL_REFERENCE_SYSTEM.md), [Surveyor specification](HAVEN_SURVEYOR_SPECIFICATION.md), [Physical location inventory](HAVEN_PHYSICAL_LOCATION_INVENTORY.md), [Full code audit](audits/KEPLER_REACH_FULL_CODE_AUDIT_v0.6.177.md)

---

## 1. Architecture objective

Create a reusable, data-driven system for constructing coherent planetary places—districts, towns, buildings, roads, railways, stations, ports, landing sites, remote facilities and interiors—while retaining the existing One World runtime as the single authority for identity, transforms, spatial queries, gravity and physical simulation.

The new architecture must support:
- authored and deterministic procedural content;
- stable identities independent of meshes and coordinates;
- distinct logical, visual and physical representations;
- reliable player access, collision and support;
- explicit parentage and geographic placement;
- inspection, measurement and survey evidence;
- atomic construction, rebuild and teardown;
- later reuse for other planets and generated universes.

This document is a target design, not a claim that these systems already exist.

## 2. Runtime boundaries

### 2.1 One World remains authoritative

Do not create a second entity registry, transform graph, gravity service, collision world or movement engine.

The construction layer creates definitions and components, then publishes the resulting logical entities and physical roles through the existing One World / WorldService and physics interfaces. The audit must finish mapping the exact supported calls before implementation.

### 2.2 Celestial hierarchy is a separate logical layer

The current source has a Sun visual/light, Haven/Luna physical roots and several orbit transform groups, but those star/orbit groups do not have stable One World celestial IDs or explicit system/body/orbit relationships. The target architecture should introduce a lightweight **Celestial Content Registry** for universe → system → star → body → orbit → satellite/structure relationships. It references the existing One World body roots; it must not duplicate their runtime transforms or physics. All orbital transforms should derive from the shared world-time authority and deterministic orbital elements; local frame-delta animation is reserved for decorative spin and mechanical animation.

This is especially important because the current asteroid belt is not parented to Haven's moving orbital frame. The full audit tracks these as `ASTRO-001` and `ASTRO-004`.

### 2.3 Four separate representations

Every physical feature should distinguish four related concepts:

1. **Definition** — immutable authored/procedural specification: template, parameters, materials, rooms, openings, physical roles and constraints.
2. **Logical entity** — stable world identity: feature ID, kind, parent ID, body/region/site location, state and lifecycle.
3. **Render representation** — meshes, instanced LOD, materials, lights, decals, animation and visual detail.
4. **Physical representation** — collision proxies, support surfaces, interaction volumes, gravity/access constraints and navigation obstacles.

The render graph is not the logical hierarchy. The collider graph is not the render graph. Explicit mappings connect them.

## 3. Content hierarchy

Target hierarchy:

```
Universe
└── System
    └── Body
        └── Region
            └── District / remote site
                ├── Infrastructure corridor
                │   ├── road / rail / bridge / utility
                │   └── stations / platforms / crossings
                └── Parcel
                    └── Building
                        ├── Floors / structural frame / envelope
                        ├── Rooms / access zones
                        ├── Doors / windows / stairs / ramps
                        ├── Furnishings / equipment / utilities
                        ├── Render meshes
                        ├── Collision proxies
                        ├── Walkable/support surfaces
                        └── Interaction anchors
```

A location can contain several logical siblings (for example, a port site containing a terminal, quay, landing pad, crane, sheds and vessels). Do not force every feature into a building hierarchy if its semantics are infrastructure or vehicle.

Every child gets an explicit `parentId`. Do not rely on automatic immediate-Object3D-parent inference; the current registry only infers that relationship when the immediate render parent itself has a registered identity.

## 4. Definition schemas

The following are conceptual schema shapes. Final property names and validation must be aligned with the existing repository's conventions and audit findings.

### 4.1 Site / district

```js
{
  schema: "kepler-site-definition/1",
  id: "haven-district-0001",
  kind: "district",
  name: "Central Haven",
  bodyId: "haven",
  regionId: "haven-lat02-lon07",
  origin: {
    latitudeDegrees: 0,
    longitudeDegrees: 0,
    altitudeM: 0,
    orientation: [0, 0, 0, 1]
  },
  boundary: { /* geographic polygon or local ENU footprint */ },
  zoning: [],
  access: {},
  infrastructureLinks: [],
  parcels: [],
  seed: 12345,
  templateId: "haven-equatorial-settlement"
}
```

A site definition owns:
- geographic/body identity and survey origin;
- boundary and terrain constraints;
- parcel/block layout;
- road/path/rail/utility reservations;
- public-space and service requirements;
- entry/exit and transport links;
- deterministic seed and template version.

### 4.2 Building

```js
{
  schema: "kepler-building-definition/1",
  id: "haven-building-0001",
  parentId: "haven-parcel-0001",
  kind: "building",
  name: "Example Facility",
  templateId: "frontier-service-hall",
  version: 1,
  placement: {
    bodyId: "haven",
    regionId: "haven-lat02-lon07",
    enuOriginId: "haven-survey-origin-0001",
    eastM: 0,
    northM: 0,
    upM: 0,
    headingDegrees: 0
  },
  structure: {},
  floors: [],
  rooms: [],
  openings: [],
  roof: {},
  utilities: [],
  collision: [],
  supportSurfaces: [],
  interactionAnchors: [],
  visualStyle: {}
}
```

The building definition describes intent and constraints. It does not contain transient Three.js object references.

### 4.3 Component roles

Every generated component must declare a semantic role. Examples:

- `render-only`;
- `structural-collision`;
- `door-leaf`;
- `door-frame`;
- `window-glass`;
- `walkable-floor`;
- `walkable-roof`;
- `stair-tread`;
- `ramp-surface`;
- `rail-barrier`;
- `interaction-volume`;
- `navigation-obstacle`;
- `trigger-volume`;
- `decorative`.

A component's role controls which runtime systems receive it. Transparent glass, door panels, trim, furniture, signs and decorative meshes must not become solid merely because they are descendants of a broad root group.

## 5. Construction pipeline

Construction should be transactional and ordered:

1. **Validate definition** — schema, IDs, template version, dimensions, references, finite transforms and supported roles.
2. **Resolve placement** — body, geographic coordinates, terrain sample, ENU frame, slope and parcel fit.
3. **Validate site constraints** — setbacks, overlaps, access corridors, utilities, terrain cut/fill and clearance.
4. **Create logical root** — stable entity ID, kind, parent ID, body/region/site metadata and lifecycle owner.
5. **Create render hierarchy** — component meshes and instanced LOD; no automatic physics assumptions.
6. **Create physical proxies** — collision and support shapes with explicit role IDs and logical owner references.
7. **Register through One World** — entity, transform, physical metadata, collider/support references and parent IDs.
8. **Create interactions** — doors, room access, terminals, service points and navigation anchors.
9. **Validate postconditions** — every required component exists, registrations succeeded, bounds are sane, no orphan IDs and no duplicate ownership.
10. **Commit construction** — mark feature active and expose it to spatial inspection.

If any required step fails, roll back the entire feature: remove registry entries, support/collider references, scene objects, event listeners, timers and owned GPU resources. A partial visual building must not masquerade as a completed physical building.

## 6. Collision and support architecture

**Important v0.6.177 integration note:** `WorldService.registerPhysicalEntity()` currently adds One World semantic tags (for example `solid`, `collision`, `walkable`, `support`) but does not itself add geometry to the movement solver's `solidColliders` or `walkableSurfaces` arrays. The current `registerWalkableSurface()` helper is private, and solid-collider discovery runs as a one-time initialization pass. The construction architecture must introduce a single, explicit physical-component registration boundary that updates both One World discovery metadata and the actual physics/support structures. Do not treat a One World `solid` tag as proof that the player collision solver will block against the object.

### 6.1 Explicit collision proxies

Use simple authored proxies:
- boxes for rectilinear walls/frames;
- capsules/cylinders for posts/pipes;
- dedicated convex/simple shapes for irregular elements where supported;
- multiple proxies for door openings, corners, stair flights and compound structures.

The current runtime uses local AABB-based collider proxies and swept actor movement. Keep that as the default lightweight solver where it is adequate, but author proxies intentionally. Do not treat a render mesh's full bounding box as an exact physical shape.

### 6.2 Openings and state

Doors and gates require explicit state:
- closed;
- opening;
- open;
- closing;
- locked/blocked (where applicable).

Collision should follow the physical leaf/frame state. A doorway is not a permanent full-width solid wall. Glass may block movement while remaining visually transparent, but that role must be explicit. Windows should not automatically be walkable or collision-free merely because they are transparent.

### 6.3 Walkable/support surfaces

Each support surface requires:
- stable support ID;
- logical owner ID;
- body/site context;
- local geometry and transform;
- intended slope and access constraints;
- moving-support behavior if its parent moves;
- cleanup linkage.

Floors, roofs, stairs, ramps, platforms, bridge decks, vehicle decks and carriage gangways should be explicit. The current shared actor-support sampler depends on global `activeSurfaceBody`; the target API must be actor/body-context-aware before multi-body NPC and autonomous actor use is expanded.

### 6.4 Collision versus navigation

Collision answers whether a physical actor can occupy/traverse space. Navigation answers whether a route is safe and useful for an actor profile.

A route validator must account for the actor envelope (capsule radius/height or vehicle hull), not only a centreline ray. Door state, slope, support continuity, minimum clearance and unknown geometry should be reported.

## 7. Building and interior model

A building should expose semantic spaces, not only meshes.

### 7.1 Rooms

Each room has:
- stable room ID and parent building ID;
- floor/support reference;
- boundary or volume;
- entrances and connections;
- intended use;
- access permissions/state;
- interaction anchors and utility endpoints.

A room graph supports navigation, NPC schedules, service interactions and inspection.

### 7.2 Doors and windows

Openings are first-class features:
- stable ID;
- parent wall/building/room references;
- transform and clear dimensions;
- state and access behavior;
- collision proxy mapping;
- interaction anchor;
- animation or motion constraints.

### 7.3 Utilities

The construction system should reserve and expose connection points for:
- power;
- lighting;
- water/fluids;
- communications;
- life support/air;
- heating/cooling;
- waste and maintenance.

Utilities can be staged; a simple shop need not simulate all of them. The schema should nevertheless make missing services explicit rather than silently assume a complete facility.

## 8. Town, district and infrastructure planning

The town generator should consume a district plan rather than place unrelated buildings independently.

### 8.1 Layout sequence

1. Survey terrain, slope, water, hazards and existing natural features.
2. Establish district boundary and orientation.
3. Reserve major corridors: rail, road, utilities, pedestrian routes and service access.
4. Place public realm: central plaza, promenade, market, civic spaces and landmarks.
5. Define parcels by zoning, size, frontage, access and service constraints.
6. Place building templates against parcel constraints.
7. Validate circulation, accessibility, emergency access and sightlines.
8. Generate secondary details, signage, landscaping and visual dressing.
9. Publish every district/building/infrastructure identity and survey record.

### 8.2 Infrastructure coordination

Railway, spaceport, town and waterfront must be planned in one spatial coordinate system. The design should define:
- rail right-of-way and safety envelope;
- station platform and building parcels;
- road/footpath crossings;
- spaceport flight/landing and vehicle circulation envelopes;
- port/quay access and maritime navigation channels;
- service and freight yards;
- public and restricted areas.

A bounding-box overlap is an alert for review. Final acceptance uses appropriate shape/clearance tests and live traversal.

## 9. Procedural generation and future worlds

Haven should be the reference implementation, not a one-off generator.

A procedural world/site/building result should be reproducible from:
- canonical body ID and region;
- deterministic seed;
- template and schema version;
- generation rules and constraints;
- explicit author overrides.

Store the inputs and a concise generation explanation. Randomness must be seeded and isolated so adding one optional decorative feature does not reshuffle unrelated buildings or identities.

Generated worlds should share the construction contract, not necessarily the same visual style. Different planets/civilizations can use different templates, materials, room programs and infrastructure standards while retaining consistent identity, spatial, physical and evidence semantics.

## 10. Migration strategy

Do not patch every legacy constructor in place as the long-term architecture.

1. Preserve v0.6.177 and all prior releases.
2. Add the construction contracts and tests alongside the existing systems.
3. Build a vertical slice in a new content definition.
4. Validate it in the live runtime and Surveyor.
5. Replace one legacy location at a time using stable IDs and explicit migration/disposition records.
6. Retain working economy, ecology, NPC, transport, vehicle and time systems through adapters.
7. Remove obsolete geometry only after the new equivalent passes acceptance.
8. Preserve compatibility IDs or explicit aliases for any location referenced by gameplay state, saved waypoints or evidence.

The migration should avoid simultaneous rewrites of the renderer, physics engine, One World registry and all content. Stabilize the interfaces first, then replace content in stages.

## 11. Testing and acceptance

### Static / unit
- schema validation;
- stable ID and parent-ID validation;
- deterministic generation;
- placement constraints;
- transactional rollback;
- registry/collider/support lifecycle;
- door state and collision mapping;
- actor-specific body-aware support;
- route actor-envelope clearance.

### Browser integration
- instantiate a representative building;
- inspect all logical/physical entities;
- traverse entrance, rooms, stairs/ramps and exits;
- verify doors/openings and collision;
- compare render and physical bounds;
- rebuild/remove and confirm no stale registry or support records.

### Live visual
- capture overview, approach, street-level, entrance, interior and rear/service views;
- inspect scale, readability, sightlines, lighting and material consistency;
- compare on hardware GPU and software-rendered browser where available.

### Performance
- measure draw calls, triangles, frame time, memory and collider count;
- pool repeated geometry/materials;
- use instanced LOD for distant scenery;
- promote only nearby/interactive generated features to detailed addressable entities;
- never require per-frame full scene scans for ordinary gameplay.

## 12. Open audit dependencies

This architecture must be reconciled with the completed source audit before implementation:
- exact WorldService registration/update/remove semantics;
- full collider cache and actor sweep/slide behavior;
- body-aware support query redesign;
- modular asset ownership/disposal semantics;
- current public API shape and initialization lifecycle;
- player/agent movement arbitration and route execution;
- station/vehicle/ship interior access and moving support;
- all site constructors and current live physical inventory;
- existing SpaceTool survey/export/archive contracts.

The current v0.6.177 source has known gaps documented in the audit. This architecture is intentionally designed to close them without creating a parallel world system.

---

## Appendix A — Design rules

1. One World is the source of truth.
2. Every meaningful feature has one stable logical identity.
3. Every child has an explicit logical parent.
4. Render meshes never imply physical roles.
5. Collision and support are explicit components.
6. Doors/openings are stateful features.
7. Construction and teardown are atomic.
8. Coordinates always state body, frame and units.
9. Procedural results are deterministic and explainable.
10. Survey and acceptance evidence is first-class.
11. LOD visuals are not mistaken for playable buildings.
12. A building is not accepted until a player can actually use it.


---

## 13. Mandatory contracts added by the v0.6.177 source-audit continuation

The following requirements are now mandatory architecture gates, not optional implementation suggestions. They reconcile this target design with confirmed source behavior recorded in [the source-audit continuation](audits/KEPLER_REACH_SOURCE_AUDIT_CONTINUATION_v0.6.177.md).

### 13.1 Transactional entity hierarchy and removal

- Every logical child must carry an explicit `parentId`; render parenting is not sufficient.
- A construction transaction must record every entity, collider, support, navigation/access registration, listener, timer and owned resource it creates.
- Removal policy must be explicit per entity kind: `cascade`, `reject-if-children`, or deliberate `reparent`. There is no implicit orphaning.
- Cascade removal runs in reverse dependency order and reconciles One World, physical-body, collider, support, navigation, interaction and visual registries.
- A failed construction/removal operation must either restore the previous consistent state or return a structured incomplete-rollback report. Silent partial success is forbidden.
- Repeated removal and cleanup after partial construction must be idempotent.

### 13.2 Actor- and body-aware support contract

The current support sampler uses the global player-selected surface body. The target contract must take an explicit body/frame context from the actor or its authoritative gravity/body association. It must not infer an external actor's terrain from the player's current mode.

Each support registration must include:
- stable support ID and logical owner ID;
- celestial body/frame ID;
- support geometry and local-to-world transform source;
- walkability, slope and access constraints;
- moving-support policy;
- removal dependencies.

Support candidates from incompatible body/facility frames must be excluded before nearest-surface selection. Tests must query Haven and Luna actors concurrently while the player changes bodies.

### 13.3 Strict spatial input validation

- World position arrays must contain exactly three finite numeric components.
- Quaternions must contain exactly four finite numeric components and must be non-degenerate before normalization.
- Numeric-string coercion must be an explicit API decision, never an accidental side effect.
- All registry writes validate identity, parent references, body/frame references and transforms before mutating any authoritative registry.
- Invalid values must be rejected, not silently truncated, clamped to a plausible coordinate or converted to zero.

### 13.4 Resource ownership and release

A shared resource ledger is required for geometries, materials, textures, render targets and other GPU-backed resources.

- Ownership must be explicit for loaded assets, generated components, clones, previews and fallback objects.
- Shared resources require reference-counted handles or another auditable shared-ownership mechanism.
- Replacing/removing one model may release only resources no longer referenced by any live owner.
- Failed loads and failed construction transactions release only resources acquired by that transaction.
- Runtime teardown releases only runtime-owned resources; it must not blindly traverse and dispose arbitrary scene resources.
- Tests must cover repeated load, clone, replace, preview, rollback and destroy with shared materials/textures. Browser tests should observe renderer memory trends over repeated cycles.

### 13.5 Current-release verification

Historical model tests remain valuable for compatibility but cannot stand in for current-release behavior. The test plan must:
- exercise coordinate, navigation, support and registry contracts against the current canonical release or extracted shared modules;
- add the missing SpaceTool preflight test or remove its stale package-script reference;
- run both `npm test` and `npm run test:spacetool` in CI;
- keep static/unit, browser integration and live visual acceptance results separate and accurately labelled.

### 13.6 Implementation dependency order

Do not begin the town/building migration until the following foundations are implemented and accepted in order:

1. **Identity and validation:** strict vector/quaternion schemas, stable IDs, explicit body/frame references and parent graph validation.
2. **Lifecycle transactions:** construction journal, dependency graph, rollback, hierarchy-aware removal and idempotent cleanup.
3. **Physical registration boundary:** one adapter that registers/unregisters collider, support and navigation roles alongside One World metadata.
4. **Coordinate frames:** body-fixed and facility/site ENU frames with reversible transforms, explicit units, origin identity and epoch/version where relevant.
5. **Actor support and movement:** body-aware support selection, moving-support frame ownership, actor-volume collision and clearance validation.
6. **Resource ownership:** geometry/material/texture ledger and safe asset clone/replace/dispose semantics.
7. **Access and room graph:** doors, stairs, ramps, room connectivity, service access and NPC/player traversal.
8. **Deterministic simulation integration:** fixed-step scheduling by subsystem with measured catch-up and frame budgets.
9. **Survey and acceptance:** current-release live capture, spatial inventory, clearance checks, screenshots and reproducible evidence.
10. **Reference vertical slice:** one fully functional building on a surveyed parcel, validated end-to-end before migrating the rest of Haven.

This sequence deliberately puts shared world correctness before architectural production. It preserves working gameplay systems and allows each migration to be measured against a stable contract.
