# Haven Physical Environment Redesign Masterplan

**Project:** KEPLER REACH / Haven Equatorial Frontier  
**Repository:** `komfypools/KPR_Frontier`  
**Target branch:** `main`  
**Baseline under review:** `v-0-6-XXX/KEPLER-REACH_v0.6.177.js`  
**Baseline blob:** `c29c7038c01fef57aaa6ff1f292203f6789e240a`  
**Status:** Planning baseline — source audit and live-world verification are in progress  
**Scope:** Complete redesign of the physical 3D gameplay environment and its integration with the existing One World architecture

---

## 1. Executive direction

Haven is to become the reference implementation for a coherent, physically navigable, inspectable planetary environment. We are not merely refreshing a few old buildings. We are redesigning the physical environment as a connected whole:

- settlements, towns, districts and individual buildings;
- roads, paths, railways, stations, bridges and transport corridors;
- spaceport and orbital/landing interfaces;
- ranches, saloons, observatories, promenades, public spaces and remote facilities;
- interiors, access systems, furnishings, utilities and interactive spaces;
- the surrounding terrain and the transitions between natural and constructed environments.

The design must feel as though all these places belong to the same planet, civilization, technology level and lived-in world. The settlement plan, transport network, terrain, architecture and gameplay systems must reinforce one another.

**The existing physical structures are not the design constraint.** They are legacy content and evidence about existing gameplay systems. Retain useful mechanics and architectural foundations; replace, relocate or retire physical content where the new coherent plan requires it. Preserve historical releases and audit evidence.

The larger ambition is to make Haven a reference/template for creating other coherent worlds: planets, regions, settlements, infrastructure and buildings generated from explicit rules and reproducible data rather than disconnected one-off scene construction.

## 2. Non-negotiable engineering principles

### 2.1 One World remains authoritative

The existing One World model is the authoritative runtime for world identity, transforms, physical registration and spatial queries. New content must integrate with it rather than create a parallel world model.

The v0.6.177 source contains a `WorldService` facade that delegates to the existing registry, and physical-body registration is intended to publish into that same world model. This is a foundation to preserve and verify, not permission to assume every current object is correctly registered.

Reference: [WorldService in v0.6.177](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L1702-L1755)

### 2.2 One physical object, one coherent identity

Every constructed feature must have a stable logical identity independent of its display name, mesh names or current coordinates.

A building is not just a collection of meshes. It is a logical entity with:
- stable entity ID and feature type;
- parent relationships (planet, region, district, parcel, building, room);
- geographic and local placement;
- render representation;
- physical/collision representation;
- walkable/support surfaces where applicable;
- access and interaction definitions;
- lifecycle and inspection metadata.

Meshes and colliders may be numerous, but they must resolve back to a coherent logical object.

### 2.3 Render geometry and physical geometry are separate concerns

Visual detail must not automatically become expensive or fragile collision geometry. Define intentional collision hulls, walkable surfaces, support behavior, interaction volumes and navigation obstacles. Document the relationship between each physical representation and its logical object.

### 2.4 Construction must own registration and cleanup

A construction pipeline should create an object and register its identity, transforms, parentage, physical geometry, walkable surfaces, geographic metadata and interactions as one controlled operation. Partial construction must not leave orphaned registry entries, colliders or scene objects. Removal/rebuild must clean up all related registrations.

### 2.5 Deterministic, inspectable content

Procedural content must be reproducible from explicit inputs and seeds. A generated district or building should be explainable: which template, rules, constraints, seed and placement inputs produced it?

## 3. Verified starting points and items still requiring audit

This section is a planning baseline, not a claim that the full 19,079-line source has been audited line by line.

### 3.1 Existing foundations identified in v0.6.177

The current source contains:
- a One World facade and physical-body registration path;
- shared physical movement/collision services, including oriented-box collision, spatial hashing, swept movement and support/walkable-surface concepts;
- modular model registry/loading and socket/attachment APIs;
- Haven/Luna body frames, geographic coordinates, terrain sampling and planet-relative movement;
- route planning and waypoint concepts;
- railway, station, bridge, vessel-passage and vehicle systems;
- a SpaceTool inspection/evidence surface and guided camera capture functionality.

Useful source starting points:
- [One World facade](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L1702-L1755)
- [Physical collision/movement services](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L3979-L4111)
- [Modular model interfaces](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L3147-L3153)
- [Modular model implementation](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L6603-L6855)
- [Haven geographic and terrain definitions](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L919-L1085)

### 3.2 Geographic region grid

The source defines a primary geographic region grid of 30 degrees latitude by 30 degrees longitude: six latitude bands by twelve longitude bands, or 72 regions. Region IDs follow a form such as `haven-lat02-lon07`.

This is a regional indexing system, **not** a building/construction grid. Smaller analytical grids also appear in terrain/hydrology work; their purpose and boundaries must be documented separately.

Reference: [Primary terrain region grid](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L7984-L7993)

### 3.3 Important unresolved questions

The audit must establish, with source and runtime evidence:
- whether every physical object is registered consistently in One World;
- whether entity identity, render hierarchy, collider hierarchy and parent transforms remain synchronized;
- which construction paths are complete, partial, disabled or legacy;
- exact collision/support behavior on curved terrain and moving platforms;
- coordinate frame conventions and altitude semantics at all boundaries;
- whether route planning can be executed by the player controller, rather than merely planned or displayed;
- how camera navigation differs from player/avatar movement;
- which live entities are duplicate, orphaned, overlapping or misclassified;
- whether the existing modular model APIs can support a proper building/district construction pipeline without destabilizing existing systems;
- what test/acceptance coverage exists for each subsystem.

Do not infer player teleportation or autonomous on-foot navigation from camera navigation, waypoint storage or route planning APIs.

## 4. Target world-content architecture

The intended architecture separates authored content, construction, runtime simulation and inspection.

### 4.1 Content definition layers

1. **World/body definition** — body identity, radius/shape, gravity model, rotation, atmosphere and global environmental parameters.
2. **Region definition** — geographic bounds, terrain/environmental profile, resources and regional identity.
3. **District definition** — district boundary, land-use/zoning rules, access hierarchy, parcels, public spaces and infrastructure connections.
4. **Parcel/site definition** — placement envelope, terrain fit, setbacks, orientation constraints, utility/access connection points.
5. **Building definition** — structural system, floors, rooms, envelope, openings, roof, interior fit-out, utilities and interactions.
6. **Infrastructure definition** — roads, paths, rails, stations, bridges, terminals, utilities and public-realm assets.
7. **Instance/runtime identity** — stable ID, transforms, parentage, One World registration, physical state and lifecycle.

Definitions should be data-driven wherever practical. Constructors should consume definitions rather than embed every location's design as a unique procedural code block.

### 4.2 Building composition

A reusable building system should be capable of representing:
- terrain interface and foundations;
- structural frame and load-bearing elements;
- floors, stairs, ramps and circulation;
- walls, partitions, doors and windows;
- roofs and exterior envelope;
- rooms and interior zones;
- furniture, equipment and visual dressing;
- lighting and environmental systems;
- utility/service connections;
- collision, support and walkable surfaces;
- entrances, access rules and interaction points;
- logical inspection and stable feature identity.

Not every building needs every subsystem. The schema should make optionality explicit rather than silently omitting important behavior.

### 4.3 District and town planning

Town design must be planned as a connected layout, not as isolated building placement. The plan should account for:
- terrain, slope, drainage and hazards;
- primary/secondary/local circulation;
- pedestrian access and vehicle/rail interfaces;
- station catchments and passenger/freight movement;
- public spaces, landmarks and sightlines;
- service coverage and utility corridors;
- building use, scale, density, setbacks and adjacency;
- future expansion and procedural variation.

The railway, spaceport, settlement and public realm must be spatially coordinated. A bounding-box overlap is a warning for investigation, not proof of a mesh-level collision; all reported conflicts must be checked with appropriate geometry and runtime evidence.

## 5. Haven spatial reference system and Surveyor

A reliable spatial reference is a prerequisite for collaborative design and repeatable QA. The user, ChatGPT and Grok must be able to refer to the same physical feature and inspect it in the live world.

### 5.1 Coordinate vocabulary

The Surveyor should expose, with explicit units and frame labels:
- body name/ID;
- latitude, longitude and altitude;
- geographic region ID;
- body-local coordinates;
- world-space XYZ in metres;
- local tangent East/North/Up (ENU) coordinates for site-scale measurements;
- orientation/heading;
- selected feature ID and display name;
- district, parcel and parent relationships.

Never display an unlabeled XYZ triplet. Every coordinate must identify its frame, units and reference body.

The local ENU frame is for site-scale measurement and construction. It must be derived from the planetary frame and documented for its origin and orientation; it must not be confused with global world axes.

### 5.2 Grid modes

- **Regional grid:** existing 30° geographic region identity.
- **Local metric grid:** configurable site/district grid aligned to local north/east.
- **Fine survey:** precise point, edge, height, orientation and clearance measurements.
- **Construction mode:** parcel footprints, placement envelopes, setbacks, access clearances and utility corridors.

### 5.3 Surveyor interaction

The proposed Haven Surveyor combines a HUD and an in-world selection/measurement tool. Core capabilities:
- raycast scene geometry and resolve a hit mesh to its logical root entity;
- show stable ID, feature type and parent hierarchy;
- report position, orientation, dimensions/bounds and coordinate frames;
- report collider, walkable/support and One World registration state;
- distinguish visual geometry from collision geometry;
- measure point-to-point distance, dimensions, slope and clearance;
- save a named landmark/waypoint;
- attach notes and issue flags;
- capture screenshot plus structured JSON evidence;
- export a reproducible survey record for GitHub.

Coordinate entry should initially support lookup, camera inspection and safe route planning. Player movement to a destination is a separate feature requiring a verified controller/route-execution design. Teleportation, if ever added for developer use, must be explicit, permission-gated and separate from ordinary navigation.

### 5.4 Stable identifiers

Use immutable IDs that do not depend on display names or mutable coordinates. Suggested namespaces (final schema to be settled during audit):
- `haven-district-####`
- `haven-building-####`
- `haven-road-####`
- `haven-rail-####`
- `haven-station-####`
- `haven-bridge-####`
- `haven-landmark-####`

A display name can change without changing the ID. Relocation should update spatial metadata and history, not silently reassign identity.

## 6. Complete physical redesign scope

The audit and redesign inventory must cover all physical locations and infrastructure, not only the central settlement.

Initial inventory to verify and expand:
- central Haven settlement and every individual building;
- town districts, streets, alleys, pedestrian paths and public spaces;
- railway corridors, stations, platforms, bridges, ramps and service areas;
- Haven spaceport and its land/air/space interfaces;
- ranch and agricultural/cultivation facilities;
- saloon and other hospitality/commerce venues;
- observatory and scientific/remote facilities;
- Quai de Haven and L'Astrolabe;
- orbital stations, docking facilities and transfer spaces;
- Solar Commons and its walkable/interior environment;
- Luna landing area and associated facilities;
- terrain perimeter, natural landmarks and transitions between built and natural areas.

This is a starting checklist, not a complete verified inventory. The source and live scene must determine the final register. Each place receives a disposition: retain as-is, retain mechanics but rebuild visuals, relocate, redesign, replace, or retire.

## 7. Audit-first execution plan

No broad physical redesign code changes should begin until the source audit identifies the existing contracts and dependencies.

### Phase 0 — Baseline and evidence control

- Pin the audit to v0.6.177 and record the exact blob/commit identity.
- Confirm current `main` head and repository layout.
- Inventory source files, documentation, tests, workflows and prior audit reports.
- Preserve existing releases and historical evidence.
- Record any live-world inventory with timestamp/session context; reconcile differing counts rather than treating snapshots as identical.

**Exit:** reproducible baseline and source/evidence index.

### Phase 1 — Full source and test audit

Review the entire source in bounded, line-numbered sections and trace cross-section dependencies. At minimum:
1. runtime foundation and service initialization;
2. One World identity, transforms and registry lifecycle;
3. physics, collision, support and gravity;
4. modular model registry, loading and attachments;
5. planetary frames, terrain and geography;
6. Haven settlement and all location constructors;
7. player/avatar controllers, input and movement;
8. navigation, waypoints and route execution;
9. railway, stations, bridges, vessels and spaceport;
10. Luna, orbital facilities and other world locations;
11. public APIs, agent interfaces, SpaceTool and lifecycle cleanup;
12. automated tests, acceptance checks and CI workflows.

For every subsystem record: source ranges, public/private APIs, ownership, dependencies, state/lifecycle, known invariants, tests, observed defects, confidence and redesign implications.

**Exit:** a source-backed audit with no subsystem falsely marked complete merely because its declarations were found.

### Phase 2 — Live spatial survey and inventory

- Enumerate live entities by logical type and registration state.
- Resolve meshes/colliders to logical roots where possible.
- Capture coordinates, bounds, dimensions, overlaps and parentage.
- Inspect all named places from multiple viewpoints.
- Mark observations as verified, inferred or unresolved.
- Reconcile live inventory counts with source constructors and registration paths.

**Exit:** machine-readable spatial inventory and human-readable findings, with screenshot evidence.

### Phase 3 — Spatial reference and Surveyor specification

- Finalize coordinate frames, units, IDs and region-boundary semantics.
- Specify ENU derivation and grid behavior on a curved body.
- Define selection/raycast-to-logical-entity resolution.
- Define survey JSON schema, screenshot association and evidence archive.
- Specify route preview separately from actual player route execution.

**Exit:** approved spatial schema and Surveyor implementation specification.

### Phase 4 — World and construction architecture

- Define content schemas for region, district, parcel, building and infrastructure.
- Define atomic registration/cleanup contracts with One World and physics.
- Define modular architectural components and building assembly rules.
- Define terrain placement, access, utility and collision validation.
- Define deterministic seeds and reproducible generation.

**Exit:** architecture specification and testable contracts before implementation.

### Phase 5 — Whole-Haven master layout and design language

- Establish a coherent planetary/settlement design language.
- Design district structure and land-use plan.
- Coordinate rail, spaceport, roads, public spaces and terrain.
- Establish architectural families, scale, materials, construction logic and signage.
- Define representative building typologies and interior standards.
- Produce a full location register and redesign disposition.

**Exit:** coordinated master layout and visual/functional design package.

### Phase 6 — Prototype and staged implementation

Prototype one representative vertical slice (one site, one building, its access, interior, physical registration, inspection and acceptance tests). Validate the pipeline before migrating the rest of Haven.

Then implement in dependency order: spatial identity and registration contracts, construction framework, district/infrastructure layout, building families, interiors/interactions, and final visual detailing.

**Exit:** each implemented slice passes its physical, spatial, navigation, lifecycle and visual acceptance checks.

### Phase 7 — Acceptance and release

- Validate registration and cleanup.
- Validate collision, support, access, routeability and interaction.
- Validate geographic/world/local coordinate consistency.
- Validate deterministic regeneration.
- Capture standardized guided viewpoints and survey records.
- Run automated tests and live acceptance checks.
- Archive evidence and audit reports without overwriting historical artifacts.

**Exit:** release candidate supported by reproducible tests and reviewed visual evidence.

## 8. Acceptance criteria

A physical feature is not complete merely because it renders.

### Identity and integration
- Stable logical ID exists and survives reload/rebuild.
- Parent/child and location relationships are correct.
- Render object, logical entity and physical representation resolve consistently.
- One World registration is present exactly as intended.
- Teardown removes all related objects and registrations.

### Physical behavior
- Collision blocks where intended and permits movement where intended.
- Walkable surfaces provide stable support.
- Stairs/ramps/doors and transitions are traversable.
- Terrain contact and planetary orientation are correct.
- Moving supports and moving infrastructure behave correctly where applicable.

### Spatial correctness
- Geographic and local/world coordinates agree within defined tolerances.
- Units and coordinate frames are explicit.
- Bounds and measurements are repeatable.
- No unexplained infrastructure/building conflicts remain.
- Survey selection resolves to the correct logical object.

### Gameplay and usability
- Entrances, paths and destinations are discoverable.
- Intended interactions are reachable and proximity-validated.
- Player navigation is distinguished from camera inspection.
- A location can be inspected and referenced by stable ID and coordinates.

### Visual coherence
- Architecture belongs to the same design language.
- Building scale, materials, lighting and signage are coherent.
- Districts and infrastructure form a legible connected place.
- Visual evidence includes useful overview, approach, ground-level and interior views where relevant.

## 9. Collaborative review: ChatGPT, Grok and user

### ChatGPT
- Lead source audit and architecture/specification synthesis.
- Maintain the distinction between verified code behavior and proposed design.
- Produce implementation plans, acceptance tests and review checklists.
- Avoid changing the runtime before contracts and design decisions are clear.

### Grok
- Conduct an independent live-scene visual/spatial survey using its available browser session.
- Inspect locations and objects using the published runtime APIs where possible.
- Capture viewpoints, positions, dimensions, bounds and object identities.
- Propose independent architectural, district, railway and spaceport redesigns.
- Review the proposed architecture and identify missing constraints.
- Report tool limitations and distinguish camera movement from player/avatar control.

Grok's current reported browser capability is a higher-level page interaction interface, not assumed raw Playwright/CDP. Its reported session has supported page JavaScript, runtime inspection, camera navigation and screenshots, but has not established player-avatar movement, shared multiplayer synchronization or arbitrary local file writes. These capabilities must be rechecked rather than assumed.

### User
- Set creative direction and approve major layout/design decisions.
- Inspect the live world using stable IDs and survey coordinates.
- Review visual alternatives and gameplay feel.
- Decide which legacy places/mechanics should be retained or retired.

### Shared collaboration contract
All observations and proposals should identify:
- baseline version and session;
- stable entity/feature ID, if available;
- body, region and coordinate frame;
- screenshot/evidence reference;
- observed fact versus interpretation;
- proposed change and reason;
- expected gameplay/physics implications.

## 10. Required deliverables

The work is expected to produce these separate, version-controlled Markdown artifacts:

1. `docs/audits/KEPLER_REACH_FULL_CODE_AUDIT_v0.6.177.md` — line/range-based audit, APIs, dependencies, defects, tests and confidence.
2. `docs/HAVEN_SPATIAL_REFERENCE_SYSTEM.md` — coordinate frames, region IDs, ENU, units and stable feature identity.
3. `docs/HAVEN_SURVEYOR_SPECIFICATION.md` — HUD/tool behavior, selection, measurement, export and evidence schema.
4. `docs/PHYSICAL_ENVIRONMENT_ARCHITECTURE.md` — content definitions, construction pipeline and One World/physics contracts.
5. `docs/HAVEN_PHYSICAL_ENVIRONMENT_REDESIGN_MASTERPLAN.md` — this coordinating plan.
6. `docs/GROK_INDEPENDENT_DESIGN_REVIEW.md` — independent survey/design handoff brief, with the review itself pending.
7. `docs/HAVEN_PHYSICAL_LOCATION_INVENTORY.md` — initial source-backed inventory of surface, maritime, orbital, railway and Luna locations.
8. `docs/PHYSICAL_ENVIRONMENT_ARCHITECTURE.md` — target construction/identity/physics architecture.
9. Machine-readable spatial inventory and survey/evidence schemas, with paths chosen after checking existing repository conventions.

These documents are living specifications. Update them with dated findings and preserve prior evidence. Do not fabricate audit completion, test results, live measurements or visual approvals.

## 12. Current audit progress (2026-12-11)

The following planning artifacts now exist on `main`:
- [Full code audit v0.6.177](audits/KEPLER_REACH_FULL_CODE_AUDIT_v0.6.177.md) — IN PROGRESS; selected source ranges and call paths reviewed, not a complete line-by-line audit yet.
- [Haven spatial reference system](HAVEN_SPATIAL_REFERENCE_SYSTEM.md) — draft v0.1.
- [Haven Surveyor specification](HAVEN_SURVEYOR_SPECIFICATION.md) — draft v0.1.
- [Haven physical location inventory](HAVEN_PHYSICAL_LOCATION_INVENTORY.md) — initial source inventory; live survey and some remote locations remain outstanding.
- [Physical environment architecture](PHYSICAL_ENVIRONMENT_ARCHITECTURE.md) — draft v0.1 target construction and registration architecture.
- [Grok independent design review](GROK_INDEPENDENT_DESIGN_REVIEW.md) — handoff brief ready; independent review pending.

The audit currently records 69 provisional findings. Confirmed audit topics include One World identity and parent relationships, AABB-based collision proxies, actor support sampling's dependence on the active player body, the public `luna` body ID versus internal `moon` region prefix, dateline/polar region-edge cases, terrain/render support mismatch, incomplete building/site physical registration, station/spacecraft collision omissions, route centreline versus actor-volume clearance, railway launch handoff wiring, maritime swept-hull limitations, orbital-frame parenting/time-authority issues, and async runtime teardown risks.

The latest documentation commit in this audit sequence triggered static CI run [48947772419](https://github.com/komfypools/KPR_Frontier/actions/runs/48947772419): 152 Node tests passed, 0 failed. This is automated test evidence only; it does not establish live movement, collision or visual acceptance.

No v0.6.177 game JavaScript was modified during this planning/audit work.

## 11. Immediate next actions

1. Verify the current `main` head and confirm v0.6.177 remains the selected audit baseline.
2. Inventory repository docs, tests, workflows and existing physical/spatial audit reports.
3. Continue the full source audit in line-numbered sections, beginning with runtime initialization, One World and physical registration.
4. Build a source-backed list of every location constructor and every physical registration path.
5. In parallel, prepare a Grok survey brief that asks for independent live-world inspection without granting it unverified capabilities.
6. Do not edit the game runtime until the first audit findings and architecture contracts are reviewed.

---

## Appendix A — Working terminology

- **One World:** authoritative runtime identity/transform/spatial model.
- **Logical entity:** stable game-world object identity, independent of render meshes.
- **Physical representation:** collision, support, walkability and other simulation geometry/metadata.
- **Body-local:** coordinates relative to a planetary or celestial body frame.
- **World-space:** coordinates in the engine's world frame.
- **ENU:** local East/North/Up tangent frame used for site-scale surveying.
- **Region:** large geographic identity cell; not a construction parcel.
- **Survey record:** structured, reproducible observation tied to a baseline, entity ID and evidence capture.
- **Camera navigation:** movement of the view/camera; not player/avatar movement.

## Appendix B — Baseline caution

The existence of an API, class, registry or constructor does not prove that every live object uses it correctly. Source declarations, call sites, runtime registrations, lifecycle cleanup, tests and live behavior must be traced separately. All audit conclusions should state which of those evidence layers support them.
