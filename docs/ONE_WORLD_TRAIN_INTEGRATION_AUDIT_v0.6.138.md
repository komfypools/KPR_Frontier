# KEPLER REACH — One World and Train Integration Audit

**Baseline:** `KEPLER-REACH_v0.6.138.js`  
**Repository:** `komfypools/KPR_Frontier`  
**Audited source blob:** `ad50ef2627598957098b2e492a8d6e93feffe410`  
**Audit mode:** source-level architecture and integration review. No browser/WebGL or live CyTube execution is claimed by this document.

## Executive finding

KEPLER REACH already contains a substantial One World foundation. It is not merely an entity list: it combines stable identity, shared entity state, spatial discovery, physical interaction discovery, a physical-body ledger, collision/support adapters, gravity/boundary services, actor movement contracts, character ownership, controller arbitration, pluggable controllables, and a named action registry.

The right engineering strategy is to extend these authorities. Do not introduce a second world registry, second collision engine, second agent-control system, or a train-only movement bypass.

The largest train gap is integration, not world representation. The train, stations, carriages, passenger NPCs, track and platforms already receive One World identities, but the train is still moved by direct transform placement and its rolling stock is not fully published into the shared physical-body/collider/support/occupancy/control systems.

## 1. Existing One World contract

### Identity and state
- `WORLD_SCHEMA_VERSION = "kepler-world/6"`; authoritative records are held in `worldEntities` and keyed by stable ID (lines 354–358).
- `registerWorldEntity` rejects an ID already owned by a different object and prevents one Object3D from silently claiming multiple active IDs (366–411).
- Records include kind, name, representation, owner, persistence, material/physical properties, local position, parent identity, tags, state, metadata, lifecycle and timestamps (381–410).
- `syncWorldEntity` derives world transforms from Object3D or a spatial root/offset (413–434).
- Snapshot/list/query APIs expose stable data rather than returning the mutable registry record (436–489).
- State and transform mutation are explicit APIs (`setWorldEntityState`, `setWorldEntityTransform`); refresh and removal are explicit lifecycle operations (580–668).
- `WorldService` is a frozen façade over these authorities, not a second registry (841–866).

### Discovery
- Spatial queries resolve entity world transforms and filter by kind/tags (463–489).
- Physical interaction discovery classifies nearby solids, supports, terrain, structures, actors, gravity fields and boundaries from the same world registry (491–511).
- Query cost is currently a full scan of the entity Map followed by sorting; it is not backed by the collision spatial hash. This is a performance distinction, not a correctness defect by itself.

### Important limits
- One World identity does not automatically make an object physically solid, walkable, controllable, or interactable. Those are explicit capabilities supplied by additional services/adapters.
- Parent identity is updated when a parent is itself registered. The registry should not be assumed to represent every unregistered render-graph parent.
- The world registry, physical-body Map, solid-collider array/cache, support-surface array, gravity-field Map, spherical-boundary array, character roster/claims, controllable registry and occupancy publication are separate specialized ledgers. This is an intentional layered design today, but cross-ledger lifecycle consistency must be tested.

## 2. Physical world and movement authorities

### Physical-body publication
- `PhysicalBodyRegistryService` owns the physical-body ledger and publishes each body into One World before mutating its own Map (868–892).
- `VehicleWorldIdentityService` adapts vehicles to that physical-body authority and publishes vehicle/actor/controllable tags and state (894–918).
- `VehicleLifecycleService` delegates identity, listing, state and removal to One World (920–943).
- Important integration rule: train locomotive and rolling stock should use these vehicle/physical-body adapters rather than only generic entity registration.

### Collision and support
- Solid collision uses OBB/local-frame collider records, a frame-cached spatial hash, swept movement, overlap recovery and slide/step handling (approximately lines 3120–3555).
- Static and moving colliders share the collision index; moving collider transforms are refreshed before precise testing.
- Collider discovery is driven by `krSolidCollider` and `krSolidRoot`; support discovery is driven by `krWalkableSurface` (3193–3250).
- `registerWalkableSurface` registers a support mesh into the existing support list and publishes/reuses its One World identity (11203–11217).
- `ActorSupportQueryService` samples walkable meshes and terrain, validates slope and rise/drop limits, and returns support identity plus local/world support frames (approximately lines 3560–3710).
- `captureSupportFrame` / `carryActorWithSupport` provide moving-support attachment and transform carry (approximately lines 3451–3508).
- `PhysicalActorMovementService.resolveStep` composes collision, boundaries and optional support into a finite world-space movement contract (3715–3751); `ActorPhysicsService` exposes it to actor consumers (3760–3770).

### Key distinction
A collider being present in One World is not enough. It must also be discoverable by the collision adapter. A walkable floor must be registered as a support. A moving platform must retain a support frame so its passenger is carried. A vehicle must move through a collision-aware movement adapter or explicitly document why it is constrained to a different physical model.

## 3. Human, NPC, script and LLM/agent control

- Character roster/claim bookkeeping is owned by `CharacterOwnershipService` (14093 onward).
- `CharacterWorldPublicationService` publishes the embodied character as a spatial identity in One World with actor/living-actor tags and live spatial root (approximately lines 14150–14190).
- The control layer defines a shared intent vocabulary and mode mapping for walking, jetpack, ship, buggy, boat and jetski (approximately lines 14200–14410).
- Agent intent is sanitized, bounded, and protected by a watchdog TTL; controller activity and human-lock grace are tracked.
- `ControlService` provides the shared intent/ownership façade (14414–14429).
- `ControllableRegistryService` owns pluggable controllable registrations, their active state, input capture, and named action bindings (14431–14525).
- The `ActionService` is a common named-action registry with parameter metadata, availability checks, execution and structured errors (14537–14588).
- The Winged Space Semi demonstrates a more mature vehicle pattern: explicit controller identity, ownership checks, bounded command leases, human priority, NPC waypoint routing, and five-probe movement through `PhysicalActorMovementService` (approximately lines 1246–1660).
- The agent API routes observations and actions through shared services (approximately lines 15340–15402).

### Key distinction
Controller support is not the same as AI autonomy. The current control system can accept and arbitrate intent from human, script, NPC and LLM-agent identities; it does not itself provide semantic perception, planning, network transport, or an LLM brain. Train integration should reuse the same controller vocabulary and action registry without claiming those missing capabilities.

## 4. Existing actor and vehicle movement coverage

| System | Existing path | Audit assessment |
|---|---|---|
| Player on planetary surface | `updateOnFoot` → `resolveCharacterWalkStep` → shared solid/support routines | Shared collision and support authority. |
| Player in station/interior frame | Fixed local walking frame; calls shared solid movement, then applies local bounds/floor | Shared collision for movement, but environment-specific bounds and floor logic remain. |
| Luna Rover | `updateBuggy` → `PhysicalActorMovementService.resolveStep` | Shared collision/boundary movement, followed by radial terrain fitting. |
| Winged Space Semi | `WingedSpaceSemiMovementService.update` → multiple shared resolver probes | Strongest existing vehicle-control example; movement adapter remains vehicle-specific. |
| Passenger launch / jetski | `resolveMaritimeVehicleMovement` uses shared resolver probes | Shared obstacle movement with bespoke shoreline/water constraints. |
| Space RV | `updateFlight` / `resolveShipTerrain` | Explicitly documented in the vehicle integration audit as not using `PhysicalActorMovementService.resolveStep`; remains a separate flight/terrain path. |
| Fauna | Behavior service has a shared movement call in its locomotion path; observation is a separate 4 Hz read-only service | Not proof that every fauna/NPC path is collision-resolved. |
| Train | `placeCar` directly sets each car's position/quaternion from route distance (13517–13528) | Not collision-resolved, not player-drivable, not carried by shared support frames. |
| Train passengers | NPC groups are children of carriages and have fixed local placement; dance animation modifies child pivots | Visually attached to cars, but no general NPC locomotion/collision authority is applied to them. |
| Station NPCs | Registered as NPCs; several are static scene actors | Identity alone does not establish dynamic collision-aware locomotion. |

## 5. Train and railway subsystem audit

### Already present
- `installHavenEquatorialFrontier` receives the existing `WorldService`, scene, planet, terrain profile and walkable-surface registration callback (13000 onward).
- Track, stations, locomotive, tender, passenger cars, freight, launch car, security car and passenger NPCs receive stable One World identities.
- Twelve stations are generated around the equatorial route; station platforms are registered as walkable supports.
- Passenger-car interior floors are registered as walkable supports.
- Train cars are positioned around a fixed equatorial route at a nominal speed of 8.5 world units/second.
- Passenger NPCs are attached to carriage groups; the train's visual animation and state are available through `KeplerReach.frontier.observe()`.
- A spacecraft launch-car callback exists as a handoff boundary.

### Missing or incomplete integration
1. The train's movement is direct route placement, not collision-resolved movement.
2. Train rolling stock is registered as generic One World entities; the full vehicle physical-body/lifecycle adapter is not used for the consist.
3. Carriage hulls, walls, roofs and locomotive body parts are not comprehensively marked for solid collision.
4. Interior floors are walkable, but roof support surfaces are not registered.
5. There is no boarding/disembarking action, train occupancy publication, seat allocation, or passenger ownership contract.
6. There is no moving-support carry for a player walking inside/on top of a moving carriage.
7. Passenger NPCs are visually attached but not represented as a general occupancy/seat ledger or collision-resolved walking actors.
8. There are no train controller leases, human priority rules, or agent command surface analogous to the Winged Space Semi.
9. Railway tracks are visual route geometry; route collision, signals, interlocks and switch/turnout state are not implemented.
10. Stations are One World entities and their platforms are supports, but station building collision/door/roof traversal is not consistently authored.
11. The current Frontier diagnostics correctly disclose that the train is not yet collision-resolved or player-drivable (approximately lines 13559–13575).

## 6. Structures, doors, roofs, bridges and water

- The wider world already uses solid and support tags for some structures, roofs, platforms, docks, towers, and boat decks. Examples include shop and Whizz Dance House roofs, port/dock platforms, and maritime decks.
- Structure collision authoring is inconsistent: some constructors mark individual meshes, others mark a root, and some station/frontier building helper geometry is only visual.
- Existing station-interior walking uses shared solid collision plus local bounds/floor constraints; it is not yet a general building/door traversal framework.
- No dedicated bascule/drawbridge implementation was found in the audited source. No operational ship-clearance/interlock system for the railway was identified.
- Water geography/rendering and maritime vehicles exist, but that does not prove physical water/ship interaction with the railway.

## 7. Lifecycle, diagnostics and performance observations

- The animation loop updates the Frontier train before player movement, then applies agent controls, runs player/vehicle movement and controllables, and renders (13855–13905). This order is useful for moving-support carry, provided the player captures and consumes the train's support transform consistently.
- The collider index is rebuilt lazily per frame on collision query; statistics are collected for broadphase, narrowphase, sweeps and support sampling.
- Frontier `dispose()` removes its registered world entities and render root, but train integration must also remove physical-body records, controllable/action registrations, support references, and occupancy state to avoid stale ledgers.
- Existing acceptance tests cover shared actor movement, support, moving support, planetary orientation, vehicle identity, and controller/task behavior in selected subsystems. Their presence does not establish train collision, train boarding, roof traversal, bridge clearance, or all-NPC movement.
- A read-only audit and zero-distance movement probe cannot prove runtime obstacle contact, moving-train carry, or player traversal. Those require live browser/WebGL acceptance.

## 8. Integration architecture — preserve authorities

| Concern | Existing authority to extend |
|---|---|
| Identity, state, tags, metadata, lifecycle | `WorldService` / One World registry |
| Physical body and vehicle identity | `PhysicalBodyRegistryService` / `VehicleLifecycleService` |
| Solid collision | `rebuildSolidColliderCache` + `resolveSolidMovement` / `PhysicalActorMovementService` |
| Floors, decks, roofs, moving support | `registerWalkableSurface` + `ActorSupportQueryService` + support-frame carry |
| Human/agent intent | `ControlService` |
| Pluggable vehicle control | `ControllableRegistryService` |
| Player/agent interaction | `ActionService` / `VehicleInteractionService` |
| Occupants and seats | Extend `VehicleOccupancyPublicationService` with a train occupancy adapter; keep one canonical train seat ledger |
| Train route and consists | Existing `installHavenEquatorialFrontier` subsystem; do not create a second railway world |

## 9. Bounded implementation plan

### Milestone A — One World audit baseline
- Keep this audit as the source-of-truth map.
- Add focused acceptance checks for train entity/body/collider/support publication and cleanup.
- Identify direct movement writes that cross the shared physical authority.
- Record browser/runtime items as untested until actually executed.

### Milestone B — Physical train integration
- Publish locomotive and rolling stock through the existing vehicle/physical-body lifecycle.
- Mark hull/walls/roof/floor geometry with correct solid/support roles.
- Add collision-aware train route advancement with a safe stop on obstruction; do not move cars through one another or through world solids.
- Preserve the existing equatorial route and consist spacing.
- Add moving-support carry for player and onboard NPC actors.

### Milestone C — Player traversal and occupancy
- Add train boarding/disembarking through the common ActionService/VehicleInteractionService.
- Reuse station-frame walking and shared collision; provide interior bounds and roof support.
- Add seat/occupancy state with stable character identity, role, controller and claim information.
- Add explicit, bounded locomotive command/route control through the existing controller contract.

### Milestone D — Railway and maritime structures
- Add elevated ocean crossings, piers and structural supports.
- Add bridge state machines for bascule/drawbridge spans, ship clearance, train interlocks and safe failure states.
- Register bridge parts as One World entities, colliders and supports according to their current mechanical state.

### Milestone E — Buildings, stations and NPC integration
- Normalize station/building collision and support authoring.
- Add door/opening traversal, roof access and stairs/ladders only where designed.
- Route moving NPC actors through the shared actor movement authority; keep seated passengers attached to their carriage support frame.
- Verify the same observation/action outcomes for human and agent controllers.

## 10. Fixed acceptance scope

The implementation should have a finite acceptance suite, not an open-ended test expansion. The proposed gate is 90 cases across baseline, shared physical world, train traversal/occupancy, railway/bridges, buildings/stations, and NPC integration. These are proposed cases—not tests already implemented or passed.

Every release:
- JavaScript syntax/static checks.
- Fixed regression suite.
- Relevant subsystem acceptance checks.
- Report pass/fail/untested separately.

Milestone closure:
- Only tests required by that milestone.
- No adding tests solely because a new idea appeared; new features go to a post-roadmap backlog unless needed to satisfy an existing acceptance criterion.
- Reproduce defects, fix the responsible authority, rerun the failed test, affected milestone suite and fixed regression suite.

## 11. Definition of done and non-claims

A feature is complete only when its specified behavior is implemented, its milestone acceptance tests pass, the fixed regression suite passes, lifecycle cleanup is verified, documentation is updated, and no known critical/high-severity defect remains.

Do not claim:
- Browser/WebGL success from Node syntax checks.
- Collision behavior from identity registration alone.
- NPC collision coverage from actor tags alone.
- Train boarding/occupancy from visual passenger placement.
- Ship clearance from a rendered bridge.
- Autonomous LLM reasoning from a command API.

**Conclusion:** retain One World and the existing layered authorities. The train should be integrated as a first-class physical vehicle and moving support system, using the established controller/action/occupancy patterns. The current source contains most of the primitives; the missing work is explicit integration and acceptance proof.
