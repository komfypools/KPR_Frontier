# KEPLER REACH World Runtime Gap Matrix — 2026-12-13

**Project:** KEPLER REACH / Haven Equatorial Frontier  
**Repository:** `komfypools/KPR_Frontier`  
**Branch:** `main`  
**Audit status:** Historical M1 source audit (M1 accepted 2026-12-13); M3 browser-runtime integration accepted 2026-12-16  
**Runtime baseline:** `v-0-6-XXX/KEPLER-REACH_v0.6.192.js`  
**Runtime source blob:** `4bdcd357e43fd6810c3ec2fb51025d13e4b51e6d`  
**Package version at original audit:** `0.6.192`  
**Current approved package baseline:** `0.6.195` (locked)  
**M3 browser candidate:** `0.6.196` (tested; not promoted to the room's saved External Javascript URL)  
**Main commit at original audit:** `c8bde63280a264ea5c5355fe46197c2611a3e73c`


## 1.1 Historical source revalidation — v0.6.192

At the time of the original M1 audit, the main release was v0.6.192, source blob `4bdcd357e43fd6810c3ec2fb51025d13e4b51e6d`. Targeted source comparison against v0.6.191 confirms the following audited ranges are byte-for-byte unchanged: One World identity/transform and registry functions (lines 390–710), collider discovery (4060–4130), actor physics/support query (4430–4610), cleanup/removal subsystems (6730–7310), support registration (11840–11980), and the related lifecycle/render integration range (15200–15490). This preserves the source-grounded findings for those specific ranges.

The spatial-inspection implementation, Surveyor UI and public API ranges changed in v0.6.192. Those sections were separately reviewed at their current entry points and exercised in the live browser workflow. The current-release browser run and live inventory artifact are recorded in §5.1; this is current-release evidence, not proof of full render-scene or mesh-level correctness.

**Verification evidence (separate from M1 acceptance):** static release verification PASS on run [#870](https://github.com/komfypools/KPR_Frontier/actions/runs/49114205913); SpaceTool report validation PASS on run [#293](https://github.com/komfypools/KPR_Frontier/actions/runs/49112222707); Surveyor live browser acceptance PASS on run [#45](https://github.com/komfypools/KPR_Frontier/actions/runs/49112222697). The v0.6.192 spatial inventory was captured and independently parsed; details, SHA-256 and coverage limits are recorded in §5.1. M1 was accepted by the architecture owner on 2026-12-13. The source findings below remain historical M1 evidence; later M3 runtime integration is recorded in §9.

## 1. Executive assessment

The current release has a useful One World registry and a stable internal `WorldService` facade. It also has shared gravity, actor-physics, collision, support, navigation, Surveyor and spatial-inspection systems.

The current release does **not yet demonstrate the complete WorldFeature architecture** described in the approved contract. In particular, the current source does not expose one transactional feature-construction boundary that validates a canonical definition, reserves immutable identity, validates logical parentage, creates render and physical roles, verifies all runtime registrations, and rolls everything back on failure.

The principal architecture risks to resolve before runtime implementation are:

1. Identity and parent relationships are stored but not enforced as a whole-world graph.
2. Generic transforms are primarily Three.js world/local transforms, not a durable body-local/ENU feature-placement contract.
3. Semantic physical tags and actual collision/support registration are separate mechanisms.
4. Terrain support selection uses a global active-surface context rather than an explicit actor body context.
5. World-entity removal performs selected registry cleanup but is not a complete owned-resource teardown transaction.
6. Existing architecture/schema tests establish document and schema shape, not semantic catalog validity or runtime integration.

This is a source inspection, not a live gameplay acceptance report. No runtime code or world structures were changed for this audit.

## 2. Baseline alignment

The repository's architecture and evidence documents were written against different runtime releases:

| Artifact | Declared baseline | Interpretation |
|---|---|---|
| Unified World Architecture contract | v0.6.177 | Architecture direction and earlier source/API baseline |
| Haven Surveyor specification | v0.6.177 | Surveyor design and early implementation baseline |
| Built-environment register | v0.6.179 | Existing environment source inventory |
| Built-environment redesign brief | v0.6.179 | Six-view survey/design baseline |
| Current package and release file | v0.6.192 | Current source target for M1 |

Current source file: [KEPLER-REACH v0.6.192](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js).

The six-view spatial campaign is valuable preserved evidence, but its reports target earlier runtime releases. A fresh live capture on v0.6.192 is required before describing the current runtime's counts or live behavior as accepted.

## 3. Runtime responsibility matrix

| Responsibility | Current implementation evidence | Gap / risk | M1 disposition |
|---|---|---|---|
| Sole world registry | `worldEntities` Map and `worldObjectIds` WeakMap; internal `WorldService` facade | Good foundation; no separate registry should be added | KEEP / MAP |
| Stable identity | `registerWorldEntity` accepts `profile.id`, but falls back to `object.name` or `object.uuid` | Runtime fallback may be mutable or session-specific; no catalog-wide immutable-ID validation | GAP |
| Parent graph | `parentId` is stored; `syncWorldEntity` may infer a parent from the immediate Object3D parent | No verified parent-existence, cycle, root-kind or reparent transaction validation | GAP |
| Transform model | `syncWorldEntity` stores world transforms for ordinary Object3D entities and parent-local positions for instances | Not a durable canonical body-local/ENU feature transform contract | GAP |
| Coordinate services | Public geography API exposes Haven coordinate model and geographic lookup | Geography exists separately; generic feature persistence/transform adapter is not evidenced | PARTIAL |
| Gravity | Gravity fields are queried by world position and transformed field roots | Actor body identity is not an explicit parameter to the gravity-field query contract | PARTIAL / VERIFY |
| Terrain support | Shared support query samples terrain and registered walkable surfaces | Terrain root/profile are selected using global `activeSurfaceBody`; actor-specific body context is not passed into this selection | HIGH-PRIORITY GAP |
| Collision registration | Scene traversal builds the shared solid-collider set from `krSolidCollider` and `krSolidRoot` metadata | Not atomic with One World entity creation; semantic registration alone does not put an object into the collider set | GAP |
| Support registration | `registerWalkableSurface` adds to `walkableSurfaces` and registers a One World entity | Separate direct registration path; no unified feature-role transaction | GAP |
| Physical-role parity | Runtime diagnostics compare tagged entities with collider/support arrays | Diagnostics are useful, but parity does not prove per-instance physical correctness or complete mesh behavior | PARTIAL |
| Spatial query | World-space entity queries and physical interaction categories share the world registry | Parent-local instance query behavior and body/frame semantics need explicit contract tests | PARTIAL |
| Lifecycle removal | `removeWorldEntity` removes selected registry, collider, support, body, gravity and boundary records | It does not itself own full scene detachment, resource disposal, listener/timer cleanup or logical-child policy | GAP |
| Construction transaction | Service-specific construction and cleanup exist in multiple subsystems | No single WorldFeature adapter or general rollback ledger was found in the current release source | GAP |
| Definition validation | JSON schema exists in `docs/schemas/kepler-world-feature-v1.schema.json` | No executable whole-catalog semantic validator is evidenced by the current tools/tests layout | GAP |
| Survey/evidence | Surveyor and spatial-inspection APIs export coordinates, selection, measurements and coverage-limited reports | Current-release browser acceptance and inventory capture pass; canonical feature contract alignment and complete coverage remain future work | PASS — current-release workflow; architecture alignment PARTIAL |
| Performance acceptance | Spatial inspector records mesh/triangle counts and registration counts | No architecture-wide feature performance budget or baseline/after vertical-slice report is evidenced | GAP |

## 4. Source-grounded findings

### 4.1 One World registry is the correct authority

The current source creates:
- `worldEntities` as the authoritative entity Map;
- `worldObjectIds` as an Object3D-to-ID WeakMap;
- `WorldService` as a frozen facade delegating to the existing registry, transform, spatial, gravity and lifecycle functions.

The facade is already the right integration seam in principle. The architecture should extend this seam rather than create a parallel world registry.

**Source:** [Registry and identity](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L390-L446), [WorldService facade](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L1714-L1740).

### 4.2 Identity and parentage are not yet a validated graph

`registerWorldEntity` derives an ID from `profile.id || object.name || object.uuid`. It rejects an ID already owned by a different object and prevents one Object3D from being registered under two live IDs. Those are useful local protections.

However:
- object names can change and UUIDs are runtime-generated;
- the registry accepts `parentId` without checking that the parent exists;
- parent inference occurs only when the immediate render parent has a registered world ID;
- no graph-wide cycle, root, ownership or reparent validation is present in this registration path.

The canonical feature validator must enforce graph semantics before the adapter commits anything.

**Source:** [registerWorldEntity and syncWorldEntity](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L400-L468).

### 4.3 The generic transform API is not the durable feature-placement API

`syncWorldEntity` snapshots ordinary Object3D world position/quaternion/scale and labels the transform as world space. Instanced records with a local position are labelled parent-local. `setWorldEntityTransform` accepts world or local Object3D transforms and normalizes a supplied quaternion.

This is not yet equivalent to the feature contract:
- durable body-local placement is not the generic registry transform;
- immutable survey-origin references for ENU placement are not part of this setter;
- generic transform updates do not validate positive scale;
- the transform API is unavailable for instanced logical records.

The existing geography API should be reused as a conversion dependency, not duplicated.

**Source:** [Entity transform snapshots and setter](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L447-L468), [setWorldEntityTransform](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L632-L657), [public geography API](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L19048-L19055).

### 4.4 Semantic physical registration and solver registration are distinct

`registerPhysicalWorldEntity` derives semantic tags such as `solid`, `collision`, `support` and `walkable`, then delegates to `registerWorldEntity`. It does not itself add an object to the shared `solidColliders` or `walkableSurfaces` collections.

Actual collision discovery is performed by `rebuildSolidColliderCache`, which traverses the scene for `krSolidCollider` and `krSolidRoot` metadata. It then publishes the discovered objects to One World. Support registration has a separate `registerWalkableSurface` function that pushes to the support array and registers an entity.

The current source therefore has multiple related but separate physical-registration paths. The WorldFeature adapter must call the real consumers through one explicit, testable boundary and verify both sides.

**Source:** [Physical entity tagging](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L614-L625), [collider/support discovery and publication](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L4071-L4122), [walkable surface registration](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L11856-L11867).

### 4.5 Actor support still depends on global active-surface state

`ActorPhysicsService.observe` delegates to the shared world actor-physics evaluator. The evaluator derives actor position and orientation, queries gravity at that world position, then calls `sampleFootSupport`.

The terrain support query chooses `planetWorld` or `moonWorld`, the radius and terrain profile from the global `activeSurfaceBody`. That means the generic actor support path does not yet select the terrain body from an explicit actor body-context value. Existing tests temporarily switch the global context when probing one body, which is evidence of the current coupling rather than a completed multi-body actor contract.

This is a core world-system concern. It should be solved at the actor/body-context boundary, not by modifying legacy railway or structure code.

**Source:** [Actor physics evaluation](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L547-L612), [ActorSupportQueryService](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L4445-L4587), [temporary Haven surface-context setup in acceptance probe](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L2893-L2919).

### 4.6 Entity removal is not a complete feature teardown

`removeWorldEntity` clears the entity identity mappings, removes matching collider/support entries, removes the physical-body record and handles gravity-field/world-boundary bookkeeping. This is useful registry cleanup.

It does not, by itself, implement the architecture contract's full lifecycle transaction:
- it does not detach the render Object3D from its scene parent;
- it does not dispose owned geometry/material/GPU resources;
- it does not remove feature-owned event listeners or timers;
- it does not apply an explicit logical-child policy such as cascade/reject/reparent;
- it does not prove cleanup of every feature-owned navigation or interaction reference.

Those responsibilities may be handled by individual subsystem owners today. M4 must inventory them and define one reverse-dependency cleanup ledger without bypassing existing owners.

**Source:** [removeWorldEntity](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L673-L701).

### 4.7 Existing validation tests are a contract smoke test, not a semantic validator

The current `tests/unified-world-architecture.test.cjs` verifies that the architecture document contains key decisions and that the schema requires selected fields. It does not load a catalog of feature definitions or validate:
- globally duplicate IDs;
- missing parents or parent cycles;
- normalized quaternion values;
- finite transforms and positive scales;
- ordered bounds;
- owner references and component-ID uniqueness;
- deterministic IDs or whole-catalog consistency.

The repository's `tools/` folder currently contains SpaceTool tooling, and `package.json` exposes the Node test runner and SpaceTool scripts. A dedicated world-feature semantic validator is therefore a planned M2 deliverable, not an existing capability established by this test.

**Source:** [Architecture contract test](../../tests/unified-world-architecture.test.cjs), [feature schema](../schemas/kepler-world-feature-v1.schema.json), [package scripts](../../package.json).

### 4.8 Surveyor and spatial inspection are useful but must keep their evidence limits

The current release exposes public geography, navigation and spatial-inspection APIs. Surveyor supports coordinate navigation, object selection, two-point measurement, field notes and JSON export. Spatial inspection distinguishes active registered entities, supplemental collider/support objects and a separate scene-mesh inventory.

The report itself states that unregistered scene objects are outside its registered-object inspection scope, that AABB intersections are broad-phase findings, and that mesh inventory does not perform triangle-level intersection testing. These safeguards must remain intact.

The six-view campaign reports are earlier-release evidence. A fresh capture on v0.6.192 is still required to establish the current live inventory and runtime behavior.

**Source:** [Surveyor UI and controls](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L17194-L17663), [spatial report construction and coverage limitations](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L17071-L17179), [public spatial-inspection API](../../v-0-6-XXX/KEPLER-REACH_v0.6.192.js#L19096).

## 5. Inventory-count reconciliation status

**Status: NOT COMPLETE for the current v0.6.192 live runtime.**

The earlier six-view campaign and audit contain separate measures for:
- active One World entity records;
- inspected registered-object records;
- registered collider and walkable-surface entries;
- instanced physical records;
- scene Mesh objects and their geometry totals.

Those measures must not be treated as interchangeable. The earlier report's `activeWorldEntities` and `inspected` fields were captured on an earlier runtime baseline. The v0.6.192 inspector source now includes explicit inventory-reconciliation counters and separately reports scene-mesh inventory, but no v0.6.192 live capture has been accepted in this audit.

**Required M1 action:** capture the current release, preserve the raw JSON, and reconcile each count from the report's own inclusion/exclusion and duplicate/invalid-instance accounting fields. Do not infer a count by subtracting two fields unless their definitions and populations are proven identical.

Reference: [2026-12-12 live spatial audit](../audits/HAVEN_LIVE_SPATIAL_AUDIT_2026-12-12.md).


## 5.1 Current-release live inventory capture — PASS (v0.6.192)

**Evidence class:** headless browser integration against the live CyTube room, followed by independent JSON parsing.  
**Browser run:** [Surveyor acceptance #45](https://github.com/komfypools/KPR_Frontier/actions/runs/49112222697) — PASS.  
**Artifact:** [surveyor-browser-acceptance-49112222697.zip](https://github.com/komfypools/KPR_Frontier/actions/runs/49112222697/artifacts/16675756921) (retained through 2027-01-12).  
**Raw spatial JSON:** `haven-spatial-inspection.json`, 7,734,603 bytes, SHA-256 `22327974e1e5bc0a120f8a5a15fe71e46a27928fa12c62e7bc5e267dc473648b`.  
**Runtime:** v0.6.192; browser report status PASS; spatial audit status `ISSUES_FOUND` (audit findings are not a browser-test failure).

### Reconciled registered inventory

| Measure | Captured value | Interpretation |
|---|---:|---|
| Active One World entity records | 1,790 | Runtime active-entity population |
| Inspected registered entries | 1,785 | Five active records were non-Object3D and excluded with an explicit accounting reason |
| Active-record missing objects / invalid instances / invalid bounds / inspection errors | 0 / 0 / 0 / 0 | No such rejected candidates in this capture |
| Supplemental collider/support candidates | 898 | All 898 were duplicate object references already claimed through active entities; zero supplemental-only entries |
| Inventory accounting | COMPLETE | Both populations' candidate totals reconcile to included plus classified exclusions |
| Instanced physical entries | 520 | Expanded from one InstancedMesh parent |
| Scene Mesh objects | 4,968 | 4,964 visible, 4 hidden; inventory not truncated |
| Scene geometry | 304,254 vertices / 334,530 triangles | Descriptive geometry counts, not collision proof |
| Mesh objects with a direct stable world ID | 913 | Other mesh children may inherit logical identity through registered ancestors; this is not a count of missing logical entities |

### Findings and coverage limits

- The audit produced **113 `RAILWAY_SPACEPORT_OVERLAP` error-severity findings** and **917 `UNCLASSIFIED_ENTITY` informational findings**. The overlap candidates involve bridge/station/support entries around Haven water-rail bridge segments 73–82 and the Astrolabe spaceport, its deck and associated collider objects. These are AABB broad-phase candidates only; they do not establish mesh penetration or prove that the legacy structures are incorrectly placed. Preserve them for architecture/geometry review; do not modify the live structures during M1.
- The 917 informational entries are predominantly support surfaces, asteroids, plants, NPCs/fauna and other entity kinds outside the inspector's three named groups (railway, spaceport, settlement). The current classifier is not a complete world taxonomy. `settlement: 0` and `buildings: 0` must not be interpreted as proof that no settlement/building content exists.
- The report declares `coverage.complete: false`, `registeredInventoryOnly: true`, and `meshLevelConfirmation: false`. The 4,968-mesh traversal is a separate descriptive inventory; it does not upgrade the registered-object inspection into full logical/physical coverage or triangle-level collision validation.
- The 898 supplemental collider/support candidates being duplicates is a reconciliation result, not missing data: these object references were already present among the active-entity objects. Their direct solver membership remains separately represented by collision/support counts.

**M1 inventory task:** PASS — current-release report captured, parsed, and count populations reconciled.  
**M1 complete acceptance:** still BLOCKED by the outstanding exhaustive resource-ownership/failure-path audit and architecture-owner review. The report's `ISSUES_FOUND` status is preserved as evidence, not suppressed.

## 6. Recommended adapter boundary

The intended boundary remains one internal `WorldFeature` service that composes existing owners rather than replacing them.

Proposed responsibility split:
- **Definition validator:** schema and whole-catalog semantics; no Three.js allocation.
- **Identity/graph coordinator:** reserves a stable ID and validates parent/body/frame references before construction.
- **Placement adapter:** converts durable body-local or survey-origin ENU definitions into current runtime transforms.
- **Render owner:** creates and disposes render resources.
- **Physical-role owner:** registers/removes collision, support, navigation and interaction roles in their actual consumers.
- **One World publisher:** creates/updates/removes the logical entity through the existing WorldService facade.
- **Transaction coordinator:** records completed stages and rolls them back in reverse order if any required postcondition fails.

This is a proposed decomposition for review, not a claim that these modules already exist. Exact internal function calls must be selected only after the remaining M1 call-site audit is complete.


## 6.1 Resource ownership and cleanup trace — partial M1 source audit

The v0.6.192 source shows several subsystem-specific cleanup owners, but not one complete feature-owned transaction:

- **One World registry:** removeWorldEntity (lines 673–701) clears registry identity and selected collider/support/body/gravity/boundary records. It does not detach the render object, dispose its geometry/material, or remove arbitrary feature listeners/timers.
- **Haven Frontier package:** the package owns an entity list, root, disposable geometry collection and material collection. Its dispose() removes its registered entities, detaches the root and disposes collected/render-tree resources; its construction catch path invokes dispose() for partial-build rollback (lines 15158–15190). This is a useful local pattern, not yet a generic WorldFeature transaction.
- **Modular models:** disposeModularModelObject detaches an instance, disposes geometry/material resources and removes the instance from its owner set (lines 6739–6748). Runtime destruction also drains remaining instances and clears the loader registry (approximately lines 19200–19217).
- **Runtime listeners:** listener cleanup closures are accumulated in the runtime cleanup collection, including keyboard/blur handlers (around line 6588), renderer pointer handlers (around line 15328), resize (around line 15435), and Surveyor pointer-lock/panel handlers (around line 17663). destroy() invokes the cleanup collection (around line 19166).
- **Timers and transient resources:** local owners clear their own timeouts (for example stop() around line 1360, UI hint/status timers around lines 5096 and 5612, and dig hold timer around lines 5945–5954). Voxel chunk replacement and clearing dispose chunk geometry (around lines 3288 and 3457); temporary equipment beams dispose their attached geometry/material when expired (around lines 6478–6497).
- **Runtime-wide destroy:** cancels camera navigation and the animation frame, invokes listener cleanup, disposes the Frontier package and renderer, removes UI elements, drains modular models, traverses the scene to dispose geometry/material resources, removes the root and deletes window.KeplerReach (lines 19160–19229).

**Remaining uncertainty:** this is a targeted ownership trace, not an exhaustive allocation-to-owner ledger. Shared geometry/material ownership, all timers and asynchronous loads, cross-subsystem registry cleanup, navigation/interaction references and every construction failure path still need a complete inventory and deterministic failure-injection tests. M1 remains IN PROGRESS.


### Mechanical resource-site census — v0.6.192

A line-level regex scan of the 19,252-line v0.6.192 source blob (`4bdcd357e43fd6810c3ec2fb51025d13e4b51e6d`) found these candidate source lines:

| Candidate site | Matching lines |
|---|---:|
| Three.js geometry constructors | 309 |
| Three.js material constructors | 119 |
| Three.js scene-object constructors | 397 |
| DOM/event listener registrations | 86 |
| Timeout/interval/animation-frame calls | 12 |
| Explicit `.dispose()` calls | 27 |
| Loader/fetch-related references | 7 |

These are lexical line counts, not unique object counts or proof of a leak. Some lines contain multiple allocations; some allocations are indirect or factory-created; disposal may be delegated to a parent owner. The scan is useful as a review index, not as an exhaustive ownership ledger. In particular, the disparity between candidate allocation lines and explicit dispose-call lines must not be interpreted as a leak count without tracing shared ownership and lifecycle scopes.

High-priority manual trace targets include scene construction and reusable geometry/material factories, player/avatar and equipment construction, fauna/flora packages, Haven Frontier package creation/rollback, voxel chunk replacement, modular-model loading, Surveyor/route panel listeners, renderer/input listeners, recurring sync timers, and asynchronous GLTF imports. Failure injection is still needed to verify partial initialization and late async completion after teardown.


## 6.2 Confirmed lifecycle cleanup gaps — M1 source audit

Targeted v0.6.192 review found two concrete runtime-destroy cleanup omissions. These are source-confirmed gaps, not inferred leaks:

1. **Public time-authority client is not stopped by runtime destruction.** `HavenTimeAuthorityClient` owns a recurring `setTimeout` loop (lines 1430–1455) and exposes `stop()`, but `destroy()` does not call it (lines 19160–19229). The client is started automatically at the end of the runtime (line 19243). Unless stopped, the periodic HTTPS synchronization can continue after the game runtime is destroyed, retaining service state and performing background network activity. An in-flight fetch is not currently abortable. Proposed fix at the approved lifecycle milestone: stop the client as part of idempotent runtime teardown and consider an AbortController/generation guard so late completion cannot schedule work after destruction.
2. **Mobile layout listeners are not removed by runtime destruction.** Anonymous `window` listeners for `orientationchange` and `resize` are installed at lines 6015–6016. Unlike the keyboard/blur listeners (cleanup around 6579), renderer resize listener (around 15434), and Surveyor pointer-lock/panel listeners (around 17662), these two registrations have no corresponding cleanup closure. The orientation handler also schedules a delayed layout callback. Proposed fix: retain named handler references, remove both listeners in the runtime cleanup collection, and cancel any pending layout timeout.

Positive ownership patterns confirmed in the same source:
- `HavenEquatorialFrontier.dispose()` is idempotent, removes its registered entities and root, and disposes tracked plus root-traversed geometry/material resources; its construction catch path invokes rollback (around lines 15158–15190).
- `loadModularModel()` disposes a loaded GLTF scene when destruction occurs during asynchronous loading or normalization/attachment fails (around lines 6750–6795).
- Keyboard/blur, renderer pointer, renderer resize, and Surveyor pointer-lock/panel listeners have explicit cleanup closures.
- Runtime destroy cancels camera navigation and the animation frame, runs registered cleanup closures, disposes major feature owners and the renderer, drains modular models and traverses remaining scene resources.

**Disposition:** keep both confirmed gaps in the M1 source/API gap register. Do not patch runtime v0.6.192 during the read-only M1 audit. Convert them into required lifecycle acceptance tests and teardown fixes under the approved transactional lifecycle milestone; verify repeated create/destroy, in-flight time-sync completion, orientation/resize after destroy, and remount without accumulating handlers.


## 6.3 Identity, frames and actor-context seams — v0.6.192

### Identity and parentage

- `registerWorldEntity()` is the central registry insertion path (lines 400–450). It enforces non-empty IDs and rejects an ID already owned by a different object. It records `kind`, `representation`, `owner`, `persistence`, `instanceId`, `localPosition`, `spatialRoot`, `spatialOffset`, `parentId`, tags, state and metadata. `worldObjectIds` is a WeakMap from registered Object3D roots to IDs.
- `syncWorldEntity()` derives a registered object's world transform and can infer `parentId` only when its immediate render parent is itself in `worldObjectIds` (approximately lines 450–480). Logical parentage is therefore not guaranteed by arbitrary render nesting.
- The registry accepts `parentId` as supplied metadata but does not validate that the parent exists, belongs to the same body, or that the logical parent graph is acyclic. Duplicate IDs are guarded; dangling/cyclic parent semantics are not. These belong in the M2 whole-catalog semantic validator and M3 adapter.
- `removeWorldEntity()` clears registry identity and selected physical collections (lines 673–701), but it does not own arbitrary render-object detachment, geometry/material disposal, feature listeners or timers. Feature lifecycle must remain a separate transaction.

### Coordinate and transform boundaries

- `HavenCoordinateModel` (lines 936–1013) defines body-local spherical direction with +Y north, +X prime meridian and +Z east, geocentric latitude and east-positive longitude. It provides direction/lat-lon conversion, spherical surface distance, bearing and destination-point math.
- `getGeographicPositionAt()` (lines 16924–16951) transforms a world point through the selected body's root into body-local coordinates, derives geocentric lat/lon, and measures altitude above the deterministic terrain sample. `getCurrentGeographicPosition()` selects a body using the player surface-body state or nearest body centre (lines 16953–16966).
- `setWorldEntityTransform()` (lines 637–665) supports local or world position/quaternion/rotation/scale for non-instanced Object3D entities. It explicitly rejects `instanceId !== null`. `syncWorldEntity()` records instanced entity `localPosition` as `parent-local` (lines 450–480), but the generic transform setter does not update instance matrices.
- No canonical persisted ENU origin/version or general body-local/ENU/object-local frame adapter is exposed by these paths. The current geographic model is a coordinate conversion utility, not a durable feature-placement frame contract. M2/M3 must define explicit frame identifiers, immutable origin metadata, units and conversions before persistent parcel placement.

### Physics and body context

- `registerPhysicalWorldEntity()` maps role flags/kinds to shared physical tags and then reuses `registerWorldEntity()` (lines 614–635). `registerWalkableSurface()` adds the mesh to the shared walkable collection and reuses the existing World identity where available (lines 11868–11882).
- `PhysicalActorMovementService.resolveStep()` queries gravity at the actor's world-space start position and derives actor up from that field (around lines 4615 onward).
- **Body-context risk requiring a multi-body fixture:** `ActorSupportQueryService.sampleSurface()` selects the terrain root/profile using the global `activeSurfaceBody` (around lines 4470–4510), rather than an explicit actor/body context passed into the support query. A non-player actor, or an actor on a body different from the active player surface, may therefore receive terrain support from the wrong body even though gravity is position-queried. Do not label this a confirmed runtime failure until a two-body actor test reproduces it; the adapter contract must make body context explicit.
- `sampleFootSupport()` raycasts the shared `walkableSurfaces` collection, refreshes each support's parent transform chain, applies slope/rise/drop limits and falls back to terrain sampling (lines 4512–4605). Support ownership is shared, but actor/body filtering is not explicit in this function signature.

**M1 disposition:** identity, transform, coordinate and physical-registration seams are mapped. Parent graph validation, persistent ENU/frame semantics, generic instanced-transform mutation and explicit actor/body support context remain gaps with specific M2/M3/M5 verification requirements. No runtime behavior was changed.


## 6.4 Subsystem resource-owner map — v0.6.192

| Subsystem / resource | Current owner and cleanup path | Remaining verification |
|---|---|---|
| Voxel chunk meshes | `rebuildChunkMesh()` removes the previous mesh and disposes its geometry; `clearVoxelWorldContents()` removes chunk meshes and disposes geometry before clearing the chunk map (around lines 3285–3460) | Verify material ownership, repeated rebuild/clear and failure during mesh creation |
| Temporary explorer equipment beams/sparks/flashes | Per-frame expiry path removes each object, traverses descendants and disposes geometry/materials before removing the beam record (around lines 6460–6500) | Verify every child resource and interrupted teardown while effects are active |
| Modular GLTF models and workshop instances | `disposeModularModelObject()` detaches and traverses geometry/materials; `loadModularModel()` disposes partially loaded/normalized scenes on failure or late completion after destroy; workshop disposal delegates to this owner (around lines 6734–6795 and 10824) | Verify shared-resource aliasing, repeated removal, async import/load race and fallback failure injection |
| Haven Frontier content package | Package owns entities, root, geometry/material sets; idempotent `dispose()` removes registered entities and root, then disposes owned/traversed resources; construction catch invokes rollback (around lines 15158–15190) | Verify every failure point and parity across all feature registries |
| Player name-tag sprite | `setPlayerNameTag()` detaches the old sprite and disposes its canvas texture and material before replacement (around lines 16554–16565) | Verify repeated label updates and destroy during replacement |
| Runtime scene resources | `destroy()` cancels the animation frame, executes registered cleanup closures, disposes renderer, drains modular models and traverses the remaining scene to dispose geometry/material resources (around lines 19160–19229) | Scene traversal is a final sweep, not a substitute for explicit feature ownership or cleanup of non-scene resources |
| DOM/global listeners | Keyboard/blur, renderer pointer/resize and Surveyor pointer-lock/panel listeners are registered in cleanup closures; mobile orientationchange and mobile resize listeners are not (around lines 6574–6588, 15324–15340, 15429–15440, 17468–17665, and 6015–6016) | Remove missing mobile listeners and test remount without listener accumulation |
| Timers / network sync | UI hint/status timers replace their previous timeout; dig-hold timer clears on release; blob URLs are revoked after download. `HavenTimeAuthorityClient` runs a repeating 15-minute timeout and is not stopped by runtime destroy (around lines 1430–1455 and 19243) | Stop service on destroy; consider aborting in-flight fetch; audit the delayed habitat-gate callback and all transient timers |

**Assessment:** ownership is distributed among subsystem-specific disposers plus a runtime-wide scene sweep. The source has several good local patterns, but no single feature-owned resource ledger covers render objects, GPU resources, physical registrations, DOM listeners, timers and async work together. M1 records this architecture gap; M4 must implement and failure-test the transactional owner boundary.


## 6.5 Gravity, boundaries, navigation and interaction adapters — v0.6.192

- **Gravity query:** `queryGravityField(worldPosition)` transforms the query into each registered field root's local frame, evaluates box/radial influence, and selects by priority (around lines 794–835). `registerGravityField()` publishes the field through the One World registry with a spatial root/offset and metadata. This is a world-position query, not an explicit actor/body-context contract; body context remains implicit in the field definitions and actor support path.
- **Physical-body ledger:** `PhysicalBodyRegistryService` owns body records while publishing each body into One World; it intentionally does not duplicate identity, transforms, gravity, collision or motion state (around lines 1740–1820). The existing registry remains the single identity authority.
- **World boundaries:** `registerSphericalBoundary()` stores the boundary in the shared boundary list and publishes a One World entity; `resolveWorldBoundaries()` applies the boundary/portal behavior (around lines 835–900). This is a spherical boundary service, not a general body-local parcel/feature boundary contract.
- **Physical interaction discovery:** `queryPhysicalInteractions()` composes `queryWorldSpatial()` into solids, supports, terrain, structures, actors, gravity fields and boundaries (around lines 525–557). `discoverPhysicalInteractions()` is a read-only projection. It does not itself execute arbitrary feature actions.
- **Action execution:** `ActionService` is the common action registry/dispatcher; `VehicleCapabilityService` observes current range/occupancy/availability, and `VehicleInteractionService.execute()` resolves a stable vehicle ID to an available action (around lines 1820–1880 and 2537–2555). Other domain interactions remain in their own owners (ecology/ranch/resident handlers); there is no generic transactional WorldFeature interaction registration/removal API.
- **Surface route planning:** `planHavenSurfaceRoute()` samples the deterministic terrain profile and calls `havenRouteObstacleCheck()` between route samples (around lines 16980–17020). The obstacle check raycasts only `solidColliders`; an empty collider set returns `UNVERIFIED`, and a successful check proves only the sampled path against registered colliders. It does not test unregistered scene meshes, full body boundaries, dynamic actor movement or mesh-level intersections.

**M1 disposition:** current gravity, boundary, query and action seams are mapped. The adapter split is explicit: discovery is read-only; actions are dispatched by domain owners; route clearance is limited to deterministic terrain plus registered solid colliders. The missing generic feature-action transaction and explicit actor/body/frame context remain design gaps for M2/M3/M5, not grounds for adding a parallel registry.

## 7. M1 remaining work

| Task | Status | Evidence needed |
|---|---|---|
| Confirm current release and source blob | PASS | package v0.6.192 and source blob recorded above |
| Map One World identity and facade | PASS — static source | registry and facade line references above |
| Map generic transforms and coordinate seam | PASS — source mapped; contract gaps documented | body-local geographic conversion, local/world transforms and instance setter limitation mapped; durable ENU/frame contract remains a design gap |
| Map physical registration split | PASS — static source | collider rebuild, support registration, physical-body ledger and shared query adapters mapped |
| Map actor/body gravity and support | PASS — source mapped; verification risk documented | gravity/field and boundary query paths mapped; support's global active-surface coupling and required two-body fixture are explicit |
| Map lifecycle/resource cleanup | PASS — subsystem-level map; gaps documented | Major subsystem owners, lexical allocation census, un-stopped time-authority loop and two unremoved mobile window listeners mapped; detailed failure-injection tests are M4 acceptance work |
| Map Surveyor/evidence API | PASS — browser + live report | coordinate navigation, recovery, identification, measurement, notes/export/reset and v0.6.192 spatial inventory artifact verified; coverage limitations recorded |
| Reconcile inventory counts | PASS — v0.6.192 live capture | 1,790 active records; 1,785 inspected; all exclusions and 898 supplemental duplicates accounted; coverage remains registered-inventory-only |
| Review CI on current evidence commit | PASS — separate runs | static release #873, SpaceTool report validation #293, Surveyor browser acceptance #45; core current-release source coverage guard included in static suite |
| Accept M1 | PASS — ACCEPTED 2026-12-13 | Architecture owner accepted the source-grounded gap matrix, evidence scope, documented risks and M2 entry conditions |

## 8. Change-control statement

This matrix authorizes no runtime edits, no physical-world modifications, no structure relocation and no demolition. It is the initial source-grounded input to M1.

M1 was accepted by the architecture owner on 2026-12-13 after the subsystem-level source/ownership map, inventory reconciliation, CI/browser evidence and known-risk dispositions were reviewed. M2 was subsequently accepted; M3 runtime integration closure and evidence are recorded below. The historical M1 findings remain useful context but are not the current runtime baseline.



## 9. M3 browser-runtime integration revalidation — 2026-12-16

### Baseline and candidate separation

- Approved package baseline remains `0.6.195`; `package.json` and its explicit baseline lock were not changed.
- M3 candidate: `v-0-6-XXX/KEPLER-REACH_v0.6.196.js`, source blob `ffab4e994780628b1cfcfd230b888576435b5c1a`.
- The candidate is a separately versioned immutable release artifact. It was injected into an authenticated browser test session; the room's saved External Javascript URL was not modified.

### M3 integration findings now closed

| Contract | Candidate runtime implementation | Acceptance evidence |
|---|---|---|
| Durable feature identity | Browser SHA-256 stable-ID reservations, persistent catalog, immutable definitions, reuse and tombstones | Browser identity reload/retirement and 58-case semantic parity |
| Parent graph | Explicit logical parent preserved independently of render parent; load-time cycle, missing-parent and cross-body rejection | Logical-parent readback, tampered-parent rejection, catalog-integrity checks |
| One World authority | Identity adapter registers and reads entities through the existing One World registry; no parallel live entity registry | Duplicate-ID rejection, One World count/cleanup parity |
| Semantic definition contract | Canonical semantic validator ported to browser and exposed as `identity.validateCatalog()`; registration validates before persistence or One World mutation | 58/58 browser-vs-Node parity; invalid quaternion and mismatched-ID registration guards |
| Survey origins and ENU | Durable, immutable, versioned Haven/Luna origins; ENU/body-local conversions and same-body origin enforcement | Origin reload, round-trip, wrong-body rejection |
| Transform reconstruction | Reads durable identity definitions and current One World parent/body-root transforms; supports object-local and local-ENU composition with basis-conjugated orientation | Parent movement, authoritative root transforms, Haven/Luna separation, positive determinant and tampered-parent rejection |
| Lifecycle safety within M3 scope | Identity registration rollback restores a retryable reservation; leaf-first retirement persists tombstone before One World removal | Injected storage failures at reservation/registration/commit stages; retry after reload; retirement write-failure test |

### Final verification

- Authenticated live CyTube browser acceptance: [run #49772497669](https://github.com/komfypools/KPR_Frontier/actions/runs/49772497669) — PASS, 21/21 browser checks, zero page errors, zero remaining test fixtures, One World entity count restored to 1,817.
- Semantic validator parity: 58/58.
- Full static release verification: [run #49772747735](https://github.com/komfypools/KPR_Frontier/actions/runs/49772747735) — PASS, 277 tests, 0 failures.
- Candidate contract and browser syntax validation: [run #49772747736](https://github.com/komfypools/KPR_Frontier/actions/runs/49772747736) — PASS.
- The authenticated workflow used the configured CyTube credentials, accepted and remembered the room's special-feature permission prompt in the test browser, and injected candidate v0.6.196. It did not change the saved External Javascript URL or deploy the candidate permanently.

### Remaining gaps are later milestones, not M3 failures

- **M4:** full feature-owned transaction/rollback/teardown across render, GPU, collision, support, navigation, interaction, listeners, timers and async resources. M3 proves identity/One World rollback only.
- **M5:** parity between One World metadata and actual collision/support/navigation consumers; actor/body-context correctness and moving-support integration.
- **M6:** Surveyor evidence coverage and performance budgets.
- **M7–M8:** complete vertical-slice feature and Haven master plan/content packages.
- **M9:** controlled legacy retirement/rebuild only after accepted M7/M8, retirement manifest, verified restore point and rollback plan.

**Disposition:** M1 and M2 remain accepted; M3 is now COMPLETE and accepted with authenticated live browser evidence. M4 is the next milestone. No production-world structures, terrain, room configuration or built-environment content were changed.
