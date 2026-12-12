# Grok Independent Haven Survey and Physical Redesign Brief

**Project:** KEPLER REACH / Haven Equatorial Frontier  
**Repository:** `komfypools/KPR_Frontier`  
**Branch:** `main`  
**Baseline:** `v-0-6-XXX/KEPLER-REACH_v0.6.177.js`  
**Status:** READY TO HAND OFF — independent live survey/design review not yet completed  
**Intended reviewer:** Grok with the authorized live CyTube browser session  
**Related:** [Masterplan](HAVEN_PHYSICAL_ENVIRONMENT_REDESIGN_MASTERPLAN.md), [Full audit](audits/KEPLER_REACH_FULL_CODE_AUDIT_v0.6.177.md), [Location inventory](HAVEN_PHYSICAL_LOCATION_INVENTORY.md), [Spatial reference](HAVEN_SPATIAL_REFERENCE_SYSTEM.md), [Surveyor specification](HAVEN_SURVEYOR_SPECIFICATION.md), [Physical architecture](PHYSICAL_ENVIRONMENT_ARCHITECTURE.md)

---

## 1. Assignment

Conduct an independent live-world survey and propose a complete physical redesign of Haven. Do not merely review ChatGPT's proposals or patch existing structures. Develop your own architectural and spatial concept, then compare it with the source-backed constraints and explain where you agree or disagree.

The target is a coherent, physically navigable world:
- towns and districts;
- every building and interior;
- streets, public spaces and landmarks;
- railway, stations, bridges and transport corridors;
- landing site, spaceport and maritime facilities;
- ranches, saloons, observatory and remote facilities;
- orbital station, Solar Commons and Luna interfaces.

The existing physical structures are legacy content. You may recommend replacing, relocating or retiring them. Preserve useful gameplay systems and the One World runtime architecture unless the code evidence justifies a change.

Haven should become a reference template for generating other coherent planets, settlements and buildings from reproducible rules.

## 2. Live session and tool constraints

Previously reported session: `https://cytu.be/r/Kepler-Frontier`, runtime 0.6.177, guest entry with authorized script permission.

Previously reported browser capability:
- higher-level browser-tab interaction, not assumed raw Playwright/CDP;
- page JavaScript execution and access to `window.KeplerReach`;
- live entity inspection, camera pose inspection and camera navigation;
- screenshots returned as tool images;
- JSON export in memory.

Previously reported limitations:
- do not assume player/avatar movement is available;
- do not assume shared multiplayer world synchronization;
- do not assume arbitrary local file writes or browser download success;
- a prior session reported WebGL2 SwiftShader software rendering, so that session is not valid evidence of hardware-GPU performance; re-check the current renderer and reserve performance benchmarking for a verified hardware-GPU browser/device;
- camera navigation is not player movement;
- do not change room settings, game code, world content or user account settings.

Re-check capabilities in the current session before using them. If a method is unavailable or its descriptor differs, report that rather than improvising unsupported calls. Poll camera navigation state if a navigation promise remains pending. Verify easing values using the live method descriptor before automating a capture campaign.

**This assignment is read-only.** Do not mutate world objects, player position, room settings, persistent game state or GitHub files. The user/maintainer will decide what to implement.

### 2.1 Existing guided viewpoints and rejected captures

The repository has a v2 guided-viewpoint plan with six coverage concepts:
- `orbital-overview`;
- `haven-approach`;
- `central-settlement`;
- `railway-corridor`;
- `spaceport-interface`;
- `terrain-perimeter`.

Earlier captures were structurally valid but visually rejected. They are not an accepted visual baseline. Do not blindly reuse old camera poses or declare the six captures visually complete. Use the six concepts as minimum coverage categories, choose fresh evidence-backed poses from the current scene, and add viewpoints for landing site, polar facilities, maritime dock, Last Stop, Solar Commons and Luna where needed. Record the pose and framing evidence for every new capture.

## 3. Required first step: establish baseline and capabilities

Record:
- runtime release/version;
- browser/session URL and session identifier if exposed;
- current capability descriptor;
- camera navigation API descriptor;
- whether screenshot capture works;
- whether structured entity/spatial inspection works;
- whether exports can actually be saved or only returned in memory;
- any differences from the previously reported capability set.

Do not expose private tokens, cookies, credentials or unrelated browser data.

## 4. Live spatial survey

Inspect the complete playable world using the runtime's published read-only APIs. Begin with overview and inventory, then inspect every location at useful camera distances.

### 4.1 Required location coverage

1. Central star, Haven orbital frame, Luna orbit, Last Stop orbit, Solar Commons orbit and asteroid belt.
2. Haven planetary overview and terrain perimeter.
3. Distant surface settlements and major clusters.
4. Central Haven settlement, including every named building and public-space feature.
5. Landing site and terminal.
6. North-pole observatory.
7. South-pole facility (resolve the Lemmy's Ranch / Last Chance Saloon naming conflict).
8. Railway route, all twelve stations, platform/depot areas, bridges and train consist.
9. L'Astrolabe offshore spaceport.
10. Quai de Haven / mainland shipping dock.
11. Passenger launch and personal watercraft.
12. The Last Stop orbital station, diner, parking apron and dock scene.
13. Solar Commons station and biosphere.
14. Luna, landing beacon, rover and mine-field area.
15. Any additional named remote facility or landmark found in source/runtime.

If an item is absent from the live inventory, state that explicitly and include the inspection coverage that supports the absence claim.

### 4.2 For each location capture

- stable One World entity ID, if available;
- object name, kind, tags and parent ID;
- body and region ID;
- latitude, longitude and altitude where available;
- body-local XYZ and world XYZ, with units and frame labels;
- camera pose and view direction;
- world AABB and dimensions;
- collision and walkable/support flags;
- relevant child entities and logical root resolution;
- obvious visual gaps, overlaps, blocked access or disconnected paths;
- screenshots: overview, approach, ground-level and interior/service view where relevant;
- confidence: source verified, live observed, inferred or unresolved.

Do not invent stable IDs from mesh UUIDs or display names. Mark unresolved objects as unresolved.

### 4.3 Coordinate caution

The current source uses a 30° × 30° geographic region grid (72 regions), not a construction grid. Site-scale coordinates need a local metric East/North/Up frame. Until the canonical `luna`/`moon` alias mismatch is fixed, record the raw runtime body ID and the proposed canonical public body ID separately.

Never provide an unlabeled XYZ triplet. State metres and the coordinate frame.

## 5. Independent design proposal

Produce an independent design concept before reading or adopting any detailed ChatGPT layout proposal. The code audit is available as technical evidence, but do not treat it as a design constraint.

### 5.1 Planetary and regional concept

Propose:
- how the 72 geographic regions relate to climate, ecology, resources and settlement;
- where major settlements and remote facilities should be located;
- how Haven's terrain and coastlines shape human/alien settlement;
- how the built environment transitions into natural landscapes;
- what should remain wild, protected or undeveloped.

### 5.2 Town and district masterplan

Design the central Haven settlement as one connected town:
- district boundaries and roles;
- town centre and public spaces;
- pedestrian/vehicle hierarchy;
- main street, side streets, promenades and crossings;
- residential, commercial, civic, entertainment and industrial/service areas;
- building scale, parcel/frontage rules and density;
- sightlines, landmarks, lighting and signage;
- freight, emergency and maintenance access;
- relationship to rail, landing site, port and surrounding terrain.

Explain why each major district is placed where it is.

### 5.3 Building families

Propose a consistent architectural language and a reusable kit:
- foundations and terrain interface;
- structural frame;
- floors and circulation;
- walls, doors and windows;
- roofs and exterior envelope;
- interior/room system;
- utilities and services;
- collision and walkability;
- interactive/service anchors.

Provide typologies for at least:
- general shop;
- armory/repair or specialist service;
- dance/entertainment venue;
- saloon/ranch;
- observatory/research station;
- railway depot and specialist station building;
- landing/spaceport terminal;
- dock/warehouse;
- orbital diner/service facility.

### 5.4 Transportation and orbital interface

Redesign the railway, stations, bridges, train, landing site, L'Astrolabe, Quai de Haven and Last Stop as one connected transport system. Address:
- right-of-way and station parcels;
- rail/platform clearances;
- pedestrian access and safe crossings;
- freight loading and transfer;
- maritime navigation channel and bridge clearances;
- launch/landing areas and vehicle circulation;
- orbital dock/parking and pedestrian connections;
- how a player physically boards, exits and traverses vehicles and facilities.

Do not assume that a route is traversable merely because the centreline route planner returns `CLEAR`.

### 5.5 Other worlds

Review Luna's role and propose a coherent landing/rover/mine-field arrangement. State what parts of Haven's construction model should be generic and what should be body-specific.

## 6. Engineering constraints from source audit

Treat these as issues to account for, not as design instructions that cannot be challenged:

- One World should remain the authoritative runtime registry.
- Some legacy locations lack logical root IDs and explicit parentage.
- `krSolidRoot` promotes all descendant meshes to solid colliders; this is too coarse for modern buildings.
- Collision uses local AABB proxies, not triangle-accurate mesh collision.
- Shared actor support sampling is coupled to the active player's surface body; actor/body context needs correction before robust multi-body actors.
- The 30° region grid is not a construction grid.
- Luna's public body ID is `luna` while internal region IDs use the `moon` prefix; dateline and polar region calculations also need deterministic seam conventions.
- Route planning checks sampled terrain and collider centreline rays, not full actor-volume clearance.
- Agent movement commands already connect to the player movement controller, but route following is not yet implemented.
- Railway station buildings lack separate logical IDs and explicit solid collision roles.
- The launch-carried spacecraft exists, but the Frontier initializer does not supply the flight handoff callback.
- Vessel passage has bridge state/interlock logic but no swept hull trajectory validation.
- Existing railway/maritime acceptance helpers do not prove actual player traversal or vessel obstacle contact.
- Runtime initialization and service teardown have open lifecycle risks.
- The static Node suite passed 152/152 at the audit commit, but does not prove live gameplay.

Read the current audit before finalizing technical recommendations; the list may have been updated.

## 7. Required deliverables

Return a structured independent review:

1. **Capability report** — current live session methods and limitations.
2. **Spatial inventory** — JSON or structured table of every inspected location/entity with IDs, coordinates, bounds, physical state and confidence.
3. **Visual survey** — screenshot set with camera poses and concise captions.
4. **Location findings** — missing buildings, visual/physical gaps, access failures, overlaps and uncertain observations.
5. **Independent masterplan** — district layout, transport corridors, major landmarks and site placement.
6. **Architectural kit proposal** — building families, module vocabulary, interiors and material language.
7. **Transportation/spaceport redesign** — rail, station, bridge, port and orbital interface plan.
8. **One World integration review** — identity, parentage, collision, support, lifecycle and navigation implications.
9. **Implementation sequence** — dependency order, vertical slice and acceptance tests.
10. **Disagreements / risks** — where your recommendations differ from the current audit or ChatGPT's proposals, and why.

Each recommendation must include:
- location or feature ID;
- coordinate or evidence reference;
- current observed condition;
- proposed change;
- expected gameplay/physics impact;
- priority;
- confidence and assumptions.

If you cannot write files, return the full content in the conversation. Do not claim that an export or upload succeeded unless the tool reports success.

## 8. Review questions

Answer these explicitly:
1. Which current structures should be retained for gameplay mechanics but rebuilt visually?
2. Which locations should be relocated or retired?
3. What should the central Haven town look like and how should it be organized?
4. How should the railway and spaceport relate to the town?
5. What architectural modules should be shared across all buildings?
6. What needs to be procedural, and what should be authored landmarks?
7. What physical/One World contracts must exist before the first building is rebuilt?
8. What live tests would convince you that a building is truly playable?
9. What did you find that the source audit or ChatGPT's initial design missed?

## 9. Reporting discipline

- Distinguish direct live observation from source-derived inference.
- Record exact runtime version and session.
- Do not report estimated dimensions as measured dimensions.
- Do not describe camera movement as player navigation.
- Do not infer multiplayer synchronization from a single browser session.
- Do not mark a location “fully surveyed” if relevant scene objects or views were unavailable.
- Preserve all screenshots and raw survey output; do not overwrite prior evidence.
- Be candid about tool limits and failed inspection attempts.

The goal is an independent, evidence-backed design review—not agreement for its own sake.
