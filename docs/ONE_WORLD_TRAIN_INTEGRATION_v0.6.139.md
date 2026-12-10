# KEPLER REACH v0.6.139 — One World integration report

**Baseline:** `KEPLER-REACH_v0.6.138.js`  
**Candidate:** `KEPLER-REACH_v0.6.139.js`  
**Branch:** `feature/one-world-train-integration`  
**Scope:** train/rolling-stock integration and Haven frontier station-building integration with the existing One World authorities.

## Implementation summary

This release extends the existing One World stack. It does not create a parallel world registry, collision engine, support registry, vehicle identity system, or action system.

### Train / rolling stock

- Publishes the consist root, locomotive, tender, passenger cars, freight car, launch car and security car through `VehicleLifecycleService` and the existing `PhysicalBodyRegistryService`.
- Retains the stable One World IDs and adds a consist-level `haven-long-haul` vehicle identity.
- Adds solid collision roles to passenger-car chassis, side-wall sections, windows, benches and roofs. The carriage side walls now contain real doorway gaps.
- Registers passenger-car interior floors and roofs through the existing walkable-support service.
- Adds a three-probe (front, centre, rear) swept collision preflight per rolling-stock car using `PhysicalActorMovementService.resolveStep`. If a registered solid obstructs the next route segment, route advancement is held rather than advancing the consist through it.
- Adds doorway-gated boarding, a bounded carriage interior walking frame, moving-support carry, roof/interior switching, safe disembark gating (train must be stopped), passenger capacity and occupant publication.
- Publishes aggregate train occupancy and per-car occupancy through One World entity state.
- Adds a bounded throttle command lease accepting the established `human`, `npc`, `script`, and `llm-agent` controller identities. Human control can take over an active non-human lease.
- Exposes the train through `VehicleCapabilityService` / `VehicleInteractionService`, the ActionService, human contextual controls, the agent vehicle-interaction surface, and `KeplerReach.frontier.train`.

### Station buildings

- Reworks the 24 generated station buildings into explicit wall runs with a front doorway rather than a single solid box.
- Registers each station building as a One World `structure` and physical body.
- Marks wall and door-frame pieces as solid colliders, while keeping floor and roof meshes as support surfaces rather than treating the floor as a solid obstacle.
- Registers building floors and roofs with the existing walkable-support system.
- Adds doorway-range-gated entry, exit, and roof/interior transitions through the shared action API.
- Adds human interaction controls and public `KeplerReach.frontier.buildings` methods.
- Ensures disposal removes physical-body records, world records, action registrations and player moving-support references.

## Architecture decisions

1. **One World remains the identity authority.** The train and station structures are entities in the existing registry.
2. **PhysicalBodyRegistryService remains the physical-body ledger.** Vehicles and station buildings publish into it.
3. **The existing collision resolver remains authoritative.** Train movement is preflighted through the same movement resolver used by actors and other vehicles.
4. **Support surfaces remain explicit.** A floor, deck or roof is walkable because it is registered as support, not merely because it is rendered.
5. **VehicleInteractionService and ActionService remain the interaction/control entry points.** The train does not invent a second agent command API.
6. **Moving carriage attachment uses the existing captured support-frame transform delta.** The player is not parented into a second physics world.
7. **Lifecycle is symmetrical.** Train and station physical-body records are removed together with their One World entities.

## Verification report

### Source checks

- V8 compilation/parsing with `new Function(source)`: **PASS**.
- 20 targeted source-structure assertions: **PASS**.
- Candidate size: **1,112,699 JavaScript characters**, 16,998 lines.
- Git blob: `cc131c475b53b854a116f6d7cb226f871320b607`.
- SHA-256 (UTF-8 source): `4425e2d0d5c98b28b0e981312d2d0606a49d8ea9620aeaf139798048f3bd80c6`.

The 20 assertions check release version, vehicle identity, physical-body registration, three-point collision preflight, shared resolver use, carriage door openings, door-gated boarding, interior and roof supports, moving-support carry, occupancy/control publication, shared vehicle discovery, station building registration, building physical-body/collider/support roles, building actions, human controls, agent actions, lifecycle cleanup, and the combined acceptance-check API.

### Not yet verified

- `trainAcceptanceCheck()` and `frontierAcceptanceCheck()` are implemented but were **not run inside a live game session**.
- No live browser/WebGL collision-contact test was performed.
- No CyTube-hosted runtime test was performed.
- No measured frame-time or collision-query performance profile was captured.
- The three-probe hull preflight is conservative but is not a full train rigid-body / coupler / derailment simulation.

## Remaining work — deliberately not claimed as complete

### Railway and maritime bridges
- Ocean route-height profiling and elevated railway bridge spans are not yet implemented.
- Bascule and drawbridge state machines, ship-clearance validation, train/bridge interlocks, and boat passage are not yet implemented.
- There is no operational railway signal, switch/turnout or block-occupancy system.

### General building and NPC traversal
- This building pass applies to the 24 generated Haven station buildings. Other procedural structures still need a systematic audit and consistent authoring.
- Doorway entry/exit and roof/interior switching are currently interaction-mediated transitions into the appropriate local frame. They are not yet continuous physical door traversal with animated door leaves, stairs or ladders.
- Train passenger NPCs are attached to their carriage and represented in occupancy. This does not mean every NPC in the game now uses collision-resolved locomotion.
- General NPC pathfinding through doors, interiors, roofs, stations and moving vehicles remains a separate integration milestone.

### Train operation
- The train remains constrained to its equatorial route. The throttle lease can stop/start the route, but this is not full locomotive steering or a driver-seat control simulation.
- Automatic station stopping, dispatch, signals, bridge interlocks and coupling dynamics remain future work.

## Acceptance boundary

This candidate is a meaningful first integration slice, not the completion of the entire previously requested physical-world roadmap. The next bounded milestone should be ocean bridge route profiling and bridge mechanics, followed by generalized NPC movement and traversal coverage. Browser/WebGL runtime acceptance is required before calling any of these behaviors production-verified.
