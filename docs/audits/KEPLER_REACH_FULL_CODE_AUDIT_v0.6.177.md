# KEPLER REACH Full Code Audit — v0.6.177

**Status:** IN PROGRESS — initial architecture, physical-world and test-coverage pass  
**Repository:** `komfypools/KPR_Frontier`  
**Branch:** `main`  
**Release:** `v-0-6-XXX/KEPLER-REACH_v0.6.177.js`  
**Source blob:** `c29c7038c01fef57aaa6ff1f292203f6789e240a`  
**Source size at audit start:** 19,079 lines; 1,254,346 characters  
**Runtime code changes:** none  
**Audit completion:** not complete; this document records only findings supported by the sections and artifacts listed below.

---

## 1. Executive status

v0.6.177 has a substantial set of shared-world and physical simulation foundations. The code is not a blank slate: it already has a central world entity registry, a facade for world services, physical-body registration, collision/support discovery, modular model APIs, planetary coordinate and terrain models, route planning, a large procedural transportation system, and an inspection/evidence API.

However, the existence of these foundations does not establish that all physical content is correctly represented, registered, traversable or spatially coherent. The existing Haven live spatial audit and earlier physical-world reports identify unresolved transport-corridor overlaps and incomplete settlement buildings. The current architecture also has a significant content-authoring limitation: the broad-phase collider rebuild treats every mesh below a `krSolidRoot` as a solid collider. That is too coarse as a universal architectural policy for buildings containing glass, doors, furnishings, decorative props and other geometry that should not all block the player.

The audit therefore supports this direction:

1. Preserve One World and the shared physics services as the runtime authority.
2. Replace ad hoc building/location construction with explicit data-driven logical entities and construction definitions.
3. Separate render meshes from intentional collision and walkable geometry.
4. Build a spatial survey and validation layer that can see both registered logical entities and the full render scene.
5. Redesign the town, railway, spaceport and all other physical places as one coordinated plan.

No game JavaScript has been changed as part of this audit. The findings register currently contains 69 provisional findings across One World identity, physics/collision, modular assets, terrain/geography, physical locations, transport, ecology, navigation, lifecycle and test coverage. They remain open until each is validated, fixed, explicitly accepted as a design choice, or superseded by the redesign.

## 2. Audit method and evidence boundaries

The full release has been fetched and its exact blob recorded. The first pass inspected:
- world entity registration, transform synchronization and removal;
- physical-body registration;
- solid-collider and walkable-surface discovery;
- Haven settlement construction;
- spatial inspection and route-planning interfaces;
- public geography/navigation APIs;
- initialization/render-loop integration;
- repository test inventory, test scripts and prior physical-world audit reports.

This is not yet a line-by-line audit of all 19,079 lines. Remaining source sections and call graphs are listed in Section 8.

Evidence labels used here:
- **SOURCE VERIFIED** — directly supported by v0.6.177 source.
- **REPO DOCUMENTED** — recorded in an existing repository report or test document, but may refer to an earlier release/runtime capture.
- **TESTED CONTRACT** — covered by a committed automated test; does not imply live gameplay.
- **LIVE OBSERVATION** — obtained from an actual browser/game session and tied to a capture/session.
- **NOT VERIFIED** — requires further source tracing, live observation or an acceptance test.

## 3. Confirmed architecture

### 3.1 One World identity registry

**SOURCE VERIFIED**

The authoritative registry is implemented through:
- `WORLD_SCHEMA_VERSION = "kepler-world/6"`;
- `worldEntities` map keyed by stable entity ID;
- `worldObjectIds` WeakMap mapping Object3D references to IDs;
- `registerWorldEntity()` with ID validation and duplicate-object ownership protection;
- transform synchronization through `syncWorldEntity()`;
- snapshots and filtered spatial queries;
- centralized `removeWorldEntity()`.

Source ranges:
- [Registry and identity registration, lines 376–434](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L376-L434)
- [Transform synchronization and snapshots, lines 435–481](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L435-L481)
- [Central removal, lines 661–688](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L661-L688)
- [WorldService facade, lines 1702–1730](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L1702-L1730)

The registry records kind, name, representation, owner, persistence, material, physical metadata, instance ID, parent ID, tags, state, metadata and lifecycle. Object3D world transforms are refreshed when snapshots are produced. The parent ID can be explicitly supplied or inferred from a registered parent object during synchronization.

**Important nuance:** the internal `PhysicalBodyRegistryService.remove()` removes only its sub-ledger record, but the inspected central `removeWorldEntity()` calls that helper while also clearing object identity metadata, collider/support references and the main world entity. The helper should not be treated as the public lifecycle API. Use the central WorldService removal boundary.

**Finding WORLD-001 — instanced physical entities are not queryable by finite-radius world-space spatial searches (P1, open).**

The world registry supports instanced records with `instanceId` and `localPosition`. Their snapshot transform is explicitly labeled `parent-local`, not world-space. Both `queryWorldEntities()` and `queryWorldSpatial()` skip parent-local records whenever a finite search radius is supplied; `queryWorldSpatial()` only returns them in an unbounded query, without a world-space distance. Physical interactions are built on the finite-radius spatial query, so instanced physical records (for example, asteroid instances) are not discoverable through the normal nearby-entity path.

This may be acceptable for distant scenery, but it is not sufficient for addressable/interactive generated instances. Add an instance-transform resolver that combines the InstancedMesh world matrix with the instance matrix, or keep distant LOD instances visual-only and promote nearby instances to real Object3D logical entities.

Sources:
- [Instanced entity snapshot transform](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L435-L460)
- [Finite-radius world entity/spatial query filtering](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L468-L480)
- [Physical interaction query built on spatial results](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L500-L545)

### 3.2 WorldService and physical-body publication

**SOURCE VERIFIED**

`WorldService` is a facade over existing registry and physics functions. It does not introduce a second world identity store. `PhysicalBodyRegistryService.register()` publishes an entity through `WorldService.registerEntity()` before updating its body ledger.

The physical-body ledger stores mass, density, structural strength, material and optional instance/local-position information. Vehicle identity/lifecycle services delegate through this path.

Sources:
- [WorldService facade](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L1702-L1755)
- [Physical-body registration](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L1733-L1765)

**Finding PHYS-004 — physical-body numeric profile fields are not finite-validated (P2, open).**

`PhysicalBodyRegistryService.register()` applies `Math.max(0, Number(value))` to mass, density and structural strength without checking `Number.isFinite`. Negative values clamp to zero, but `NaN` and `Infinity` can remain in the physical-body ledger. The downstream One World registration separately normalizes invalid values through a different expression, so the body ledger and world entity may disagree (for example, a `NaN` body mass alongside a zero world-record mass). This can poison later gravity/mass calculations or diagnostics if invalid profiles enter through external APIs.

Validate all physical scalar fields as finite, enforce domain-specific ranges, and reject invalid profiles before either the world registry or body ledger is mutated.

Source: [Physical-body profile normalization and publication](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L1732-L1757)

### 3.3 Physical collision and support discovery

**SOURCE VERIFIED**

The player collision system includes:
- a 2 m capsule profile;
- local-frame oriented-box collision support;
- a 24 m spatial hash;
- bounded cell insertion and oversized-collider handling;
- collision and support diagnostic counters;
- separate arrays for solid colliders and walkable surfaces;
- a scene traversal that rebuilds managed collision/support membership;
- central world-entity publication for managed collider/support objects.

Sources:
- [Player capsule and physics profile](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L350-L374)
- [Collider cache rebuild](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L4059-L4111)
- [Walkable-surface registration](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L12100-L12110)

The rebuild discovers explicit `krSolidCollider` meshes and, for any object marked `krSolidRoot`, traverses all descendant meshes and adds them to the collider set. Walkable surfaces are discovered through `krWalkableSurface`.

**Finding PHYS-001 — collider authoring is too coarse for a general building system (P1, open).**

A `krSolidRoot` is currently a broad opt-in: every descendant mesh with geometry is treated as a solid collider. This is convenient for simple objects but does not distinguish structural walls from glass panes, sliding doors, furnishings, signs, fixtures, non-blocking trim or decorative meshes. The current shop and dance-house roots use this pattern. The new construction system should use explicit collision components/roles or named collision proxies, with deliberate open/closed door state and walkable surfaces. Keep the existing broad-root behavior only as a documented compatibility mode until all callers are migrated.

This is a source-level design finding. It does not by itself prove a specific live collision defect in every existing building.

**Finding MOD-001 — modular model loading is visual-asset plumbing, not a building/construction system (P1, open).**

The modular model subsystem:
- registers an HTTPS GLB/glTF URL, target size, centering, rotation and attribution/license metadata;
- loads through a dynamically imported Three.js r160 GLTFLoader;
- normalizes the loaded scene into a wrapper group;
- optionally attaches the wrapper to a caller-supplied parent;
- creates named Object3D sockets and replaces one attached module per socket;
- tracks loaded wrappers for resource disposal and can create a caller-supplied procedural fallback.

The loader does not itself publish the loaded wrapper into One World, assign stable physical entity IDs, create collision proxies or walkable surfaces, define rooms/openings/access, validate structural assembly, or manage geographic placement. Callers may perform some of these steps separately, but no integrated architectural construction contract is present in this subsystem. It is a useful asset-loading and attachment primitive, not the target building system.

A further lifecycle concern: `disposeModularModelObject()` disposes geometry and materials throughout the supplied object tree. `attachModelModule()` deliberately avoids disposing arbitrary externally supplied modules, but the public disposal path should be checked for shared-resource ownership before it is used on arbitrary caller-owned scenes.

Sources:
- [Model registration and normalization](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L6603-L6705)
- [Loading, rollback and disposal](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L6705-L6780)
- [Sockets and module attachment](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L6780-L6855)

**Finding PHYS-002 — solid collision uses conservative local bounding-box proxies, not mesh-accurate collision (P1, open).**

The collision cache computes a local-space Box3 from the geometry bounding boxes of meshes under each registered collider object. The movement solver transforms the player capsule's segment into that collider's local frame, expands the local AABB by a scale-adjusted skin, and performs slab/face tests. It then uses swept substeps, binary contact refinement and slide projection.

This is a meaningful lightweight collision approximation and should be preserved as a performance option. It is not triangle-level collision and can produce false-positive blocking around irregular, concave or sparsely occupied meshes. The architectural redesign should author simple, intentional collision proxies rather than assume detailed render meshes are physically exact. For important irregular geometry (stairs, curved ramps, door openings, railings), test whether box proxies are adequate or whether dedicated shapes are needed.

Sources:
- [Collider local bounds and transform cache](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L4111-L4188)
- [Swept capsule/AABB contact and movement resolution](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L4235-L4388)

**Finding ID-003 — inferred parent identity only follows a directly registered Object3D parent (P2, open).**

During world synchronization, the registry infers `parentId` from the immediate Object3D parent only when that parent has a registered identity in `worldObjectIds`. A hierarchy with one or more unregistered intermediary groups therefore does not automatically resolve to the nearest registered ancestor. Explicit `parentId` can be supplied at registration, but the constructor system must consistently do so. The redesigned content pipeline should explicitly assign logical parent IDs rather than rely on render-tree ancestry inference.

Source: [World entity transform synchronization](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L435-L481)

**Finding PHYS-003 — shared actor support sampling is coupled to the active player's surface body (P1, open).**

The shared `ActorSupportQueryService.sampleSurface()` chooses its terrain root, radius and profile from the global `activeSurfaceBody` variable. `sampleFootSupport()` calls that function without a body/actor context, and `PhysicalActorMovementService.resolveStep()` uses the same support sampler when `options.support === true`. Consequently, an external actor's support query can sample Haven or Luna according to the currently embodied player's surface mode rather than the actor's own body/location. This is a hidden single-player context dependency inside an otherwise shared actor-physics contract.

The redesign should make support queries explicitly body-aware (body ID or resolved support frame supplied per actor) and derive the body from the actor's registered spatial parent/region where appropriate. Tests must place two actors on different bodies and verify that one actor's support result is unaffected by the player's active body or the other actor's location.

Sources:
- [Support sampler uses global activeSurfaceBody](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L4434-L4507)
- [Shared actor movement delegates to the same support sampler](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L4580-L4617)

**Finding ID-004 — generic physical/vehicle publication can silently use ephemeral Object3D UUIDs as entity IDs (P2, open).**

The lower-level `PhysicalBodyRegistryService.register()` derives an ID from `profile.id || object.name || "physical-" + object.uuid`. `VehicleWorldIdentityService.register()` similarly falls back to `object.name || object.uuid`. The creature publication adapter also falls back through the creature group name/UUID before calling the stricter actor registration service. Built-in objects usually supply explicit IDs or stable names, but external callers can accidentally publish session-specific UUIDs as if they were persistent One World identities.

For the new content pipeline, require an explicit ID for every persistent/logical feature. If a temporary diagnostic entity needs an ephemeral ID, label it as session-scoped and prohibit it from being exported as a stable feature reference.

Sources:
- [Physical-body ID fallback](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L1732-L1757)
- [Vehicle identity ID fallback](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L1758-L1784)
- [Fauna publication ID fallback](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L3114-L3145)

**Finding PHYS-005 — initial-overlap escape bypasses all collision checks for the requested movement (P1, open).**

At the start of `resolveSolidMovement()`, if the actor capsule overlaps any registered solid collider and `strictOverlap` is not enabled, the function immediately returns the full requested target. It does not verify that the target moves out of the overlapping object or that the path to the target is clear. This is intended to avoid trapping an actor that begins in an overlap, but it can also let an actor move deeper through a wall or pass through other colliders on that movement step.

Replace the unconditional bypass with a constrained depenetration/escape policy: permit only movement that reduces penetration or moves monotonically out of the initial overlap, then resume normal swept collision for the remaining displacement. Add tests for an actor spawned inside a wall, inside a floor, and at a legitimate support contact.

Source: [Initial-overlap escape in solid movement resolver](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L4292-L4317)

**Finding PHYS-006 — the 512-step cap can exceed the configured maximum substep distance (P2, open).**

`resolveSolidMovement()` computes `ceil(distance / maxStep)` but clamps the result to 512. For a sufficiently long requested displacement, each actual step becomes larger than `maxSubstepDistance`, despite the caller's configured collision resolution. Thin obstacles can be crossed between samples. Ordinary player frames are short, but public actor/vehicle movement APIs can receive larger displacements.

Bound the maximum accepted movement distance per call, subdivide across multiple simulation ticks, or use a continuous sweep that preserves the actor-volume guarantee. Report when a request exceeds the validated movement envelope rather than silently reducing collision resolution.

Source: [Swept movement substep calculation and cap](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L4292-L4317)

**Finding PHYS-007 — solid-collider discovery is a one-time initialization pass (P1, open).**

The source calls `rebuildSolidColliderCache()` once during `initialize()`, after static world construction. The function scans the current scene for `krSolidCollider` and `krSolidRoot` metadata, but there is no later call site in v0.6.177. `registerWalkableSurface()` can publish support meshes dynamically, but there is no equivalent public per-object solid-collider registration/removal API in the inspected runtime. A building, door, bridge component or dynamic obstacle added after initialization will not automatically enter the solid collision set merely because its mesh carries the metadata flag.

The new construction system must have explicit collision registration and teardown methods, or a safe invalidation/rebuild contract. Avoid a full scene traversal every frame; use incremental registration for normal construction and a full rebuild only as a diagnostic/recovery path. The public `WorldService.registerPhysicalEntity()` does not solve this gap: it adds One World tags such as `solid`, `collision`, `walkable` and `support`, but it does not insert the object into the runtime `solidColliders` or `walkableSurfaces` arrays. Those tags affect spatial discovery, not the actual movement/support solver. The current `registerWalkableSurface()` helper is private to the runtime closure.

Sources:
- [Collider cache discovery implementation](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L4059-L4111)
- [Only initialization call site](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L15647)

### 3.4 Modular model foundation

**SOURCE VERIFIED — implementation audit pending**

The source exposes modular model registration/loading, normalization, socket creation and module attachment. This is a reusable model/assembly foundation, but it has not yet been shown to provide architectural semantics such as floors, structural frames, room graphs, doors, windows, utility routes, access validation or transactional construction.

Sources:
- [Modular model API introduction](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L3147-L3153)
- [Modular model implementation](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L6603-L6855)

Do not assume the model loader alone is the required building system. Its schema, loader behavior, instance lifecycle and disposal paths still need full review.

## 4. Haven physical environment findings

### 4.1 Central settlement construction

**SOURCE VERIFIED**

`createHavenSettlement(world)` is a large centralized constructor. It establishes a local tangent-like basis from a geographic anchor and places content through a terrain-aware `surfaceFrame()` helper. Its `place()`, `box()` and `cylinder()` helpers generate and orient geometry relative to the curved Haven surface.

Source: [Settlement constructor, lines 9209 onward](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L9209-L9405)

Current source evidence:
- The settlement anchor is latitude 0.12 radians and longitude 0.08 radians.
- The main promenade loop is disabled by `i < 0`; no promenade segments are emitted by that loop.
- `createShopBillboard()` registers Moon Man's Rx and Sancho's Armory as building roots, but explicitly declares walls, floor, doors, windows and interior absent.
- Each shop consists primarily of a single box body, roof and signage/post geometry.
- Whizz's Dance House has a floor, walls, roof, DJ area and props, but its metadata declares doors and windows absent and its front is open.
- These building roots are marked `krSolidRoot`, so all descendant meshes are swept into the broad solid-collider set.
- The prior v0.6.159 audit records an empty generic `buildingSpecs` array at that historical baseline; this must be rechecked at v0.6.177 before it is treated as a current-source fact.

**Finding BLDG-001 — two shop placeholders require complete replacement (P1, open).**

Moon Man's Rx and Sancho's Armory are not complete walk-in buildings. Their current metadata explicitly marks key architectural features absent. Rebuild them from the new building system rather than incrementally dressing the billboard blocks.

**Finding BLDG-002 — Dance House requires both architectural and site redesign (P1, open).**

Whizz's Dance House is more developed than the shops, but still has an open front and lacks declared doors/windows. The earlier live audit reports settlement/railway broad-phase overlaps involving this building. Its parcel and the railway right-of-way must be resolved together before rebuilding.

**Finding TOWN-001 — promenade generation is disabled in the inspected source (P1, open).**

The loop at the start of the settlement constructor is `for (let i = 0; i < 0; i++)`. This is a direct source fact for v0.6.177. Reconstruct the promenade as part of the new district circulation plan, not by merely changing the loop bound.

**Finding ID-001 — several constructed place roots lack stable logical One World identity (P1, open).**

The current source directly registers the two shop roots and Whizz's Dance House as `kind: "building"`. L'Astrolabe and the mainland shipping dock carry `krPhysicsProfile` records and are published by `registerCorePhysics()`. Solar Commons' station root and biosphere dome also have world identity paths. By contrast, the inspected landing-site root and central settlement district are created as Three.js groups without their own explicit stable world registration/profile in their constructors. Their child colliders/support surfaces may be registered individually during cache rebuild, but that does not provide one stable identity for the whole place. The Last Stop diner is also a nested group whose NPCs are registered independently; the diner root itself is not explicitly registered by `createLastStopDiner()`.

The redesign should give every district, parcel, site, building, station, dock and named facility a stable logical root ID, then register child components with parent IDs. This is required for unambiguous selection, navigation, inspection, construction updates and evidence references.

Sources:
- [Landing site group and child geometry](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L9044-L9105)
- [Settlement district and registered building roots](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L9209-L9340)
- [Last Stop diner group](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L11509-L11530)
- [Core physics publication pass](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L841-L859)

**Finding BLDG-003 — procedural surface settlements are instanced visual proxies, not addressable physical buildings (P1, open).**

`createSurfaceSettlements()` creates one `THREE.InstancedMesh` containing `CONFIG.settlementCount` small coloured blocks distributed in seven broad clusters. The mesh is tagged as `krPlacementObstacleInstances` for placement avoidance, but the constructor does not publish per-instance One World identities, individual building definitions or per-instance colliders. The current spatial inspector also documents that InstancedMesh instances are represented by their parent mesh record rather than expanded individually.

This may remain useful as a distant visual/LOD layer, but it cannot serve as the canonical representation of settlements that players can navigate to, inspect, enter or modify. The redesign should distinguish distant procedural settlement silhouettes from promoted, addressable nearby districts/buildings with stable instance IDs and physical behavior.

Sources:
- [Instanced surface settlements](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L7751-L7809)
- [Placement-obstacle instance handling](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L10396-L10418)
- [Inspector's InstancedMesh limitation](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17268-L17288)

**Finding ID-002 — railway station buildings are not separately addressable (P1, open).**

Each of the twelve railway station roots is registered with a stable station ID. However, `addStationBuilding()` creates the station depot and specialization building as child groups without registering either as a separate building entity. The station identity is useful, but it does not let the Surveyor identify or redesign each station building independently. The new content model should give each building a stable child ID and explicit role/parent relationship.

Sources:
- [Station building constructor](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L14848-L14859)
- [Twelve station definitions and registration](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L14861-L14905)

**Finding SITE-001 — Haven landing-site deck is not explicitly registered as walkable (P1, open).**

`createLandingSite()` creates an 82 × 68 m landing deck, three landing pads, a terminal and control-tower geometry. The terminal and tower are marked `krSolidCollider`, but the deck and landing pads are not marked `krWalkableSurface` in this constructor, and the site root is added to the planet without an explicit One World registration. The cache rebuild only discovers explicitly marked walkable surfaces, so the deck is not made a registered support surface by this constructor. This needs live verification because other support/terrain behavior may affect contact, but the source does not express the deck as an intended walkable surface.

The redesign should register landing pads and apron/deck walkability deliberately, give the site and terminal stable logical IDs, and separate vehicle landing collision from pedestrian support.

Source: [Haven landing-site constructor](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L9044-L9097)

**Finding SITE-002 — the Last Stop diner and dock-scene root are not independently addressable world entities (P1, open).**

`createLastStopDiner()` and `createLastStopDockScene()` create substantial nested physical/visual environments under the orbital station group. The diner constructor marks selected box meshes as solid colliders, and the dock scene creates many physical-looking props and structures, but neither constructor publishes its root with a stable One World ID. The broader station root is registered separately. This makes selection, survey attribution, rebuild/cleanup and feature-level design less precise than the new location model requires.

Sources:
- [Last Stop diner](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L11509-L11590)
- [Last Stop dock scene](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L11591-L11640)
- [Core physical registration pass](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L841-L859)

**Finding SITE-003 — Luna terrain render mesh is not explicitly connected to the registered physical terrain/support contract in its constructor (P1, open).**

`createMoon()` creates a deformed sphere mesh tagged `krTerrainMesh` and adds it to `moonWorld`. In the inspected constructor it does not mark that mesh as `krWalkableSurface` or `krSolidCollider`. The player support service also has a deterministic analytical terrain-profile path, so this does not prove the Moon surface is unusable; it does mean the rendered terrain mesh and support/collision representation are separate and need explicit validation. The redesign should document the analytical terrain as authoritative support or register a deliberate physical proxy, and test visual/physical agreement.

Source: [Luna terrain and landing marker](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L11907-L11957)

**Finding SITE-004 — polar observatory and south-pole saloon/ranch lack explicit One World and walkable-surface registration (P1, open).**

`createPolarDestinations()` creates the north observatory and south-pole hospitality/ranch complex as plain Three.js groups. The site helper records a display landmark but does not register either root in One World. The north deck and south interior floor are rendered meshes but are not marked `krWalkableSurface`; the local geometry helpers also do not assign collision roles. The south site has many architectural elements but no explicit physical floor contract in this constructor.

The player may still interact with the underlying analytical terrain support, but that does not prove the built deck/floor is physically represented. These places need dedicated root IDs, explicit floor/support surfaces, intentional wall/door collision and access tests.

Source: [Polar observatory and south-pole site constructors](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L10045-L10288)

**Finding SITE-005 — south-pole facility naming is internally inconsistent (P2, open).**

The source comment labels the south-pole site “THE LAST CHANCE SALOON”, but `makePoleSite()` names the group “LEMMY'S RANCH”, stores it in `southSaloonRef`, and constructs a western saloon interior. This creates ambiguity for stable feature identity, UI labels, navigation destinations and survey reports. The redesigned location register must choose one canonical facility identity and treat any alternate name as an alias or a separate nearby facility only if the world design explicitly requires both.

Source: [South-pole facility identity and constructor](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L10140-L10160)

**Finding RANCH-001 — cultivation plots are registered, but their parent ranch identity is missing (P2, open).**

The ranch economy creates six individual cultivation plot groups with stable IDs (`ranch-plot-herb-a`, `ranch-plot-berry-a`, etc.) and publishes them to One World with agricultural/interactable tags and growth/soil state. This is a useful addressable gameplay feature. However, the plots are attached beneath `southSaloonRef`, whose south-pole site root is not itself registered as a logical One World entity, and the plot registration does not provide an explicit `parentId`. The plots therefore lack a reliable logical path to the ranch/site even though their render parent is correct.

Register the ranch/site root with a stable ID and explicitly set each plot's parent ID. The new construction system should preserve the existing crop/soil simulation while giving each cultivation bed a physical footprint, access path and survey identity.

Source: [Ranch cultivation plot construction and One World publication](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L3705-L3788)

**Finding BLDG-004 — settlement collision roles are inferred from primitive dimensions, not architectural semantics (P1, open).**

The central settlement's generic `box()` helper marks any box with height ≥0.72 m as a solid collider; its `cylinder()` helper marks any cylinder with height ≥1.25 m as solid. This makes collision depend on dimensions rather than intent: a tall decorative prop can become blocking, while a low wall/curb/barrier can remain non-solid. The separate `krSolidRoot` behavior on the three named buildings is even broader. Neither approach is a reliable authoring contract for the redesigned building kit.

Replace dimension thresholds with explicit component roles (wall, frame, furnishing, sign, curb, glass, door leaf, etc.) and validate each generated proxy against the logical building definition.

Source: [Settlement primitive helpers and collider heuristics](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L9265-L9305)

**Finding TOWN-002 — central street/sidewalk meshes are visual-only and vertically offset from terrain support (P1, open).**

The settlement's street-grid boxes are created at centre height 0.18 m with 0.20 m thickness (top surface 0.28 m above the local terrain frame); curbs are 0.34 m high with centre 0.25 m (top 0.42 m). The generic helper only marks boxes ≥0.72 m high as solid colliders, and none of these road/curb meshes are registered as walkable support surfaces. The explorer therefore continues to use the underlying analytical terrain support (with sole clearance), not the visible pavement top. This can leave the avatar visually embedded in the road surface and lets the player pass through curbs as if they were not there.

The replacement town system should create explicit road/sidewalk support surfaces and deliberate curb/crossing collision roles, or keep pavement flush with the authoritative terrain support. Verify walking, curb steps, crossings and visual foot contact in the live game.

Source: [Settlement road/curb geometry and primitive role helper](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L9265-L9305) and [street-grid construction](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L9380-L9405)

**Finding BLDG-005 — the settlement's generic building-spec generation is explicitly empty in v0.6.177 (P1, open).**

The current `createHavenSettlement()` source defines `const buildingSpecs = []` and iterates it to create generic blocks. The loop therefore creates no generic building instances. The three named registered buildings (Moon Man's Rx, Sancho's Armory and Whizz's Dance House) are the only explicitly registered settlement building roots in this constructor; the plaza, street grid, cinema and other visual features do not become additional logical building entities.

This confirms the current release does not have a populated data-driven settlement building catalogue. The redesign should replace this empty legacy list with explicit district/parcel/building definitions and stable IDs, not simply add more primitive boxes to the same constructor.

Source: [Empty settlement buildingSpecs and remaining construction](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L9390-L9405)

### 4.2 Broader location and infrastructure inventory

**SOURCE VERIFIED — detailed construction review pending**

The source has separate construction functions for:
- Haven landing site;
- Haven resource nodes, flora and fauna;
- polar destinations;
- planetary surface/terrain;
- Haven maritime infrastructure, including L'Astrolabe and Quai-related elements;
- player ship;
- orbital station and Solar Commons habitat;
- Last Stop diner and dock scene;
- moon/Luna;
- navigation system and Haven equatorial frontier/railway.

Function locations include:
- `createLandingSite` — line 9044
- `createHavenResourceNodes` — line 9155
- `createHavenSettlement` — line 9209
- `createPolarDestinations` — line 10045
- `createPlanet` — line 10555
- `createHavenMaritimeInfrastructure` — line 10685
- `createShip` — line 10921
- `createStation` — line 11265
- `createSolarHabitatStation` — line 11335
- `createLastStopDiner` — line 11509
- `createLastStopDockScene` — line 11591
- `createMoon` — line 11907
- `createNavigationSystem` — line 13745

This is a function inventory, not yet a complete location register. Call sites, child constructors, registration paths, geometry, physical behavior and cleanup must still be traced for each.

**Finding TRANS-003 — the railway launch-cradle handoff is not wired by the current initializer (P1, open).**

The Frontier subsystem's `launchCraft()` method returns `FLIGHT_HANDOFF_NOT_WIRED` when the `onLaunchCraft` dependency is absent. The v0.6.177 initialization call supplies freight load/unload callbacks and player-position/on-foot adapters, but does not pass `onLaunchCraft`. The launch cradle is therefore present as geometry, but its documented craft-launch handoff is not connected through this initialization path. Preserve this as an explicit gameplay integration task in the transportation redesign.

Sources:
- [Frontier launch callback dependency](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L14121-L14139)
- [Launch method and explicit missing-handoff result](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L15359-L15368)
- [Initializer dependency object](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L15586-L15614)

**Finding LIFE-001 — Frontier disposal suppresses entity-removal failures (P2, open).**

The Frontier `dispose()` path calls `WorldService.removeEntity(item.id)` for each registered entity inside an empty catch block. It then detaches the root and disposes geometry/materials. This keeps teardown moving, but a registry-removal failure can become invisible and leave stale world records. The redesign should retain best-effort cleanup while collecting failures, verify postconditions (no owned IDs/support surfaces remain), and expose a disposal report.

Source: [Frontier disposal, lines 15399–15417](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L15399-L15417)

**Finding TRANS-004 — railway station depot and specialization buildings have no explicit solid-collision roles (P1, open).**

Each of the twelve station groups receives a registered station identity and a registered walkable platform. However, `addStationBuilding()` constructs the depot and specialization building from ordinary meshes using the Frontier's untagged `box()` helper. Neither building group is registered as its own entity, neither is marked `krSolidRoot`, and the generated body/roof/window meshes are not tagged `krSolidCollider`. The station root itself is not marked as a solid root either. Thus the current source provides station identity and platform support, but not an explicit solid collision envelope for either station building.

The redesign should give each depot and service building its own stable child ID, explicit collision proxies (including door openings), walkable floor/roof roles where intended, and a test that the player cannot pass through the building shell while still being able to use the entrance.

Sources:
- [Frontier box helper and station building constructor](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L14237-L14256)
- [Station platform, buildings and station registration](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L14848-L14908)

**Finding TRANS-005 — maritime bridge logic has no swept-hull passage validation (P1, open).**

The movable bridge state machine validates declared vessel height/beam, train clearance, active passage locks and explicit completion. The small passenger launch and personal watercraft call a proximity adapter using world-space centre distance. The source explicitly lists swept ship-hull collision as unimplemented, and no large-ship controller is present. A vessel may therefore be granted passage based on declared dimensions and a centre-distance threshold without proving that its full hull trajectory clears the bridge, piers and channel.

The redesign should use a vessel collision envelope/swept hull or conservative inflated corridor, validate approach and exit trajectories, and preserve the existing explicit bridge interlock and passage-completion state machine.

Sources:
- [Bridge state and explicit limitation](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L14560-L14630)
- [Vessel proximity and centre-distance adapter](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L14630-L14693)
- [Maritime movement resolver and vehicle control](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L10815-L10918)

### 4.3 Prior live spatial evidence

**REPO DOCUMENTED — live capture is from v0.6.174, not the v0.6.177 audit baseline**

The archived report `docs/audits/HAVEN_LIVE_SPATIAL_AUDIT_2026-12-11.md` records a real browser capture from runtime 0.6.174:
- 1,479 inspected registered objects representing 2,003 active world entities;
- 846 railway entities, 22 spaceport entities, 90 settlement entities and 3 declared buildings;
- 402 solid colliders and 710 walkable surfaces;
- 90 railway/spaceport broad-phase AABB overlap pairs;
- 14 settlement/railway broad-phase AABB overlap pairs involving Whizz's Dance House;
- explicit missing-feature metadata for Moon Man's Rx and Sancho's Armory.

The report explicitly says coverage is registered-inventory-only and AABB findings are not triangle-level collision confirmation. These findings remain open until a new v0.6.177 live capture and geometric inspection establish their current status.

A separate Grok browser-session report from the same project period recorded 1,478 inspected objects and 2,002 active entities, while retaining the same 846 railway, 22 spaceport, 90 settlement, 3 building, 402 collider and 710 walkable counts. The one-object difference in the two headline totals is not reconciled. Treat these as separate snapshots, not a single authoritative count; the next live survey must export the raw inventory, timestamp, runtime release and session ID together.

Reference: [Archived Haven Live Spatial Audit](https://github.com/komfypools/KPR_Frontier/blob/main/docs/audits/HAVEN_LIVE_SPATIAL_AUDIT_2026-12-11.md)

## 5. Geography, navigation and spatial inspection

### 5.1 Geographic coordinate API

**SOURCE VERIFIED — coordinate implementation review pending**

The public API exposes:
- `KeplerReach.geography.current()`;
- `KeplerReach.geography.at(...)`;
- `KeplerReach.geography.describe()`.

The descriptor states degrees and metres, geocentric latitude, east-positive longitude, altitude above deterministic terrain, and body-local axes (+Y north, +X prime meridian, +Z east).

Source: [Public geography/navigation API](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L18902-L18923).

The implementation of body-relative conversion begins at line 17165. It uses initialized Haven/Luna body roots and transforms positions into body-local geographic coordinates.

### 5.1a Geographic region identity

**SOURCE VERIFIED**

The source defines a 30° × 30° latitude/longitude region grid with six latitude bands and twelve longitude bands (72 cells). The region identity is a data layer and does not alter terrain elevation. A separate feature-summary function samples nine deterministic interior points to describe a region; the region's broad label is descriptive, not a discontinuity in the terrain surface.

The planetary ecology service independently derives a region key using the same 30° banding formula. The body identifier supplied to that function becomes part of the key, so body-name normalization must be included in the detailed cross-service audit.

Sources:
- [Primary region grid and feature descriptors](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L7985-L7993)
- [Regional feature sampling](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L8036-L8047)
- [Planetary ecology region identity](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17696-L17729)

This grid is for region identity, not construction parcels or building placement. The Surveyor requires a separate local metric/ENU grid for site-scale measurement.

**Finding GEO-001 — public Luna body identity and internal region-ID prefix use different canonical names (P2, open).**

The terrain layer normalizes both `moon` and `luna` to the internal body ID `moon`. The terrain region query and planetary ecology region context both use that normalized `info.id`, so both produce `moon-latXX-lonYY` for Luna regardless of which accepted alias was supplied. The public geography API, however, reports the body as `luna`. This is not an alias-dependent region mismatch; it is a stable naming inconsistency between the public body ID and the internal region-ID prefix.

Before Surveyor records or persistent location IDs are introduced, settle one canonical public vocabulary (recommended: `luna`, with `moon` accepted only as an input alias) and normalize region IDs at the output boundary. Existing `moon-lat...` IDs should be migrated or retained as explicit aliases, not silently renamed.

Sources:
- [Terrain body alias normalization and region query](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L8925-L8995)
- [Geographic coordinate output and public body field](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17165-L17192)
- [Planetary ecology uses normalized info.id for region identity](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17704-L17730)

**Finding GEO-002 — the dateline can resolve to different longitude region bands for equivalent directions (P1, open).**

The public coordinate model wraps longitude into [−180°, +180°), so +180° normalizes to −180°. The terrain region index, however, computes longitude directly with `atan2(z, x)` and does not wrap it before banding. A direction generated from +180° can retain a tiny positive Z and yield +180°, which is clamped into longitude band 11; the equivalent −180° input can retain tiny negative Z and yield −180°, which maps to band 0. Thus the same physical meridian can produce `lon11` or `lon00` region IDs depending on the floating-point sign/path.

Normalize longitude through the shared coordinate model (and define a deterministic seam ownership rule) before calculating region IDs. Add exact and epsilon-neighbour tests from both positive and negative dateline representations.

Sources:
- [Public longitude wrapping and coordinate conversion](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L919-L960)
- [Terrain region longitude band calculation](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L8925-L8955)

**Finding GEO-003 — polar region identity can depend on an undefined longitude (P1, open).**

The public coordinate conversion deliberately reports longitude 0° when a direction is within its pole tolerance. The terrain region index instead computes longitude from `atan2(z, x)` and divides the top/bottom 30° latitude bands into twelve longitude sectors, without a matching pole convention. At exactly ±90° latitude, longitude is not geometrically defined; tiny residual X/Z values from direction construction can therefore place the same polar location into different longitude bands. This directly affects the north observatory and south-pole facility's geographic region IDs.

Choose and document one deterministic polar policy: for example, assign the exact pole to longitude 0° (a canonical sector), or define dedicated polar-cap region IDs. Apply the same rule in geography, terrain regions, ecology and survey exports.

Sources:
- [Coordinate model pole longitude handling](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L930-L940)
- [Terrain region longitude calculation and 30° banding](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L8925-L8955)

**Finding GEO-004 — geography/route adapters are currently limited to Haven and Luna (P1 roadmap gap).**

The pure coordinate math is mostly body-agnostic, but the navigation model's `normalizeBody()` accepts only `haven`/`planet` and `luna`/`moon`, and the runtime `terrainBodyInfo()` resolves only the Haven and Luna terrain roots/profiles. The current route adapter and public geography API therefore do not yet provide a general body registry for additional planets. This is acceptable for the current two-body game, but it is not yet the reusable multi-planet/universe foundation envisioned for future procedural worlds.

The target architecture should resolve a body through a registered body descriptor (canonical ID, aliases, radius/shape, coordinate frame, terrain sampler, gravity model and region policy), rather than add more hard-coded conditionals.

Sources:
- [Navigation body normalization](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L985-L1000)
- [Runtime terrain body resolver](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L8993-L9044)

**Finding NAV-003 — route deviation uses hard-coded body radii (P2, open).**

`HavenNavigationSpatialModel.checkDeviation()` selects radius 48 m for Luna and 330 m for every other accepted body. Those values currently match the configured Haven/Luna radii, but the function does not receive the route's resolved radius or body descriptor. A future radius change or additional body would make off-route distance calculations inconsistent with route planning. Pass the validated route/body radius through the route record and use it for deviation checks.

Source: [Route deviation radius selection](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L1036-L1041)

**Finding NAV-004 — off-route deviation measures distance to sampled vertices, not route segments (P2, open).**

`checkDeviation()` iterates route sample points and returns the minimum great-circle distance to a vertex. It does not project the current position onto the geodesic segment between adjacent route samples. A player located close to the middle of a long route segment can therefore be reported farther off-route than their true distance to the route, with the error increasing as the route sample interval grows.

Use point-to-geodesic-segment distance (or a local ENU segment projection with bounded segment length) and include the route's sampling resolution in the report. Retain nearest-vertex distance only as a diagnostic field.

Source: [Route deviation check](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L1036-L1045)

### 5.2 Route planning is not route execution

**SOURCE VERIFIED**

The public `navigation` API exposes current position, destinations, destination observations, waypoints, `plan()`, `planTo()`, `planMultiLeg()` and deviation checks. Route planning samples deterministic terrain and checks registered solid colliders. It returns `CLEAR`, `BLOCKED` or `UNVERIFIED`; travel time remains null until a validated movement-speed model is connected.

The public API does not expose a navigation route-following/execution method in its `navigation.describe()` method list.

There is, however, an existing path to player-controlled movement: `KeplerReach.agent.command({intent:{forward,turn,strafe},hold})` writes into the shared control boundary. The frame loop merges agent intent with human input, then the ordinary on-foot controller consumes the same movement keys and collision/support solver. Character ownership can lock out human input while an agent/script owns the character, with a documented 20-second inactivity grace period. This makes a safe route follower technically plausible without teleporting the player, but it still needs to be implemented as a controller that follows route samples, turns on the local tangent plane, checks progress/deviation, replans, and stops or yields control safely.

Sources:
- [On-foot movement and shared collision step](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L13297-L13430)
- [Agent input merge and controller arbitration](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L16194-L16274)
- [Agent command interface](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17658-L17684)

Sources:
- [Geographic position conversion](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17165-L17231)
- [Surface route planner](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17233-L17238)
- [Public navigation API](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L18902-L18923)

**Finding NAV-001 — route preview exists; safe player route execution is not established (P1, open).**

Do not advertise coordinate entry as “walk there” yet. The next audit must trace player controller intents, agent command leases, control arbitration, grounded movement, support transitions and route deviation/replanning. A route-following feature should be an explicit controller-level service with stop/interrupt/handoff semantics, not camera movement.

**Finding NAV-002 — route obstacle validation is centreline ray-based, not player-volume clearance (P1, open).**

The runtime obstacle adapter casts a ray from one sampled route point toward the next and checks registered solid colliders. It does not sweep the player's capsule radius/height or compute lateral clearance for the full actor envelope. Therefore `CLEAR` means the sampled centreline was not blocked by the registered collider set under that ray test; it is not a guarantee that the explorer capsule can traverse the corridor. A future route validator should use a swept capsule or conservative inflated collision volume, include door/access state, and report minimum clearance and coverage explicitly.

### 5.3 Spatial inspection coverage

**SOURCE VERIFIED**

`inspectHavenSpatialScene()` inspects active registered world entities plus registered solid colliders and walkable surfaces. It resolves logical roots from `krSolidRoot`, registered building metadata and ancestor chains. It also traverses all scene meshes into a descriptive mesh inventory.

Its own report explicitly sets:
- `coverage.complete = false`;
- `registeredInventoryOnly = true`;
- `meshLevelConfirmation = false`.

The mesh inventory is capped at 5,000 records, and it records mesh bounds/geometry/material metadata without triangle-level intersection testing. Instanced meshes are represented by their parent mesh record rather than expanded per instance.

Sources:
- [Spatial inspector and logical-root resolution](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17240-L17267)
- [Mesh inventory and coverage limitations](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17268-L17300)

**Finding SPAT-001 — existing inspector is a useful base, not a complete survey system (P1, open).**

The current inspector has useful entity ancestry, world bounds, dimensions, collider/walkable flags and camera pose. It does not yet provide the full user-facing coordinate/ENU grid, explicit point/edge measurements, robust logical feature IDs for every mesh, mesh-level penetration tests, complete unregistered-object classification or a validated construction survey record. Build the Surveyor as an extension of this contract, while preserving the distinction between registered-world inspection and full-scene inventory.

## 6. Automated test coverage

### 6.1 Repository test inventory

**REPO VERIFIED**

The repository contains tests for:
- fixed-step scheduler;
- Haven astronomy/calendar/schedule;
- Haven coordinate model;
- navigation/spatial model;
- release integrity;
- SpaceTool camera presets, capture bundles/runners, campaign runner, MCP, Playwright adapter, report tooling and viewpoint coverage;
- world clock/time authority.

`TESTING.md` states that `npm test` runs Node's built-in test runner and documents the scope of automated checks.

### 6.2 Test coverage limitations

**REPO VERIFIED**

`TESTING.md` explicitly says green CI does not prove the browser game starts, Three.js objects render correctly, collision and movement work, or gameplay is visually acceptable. It also documents that the fixed-step scheduler is not wired into live movement/train/vehicle/collision updates.

**Finding TEST-001 — coordinate and navigation tests are pinned to historical releases (P1, open).**

At the time of this audit:
- `tests/haven-coordinate-model.test.cjs` reads `KEPLER-REACH_v0.6.163.js`;
- `tests/haven-navigation-spatial.test.cjs` reads `KEPLER-REACH_v0.6.173.js`;
- `tests/release-integrity.test.cjs` separately syntax-checks the current v0.6.177 release.

This means the coordinate/navigation unit tests do not directly extract their tested model implementations from v0.6.177. The historical pin may be intentional for regression compatibility, but it leaves current-release drift possible. The test suite should add current-release contract coverage or deliberately test both the historical contract and current source. Do not interpret those older-release tests as direct proof of v0.6.177 behavior.

Reference: [TESTING.md](https://github.com/komfypools/KPR_Frontier/blob/main/TESTING.md), [coordinate test](https://github.com/komfypools/KPR_Frontier/blob/main/tests/haven-coordinate-model.test.cjs), [navigation test](https://github.com/komfypools/KPR_Frontier/blob/main/tests/haven-navigation-spatial.test.cjs).

### 6.4 Current CI run observed during this audit

**CI VERIFIED — static Node test suite only**

The documentation commits triggered repeated static verification. The latest observed run [48947772419](https://github.com/komfypools/KPR_Frontier/actions/runs/48947772419), for commit `cb5f68a9b656a25fdc5c405b636489ea8e0353e8`, completed its test step successfully. The earlier runs [48946168014](https://github.com/komfypools/KPR_Frontier/actions/runs/48946168014) and [48945279878](https://github.com/komfypools/KPR_Frontier/actions/runs/48945279878) also passed. The `Static release verification` job completed successfully on Node.js 22.23.5. Its `npm test` run reported:
- 152 tests;
- 152 passed;
- 0 failed;
- 0 cancelled or skipped.

This confirms the repository's current automated Node suite passed at that commit. It does not resolve the historical-release pinning issue for coordinate/navigation tests, and it does not provide live browser movement, collision or visual acceptance.

**Finding TEST-002 — transportation acceptance helpers are predominantly structural or zero-distance contract checks (P1, open).**

The railway acceptance helper verifies registered support flags, parent/hinge relationships, NPC attachment and service availability; it does not drive the player through a station, train or bridge. The maritime movement acceptance helper explicitly declares its scope as read-only registry/adapter checks and zero-distance resolver probes, and says it does not move either vehicle or simulate obstacle contact. The bridge passage acceptance helper exercises the passage state machine but not a vessel's physical trajectory through a bridge.

These helpers are useful and should remain, but they must be supplemented with live movement tests: player walks onto/off train, traverses gangways and station platforms, climbs roof access, crosses movable spans, boards/disembarks boats, and vessels pass through bridges with clearance and hull sweep validation.

Sources:
- [Railway acceptance helper](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L14477-L14562)
- [Maritime acceptance scope](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L10815-L10875)
- [Bridge passage acceptance helper](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L14693-L14847)

**Finding TEST-003 — no automated current-release tests exercise One World registration or live collision/support behavior (P1, open).**

The committed Node suite covers deterministic time/calendar/astronomy, coordinate/navigation model contracts, release integrity and SpaceTool tooling. `TESTING.md` explicitly states that green CI does not prove browser startup, Three.js rendering, collision or movement. There is no automated test suite that loads v0.6.177's One World registry and verifies duplicate identity, parentage, transform synchronization, collider cache lifecycle, support sampling, actor sweep/slide behavior or physical construction/teardown. Runtime acceptance helper methods exist inside the game, but they are not equivalent to an automated current-release CI test.

Add isolated current-release tests for the world/physics contracts, plus browser integration tests for actual movement and collision. Keep static CI and live acceptance as separate evidence categories.

Sources:
- [Repository testing scope and explicit limitations](https://github.com/komfypools/KPR_Frontier/blob/main/TESTING.md)
- [World registry and physics source](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L376-L710)
- [Player collision and support services](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L4059-L4617)

**Finding TEST-004 — fixed-step scheduler is tested but not integrated into live movement/transport simulation (P2, open).**

The render loop computes a variable frame delta (capped at 50 ms) and directly updates player movement, vehicle movement, train/bridge state and collision. `TESTING.md` confirms that the fixed-step scheduler is a tested factory but is not wired into live movement, train, vehicle or collision updates. This means the live physical simulation remains render-frame dependent rather than using the deterministic fixed-step contract already present in the repository.

The physical redesign should either integrate the scheduler subsystem-by-subsystem with regression tests, or explicitly specify and validate a variable-step model. Do not assume that the scheduler's unit tests prove the live simulation uses it.

Sources:
- [Live render loop delta and subsystem update order](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L15700-L15795)
- [Testing.md fixed-step integration limitation](https://github.com/komfypools/KPR_Frontier/blob/main/TESTING.md)

### 6.3 Test gaps to address

- Current-release coordinate/navigation extraction and contract tests.
- One World registration, duplicate identity, transform sync, parent-child and removal lifecycle tests against current source.
- Collider-role selection and cache rebuild tests.
- Walkable surface registration/removal and support transition tests.
- Building construction/registration/cleanup tests.
- Door/window state and access traversal tests.
- Terrain-aware parcel placement and clearance tests.
- Railway/spaceport/settlement geometric clearance tests.
- Route execution/interrupt/replan tests once designed.
- Deterministic district/building generation tests.
- Browser live gameplay and visual evidence acceptance separate from static CI.

## 7. Initial findings register

| ID | Priority | Area | Finding | Status |
|---|---:|---|---|---|
| PHYS-001 | P1 | Physics/content | `krSolidRoot` promotes every descendant mesh to a solid collider; too coarse for general architectural assemblies | Open |
| PHYS-002 | P1 | Physics/content | Solid collision is local-AABB proxy based, not triangle-accurate | Open |
| PHYS-003 | P1 | Physics/context | Shared support sampler uses global active player body instead of actor-specific body context | Open |
| PHYS-004 | P2 | Physics validation | Physical-body mass/density/strength fields are not finite-validated | Open |
| PHYS-005 | P1 | Collision solver | Initial-overlap escape bypasses all collision checks for the full requested movement | Open |
| PHYS-006 | P2 | Collision solver | 512-step cap can make actual movement substeps exceed configured maximum | Open |
| PHYS-007 | P1 | Collider lifecycle | Solid collider discovery runs once at initialization; no incremental solid registration API is exposed | Open |
| WORLD-001 | P1 | One World spatial queries | Instanced physical entities are excluded from finite-radius world-space queries | Open |
| MOD-001 | P1 | Modular assets | GLB loader/sockets do not provide architectural construction or One World physical registration | Open |
| MOD-002 | P2 | Modular assets | GLB normalization mixes world-space AABB centre with local root position | Open |
| ID-003 | P2 | World identity | Automatic parent inference requires a directly registered Object3D parent | Open |
| ID-004 | P2 | World identity | Physical/vehicle registration can fall back to ephemeral Object3D UUIDs | Open |
| SITE-001 | P1 | Landing site | Landing apron/deck/pads are not explicitly registered as walkable surfaces | Open |
| SITE-002 | P1 | Orbital facilities | Last Stop diner and dock-scene roots lack independent One World identities | Open |
| SITE-003 | P1 | Luna | Rendered Moon terrain mesh is not explicitly marked as a physical/support surface | Open |
| SITE-004 | P1 | Polar facilities | Observatory deck and south-pole saloon floor lack explicit One World/support registration | Open |
| SITE-005 | P2 | Location identity | South-pole site alternates between Last Chance Saloon and Lemmy's Ranch identity | Open |
| RANCH-001 | P2 | Ranch identity | Cultivation plots have stable IDs but no logical parent ranch entity | Open |
| MINE-001 | P1 | Mining physics | Voxel mining chunks are not registered as One World physical/collision entities | Open |
| MINE-002 | P1 | Luna mining | Mine-field boulders have no explicit solid collision roles | Open |
| MINE-003 | P2 | Mining lifecycle | Voxel chunk rebuild/clear leaks per-chunk materials | Open |
| BIO-001 | P1 | Fauna physics | Fauna are registered actors but have no solid actor collision proxies | Open |
| BIO-002 | P1 | Flora physics | Vegetation has no explicit blocking/non-blocking collision policy | Open |
| BIO-003 | P2 | Fauna lifecycle | Initial fauna use unretained UUIDs, so clear/rebuild leaves orphan One World records | Open |
| BLDG-001 | P1 | Buildings | Moon Man's Rx and Sancho's Armory are incomplete billboard/block structures with key features explicitly absent | Open |
| BLDG-002 | P1 | Buildings/site | Whizz's Dance House lacks doors/windows and requires parcel/railway corridor redesign | Open |
| BLDG-003 | P1 | Procedural settlements | Instanced settlement blocks lack per-instance logical identities and physical building behavior | Open |
| BLDG-004 | P1 | Building physics | Settlement helper infers collision from primitive height thresholds rather than semantic roles | Open |
| BLDG-005 | P1 | Building catalogue | Current settlement buildingSpecs array is empty; no generic building definitions are instantiated | Open |
| ID-001 | P1 | World identity | Several named place/district roots lack explicit stable One World identity | Open |
| ID-002 | P1 | World identity | Railway station depot/specialization buildings lack individual entity identities | Open |
| TRANS-003 | P1 | Transport integration | Railway launch cradle callback is not supplied by the v0.6.177 initializer | Open |
| TRANS-004 | P1 | Railway station buildings | Station depot/specialization meshes lack explicit solid collision roles | Open |
| TRANS-005 | P1 | Maritime/bridges | Vessel passage has no swept-hull collision/trajectory validation | Open |
| LIFE-001 | P2 | Lifecycle | Frontier disposal silently suppresses One World entity-removal errors | Open |
| LIFE-002 | P1 | Lifecycle | Async initialization may continue after destroy during awaited DEM setup | Open |
| LIFE-003 | P2 | Lifecycle | UTC time-client timer/fetch loop is not stopped by runtime destroy | Open |
| LIFE-004 | P1 | Lifecycle | One World removal does not cascade through registered child entities | Open |
| LIFE-005 | P2 | Lifecycle | Runtime destroy is not explicitly idempotent | Open |
| LIFE-006 | P2 | Lifecycle | Initialization failure does not roll back partially allocated resources | Open |
| TOWN-001 | P1 | Town | Main promenade generation loop is disabled in v0.6.177 source | Open |
| TOWN-002 | P1 | Town/physics | Street and curb meshes are visual-only and do not match terrain support height | Open |
| NAV-001 | P1 | Navigation | Route planning exists; safe player route execution is not established | Open |
| NAV-002 | P1 | Navigation/physics | Route obstacle checks are centreline rays, not swept player-capsule clearance | Open |
| NAV-003 | P2 | Navigation | Route deviation uses hard-coded 330 m / 48 m body radii | Open |
| NAV-004 | P2 | Navigation | Off-route deviation measures nearest sampled point, not route segment | Open |
| GEO-001 | P2 | Geography/identity | Public body ID `luna` differs from internal region-ID prefix `moon` | Open |
| GEO-002 | P1 | Geography/identity | Dateline directions can resolve to longitude region band 11 or 00 | Open |
| GEO-003 | P1 | Geography/identity | Polar region IDs can depend on undefined longitude despite coordinate API canonicalizing it | Open |
| GEO-004 | P1 | Geography architecture | Body resolution is hard-coded to Haven and Luna rather than a generic body registry | Open |
| TERRAIN-001 | P1 | Terrain | DEM sampling is nearest-neighbour with binary land mask | Open |
| TERRAIN-002 | P1 | Terrain/rendering | Render mesh under-samples the analytic terrain used for support and placement | Open |
| TERRAIN-003 | P2 | Terrain | Equirectangular DEM sampling clamps rather than wraps/interpolates at the longitude seam | Open |
| ASTRO-001 | P1 | Orbital system | Asteroid belt remains at initial planetCenter instead of following Haven's orbital frame | Open |
| ASTRO-002 | P2 | Orbital system | Haven range HUD measures from initial static planetCenter after orbital movement | Open |
| ASTRO-003 | P1 | Asteroid lifecycle | Mining damage changes instance scale/alive state without updating/removing One World mass record | Open |
| ASTRO-004 | P2 | Celestial identity | Star and orbital-frame hierarchy lacks stable One World celestial IDs/relationships | Open |
| ASTRO-005 | P1 | Orbital simulation | Solar Commons orbit uses local frame delta instead of authoritative world time | Open |
| ASTRO-006 | P2 | Orbital navigation | returnHome resets ship/camera to fixed world coordinates after Haven's orbital frame moves | Open |
| ASTRO-007 | P1 | Orbital physics | Landed ship remains in fixed world coordinates instead of following the rotating/orbiting body | Open |
| SHIP-001 | P1 | Spacecraft physics | Space RV has vehicle identity but no persistent hull collider or walkable boarding ramp | Open |
| SPAT-001 | P1 | Survey | Existing inspector is registered-inventory/AABB-oriented and does not provide complete survey/mesh-level validation | Open |
| SPAT-002 | P2 | Survey/identity | Unresolved logical roots fall back to ephemeral Three.js UUIDs without a stable-ID distinction | Open |
| TEST-001 | P1 | Tests | Coordinate/navigation tests target v0.6.163/v0.6.173, not the current v0.6.177 implementation | Open |
| TEST-002 | P1 | Tests | Transportation acceptance helpers do not prove actual player traversal or swept vessel clearance | Open |
| TEST-003 | P1 | Tests | No automated current-release One World/physics/collision/support integration tests | Open |
| TEST-004 | P2 | Simulation | Fixed-step scheduler is not wired into live movement/transport/collision updates | Open |
| TRANS-001 | P0/P1* | Transport | Prior v0.6.174 live report found railway/spaceport broad-phase overlaps | Open; current release recheck required |
| TRANS-002 | P1 | Transport/town | Prior v0.6.174 live report found settlement/railway broad-phase overlaps involving Dance House | Open; current release recheck required |

* Priority retained from the existing findings register; final severity must be reassessed after current-release live and geometric verification.

## 8. Remaining audit work — not yet completed

The next source-audit passes must cover:

1. **World registry call graph:** every registration/removal caller, identity stability, parent relationships, instance IDs, persistence semantics, error handling and object ownership.
2. **Collision implementation:** full OBB narrow phase, sweep/slide/step behavior, cache invalidation, collider ancestry, invisible/transparent meshes, moving geometry and performance.
3. **Support implementation:** raycast filters, slope/range thresholds, terrain fallback, moving support frames, stairs/ramps and station/train interiors.
4. **Modular models:** schema validation, loader/fallback, sockets, attachment transform semantics, async races, disposal and instance cleanup.
5. **Planet/terrain:** body frames, radius/scale, terrain profile, DEM blending, region grid, poles/dateline, hydrology and terrain collision.
6. **All physical locations:** landing site, central settlement, every town feature, ranch, polar destinations, L'Astrolabe, Quai de Haven, maritime vessels, orbital station, Solar Commons, Last Stop, Luna and remote facilities.
7. **Transportation:** railway geometry, stations, train cars, bridges, vessel clearance, boarding, moving walkable supports, spaceport access and route conflicts.
8. **Player and agent control:** avatar root, walking, gravity, input mapping, command lease/arbitration, vehicle occupancy, camera modes, route-following feasibility and safe interruption.
9. **Initialization/lifecycle:** construction order, repeated initialization, destroy/cleanup, async Three.js loading, timers/listeners, world registry teardown and stale entity handling.
10. **Public API and agent interfaces:** all methods, schemas, permissions, state mutation, local persistence, shared synchronization limitations and error contracts.
11. **Tests and workflows:** full test run, exact coverage-to-source mapping, CI workflows, SpaceTool capture/validation and missing live acceptance.

Each section will be marked complete only after implementation, call sites and tests/docs are traced. The final audit will include a dependency map and recommended implementation order.

## 9. Immediate engineering recommendation

Do not begin with visual asset replacement. First specify a construction/registration contract that integrates:
- stable logical identity;
- body/region/district/parcel placement;
- explicit render hierarchy;
- explicit collision proxies and walkable surfaces;
- door/opening state and interaction anchors;
- One World registration and parent relationships;
- atomic teardown and rebuild;
- survey metadata and acceptance hooks.

Then build one representative building as a vertical slice and validate it in the live game. Only after that pipeline works should the complete town, railway and spaceport be migrated to the new coordinated layout.

---

## Appendix — Source and report references

- [v0.6.177 source](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js)
- [Testing contract](https://github.com/komfypools/KPR_Frontier/blob/main/TESTING.md)
- [Physical-world findings register](https://github.com/komfypools/KPR_Frontier/blob/main/docs/PHYSICAL_WORLD_FINDINGS_REGISTER.md)
- [Physical-world audit v0.6.159](https://github.com/komfypools/KPR_Frontier/blob/main/docs/PHYSICAL_WORLD_AUDIT_v0.6.159.md)
- [Physical-world inspection v0.6.173](https://github.com/komfypools/KPR_Frontier/blob/main/docs/audits/PHYSICAL_WORLD_INSPECTION_v0.6.173.md)
- [Haven live spatial audit v0.6.174](https://github.com/komfypools/KPR_Frontier/blob/main/docs/audits/HAVEN_LIVE_SPATIAL_AUDIT_2026-12-11.md)
- [SpaceTool report intelligence audit](https://github.com/komfypools/KPR_Frontier/blob/main/docs/audits/SPACETOOL_REPORT_INTELLIGENCE_AUDIT_2026-12-11.md)
