# KEPLER REACH Unified World Architecture — Implementation Contract

**Date:** 2026-12-12  
**Repository:** `komfypools/KPR_Frontier`  
**Branch:** `main`  
**Status:** Approved architectural direction; implementation not yet authorized  
**Related foundation:** [Physical Environment Architecture](../PHYSICAL_ENVIRONMENT_ARCHITECTURE.md), [Spatial Reference System](../HAVEN_SPATIAL_REFERENCE_SYSTEM.md), [Haven redesign brief](HAVEN_BUILT_ENVIRONMENT_REDESIGN_BRIEF_2026-12-12.md)

## 1. Decision

All replacement content must be integrated into the existing **One World** runtime. The project will not create a parallel entity registry, transform graph, gravity system, collision world, support solver, navigation world, or lifecycle manager.

The construction/content layer defines features and submits them through one explicit adapter to the existing world services. One World remains authoritative for runtime identity, parentage, transforms, body context, spatial queries, gravity and physical simulation.

This contract applies to natural and built content, including terrain features, buildings, rooms, roads, railways, bridges, stations, ports, spacecraft facilities, vehicles, interactables and instanced scenery. Their behavior differs by type, but their identity, coordinate, registration and lifecycle rules are shared.

## 2. Four representations — never conflate them

1. **Definition:** immutable authored/procedural input, versioned and deterministic.
2. **Logical entity:** stable ID, name, kind, parent, body/frame context and lifecycle state.
3. **Render representation:** meshes, lights, materials, animation, instancing and LOD.
4. **Physical representation:** collision shapes, support surfaces, navigation obstacles, interaction volumes and other explicitly registered roles.

A mesh does not become solid, walkable, selectable or interactive merely because it exists in the scene graph. A One World semantic tag does not prove that a movement solver has received the corresponding physical geometry. Registration must be explicit and verifiable end to end.

## 3. Canonical feature record

The machine-readable contract is [kepler-world-feature-v1.schema.json](../schemas/kepler-world-feature-v1.schema.json).

Every persistent feature must provide:

- **Identity:** immutable globally unique `id`, human-readable `name`, semantic `kind`, schema/version.
- **Hierarchy:** explicit logical `parentId` (null only for an approved root); render parentage is not a substitute.
- **Body and frame:** canonical `bodyId`, coordinate-frame identifier and units. Every vector must be frame-labelled.
- **Transform:** finite position, normalized quaternion and positive scale, with a declared local/body/world frame.
- **Bounds:** geometry-derived AABB in a declared frame; OBB where orientation matters and the supported query requires it. Bounds must be recomputed when geometry or transforms change.
- **Physical roles:** explicit collision, support/walkability, navigation and interaction declarations, each with stable component IDs and logical ownership.
- **Lifecycle:** construction state, owner/transaction and deterministic teardown policy.
- **Evidence:** definition version, runtime release, validation status and evidence references.

Names and coordinates are mutable descriptive/spatial properties; IDs are not. Relocation or renaming must never silently mint a new identity. Retired IDs are never reused. Generated IDs must derive from stable authored keys/seed/template identity, not array iteration order or floating-point coordinates.

## 4. Coordinate and transform rules

- Use canonical body IDs `haven` and `luna`; accept legacy aliases only at input boundaries and normalize before persistence.
- Persist body-local/geographic placement as the durable planetary reference. World-space positions are runtime outputs and capture evidence, not permanent placement coordinates on a rotating body.
- Site-scale ENU coordinates require an immutable, named survey origin tied to a body and frame version.
- Every coordinate and bound declares units and frame. No unlabelled XYZ values.
- Parent relationships are logical and explicit. Transform composition must be testable and reversible.
- Planetary rotation, orbital motion, facility animation and moving-support motion must use the appropriate existing authoritative transform/time systems; do not duplicate motion in independent systems.

## 5. Bounds, geometry and physics rules

### 5.1 Bounds

- AABB is the broad-phase axis-aligned envelope of the actual owned geometry in the declared frame.
- OBB is an optional tighter oriented envelope where rotation or shape makes AABB unsuitable for acceptance.
- Bounds must include all intended physical/render components for the queried purpose, not unrelated siblings.
- Bounds are not collision geometry and cannot certify mesh penetration or actor clearance.
- Instanced content must expose per-instance identity and per-instance bounds/physical metadata whenever an instance is independently selectable, collidable, walkable or gameplay-relevant.

### 5.2 Collision and support

- Collision proxies are authored for physical intent, not blindly copied from visual mesh bounds.
- Walkable/support surfaces are separate explicit components with stable IDs, owner IDs, local geometry, body context and moving-frame policy.
- Doors, gates, lifts, movable bridges and vehicle decks update physical registration as their state changes.
- Actor support queries must be body/context-aware; no implicit dependence on a global active-body variable for multi-body actors.
- Physical registration and removal must update both One World metadata and the actual collision/support structures used by gameplay.

### 5.3 Gravity

- Gravity is resolved from the actor's authoritative body context and physical position, not inferred from a display label or stale global surface selection.
- The selected gravity source, vector, magnitude and body ID must be inspectable.
- Structures do not create a second gravity field unless explicitly designed as a separate physical volume.

## 6. Single registration boundary and atomic lifecycle

A single WorldFeature adapter is responsible for:
1. validating definitions and referenced IDs;
2. reserving/checking unique identity;
3. resolving parent and body/frame references;
4. creating the logical entity in One World;
5. creating render objects and recording ownership;
6. registering collision, support, navigation and interaction roles in their actual runtime consumers;
7. deriving and publishing bounds;
8. verifying postconditions before marking the feature active.

Construction is transactional. If any required step fails, rollback every created entity, collider, support surface, navigation/interaction entry, listener, timer, render object and owned GPU resource. A partially rendered feature must not be marked complete.

Removal is explicit per feature: `cascade`, `reject-if-children`, or deliberate `reparent`. Cleanup is idempotent and runs in reverse dependency order. No orphan logical children, stale colliders, stale support frames, dangling interaction references or leaked owned resources may remain.

## 7. Instancing and performance

Instancing is a rendering optimization, not a reason to discard logical identity. Use shared geometry/materials and instanced LOD for repeated scenery. Promote an instance to a fully addressable logical/physical feature only when required by gameplay, interaction, selection or collision. Independently physical instances must be addressable by a stable pair of feature ID and instance key.

No per-frame full-scene scans for routine gameplay. Bounds and physical registrations update incrementally on construction, transform change or lifecycle transition. Performance acceptance records frame time, draw calls, triangles, memory and active collider/support counts.

## 8. Required automated validation

The architecture is not considered implemented merely because the schema and documents exist. The following tests are required as implementation arrives:

1. Schema and definition validation, including malformed/non-finite transforms.
2. Unique IDs, immutable identity and explicit parent graph; reject cycles and missing parents.
3. Body/frame/unit validation and coordinate round trips.
4. Transform composition through nested and rotating parent frames.
5. AABB/OBB derivation and update after geometry/transform changes.
6. Collision/support registration parity between One World and actual gameplay consumers.
7. Actor/body-aware gravity and support selection.
8. Moving-support carry and state transitions for doors, lifts, bridges and vehicle decks.
9. Transaction rollback and idempotent teardown with zero orphan registrations/resources.
10. Deterministic generation independent of unrelated content insertion order.
11. Instanced identity and per-instance physical-query behavior.
12. Browser integration: build, inspect, traverse, interact, rebuild and remove a representative feature.
13. Live spatial evidence and performance budgets.

Static/source tests, deterministic simulation tests, headless browser integration and live user-session observations must be reported as separate evidence classes. A pass in one class must never be represented as a pass in another.

## 9. Build sequence and gates

| Order | Foundation | Exit gate |
|---|---|---|
| 1 | Source/API audit of One World, physics, transforms, gravity and lifecycle | Exact supported interfaces and gaps documented against current release |
| 2 | Feature schema, ID policy, parent graph and validation | Valid/invalid fixtures and automated tests pass |
| 3 | Coordinate/frame and transform adapter | Body-local/ENU/world round trips and rotating-parent tests pass |
| 4 | Atomic lifecycle and resource ownership | Rollback/removal leaves no stale references |
| 5 | Physical registration adapter | One World metadata matches actual collision/support/navigation consumers |
| 6 | Actor-aware gravity, support and collision | Multi-body and moving-support integration tests pass |
| 7 | Survey/evidence and performance instrumentation | Reproducible reports and measured budgets |
| 8 | One complete vertical-slice feature | A representative new structure is usable and passes all gates |
| 9 | District, transport and settlement production | Master plan and interfaces approved before mass content creation |
| 10 | Controlled replacement | Old structures retired only after replacements pass acceptance |

## 10. Legacy investigation disposition

The previous stationary-player/railway investigation is no longer a legacy-railway repair priority. Preserve its reports and source tests as historical evidence. Retain only the general lessons: rotating body-local frames, actor/body-aware gravity and support, actual support registration, and the distinction between static assertions and runtime evidence.

The observed `luna-surface` gravity label while on Haven remains a potentially relevant **core world-system** question. It should be resolved during the source/API audit of gravity ownership, not by patching the old railway.

Existing six-view spatial captures, inventories, AABB candidate reports and geography/transport surveys remain immutable reference material. They are not a punch list and do not authorize demolition, relocation or construction.

## 11. Change control

This is an architecture contract and implementation guardrail. M0–M3 implementation has been authorized and M3 is accepted as of 2026-12-16. The M3 browser runtime candidate v0.6.196 passed authenticated browser acceptance against the actual CyTube room, while the approved package baseline remains v0.6.195. No production-world structures, terrain or built-environment content were changed or deleted by M3.

Implementation beyond M3 remains milestone-gated. M4 must establish atomic feature-owned construction, rollback and teardown across render objects, physical registrations, support/navigation/interaction entries, listeners, timers, asynchronous work and GPU resources. M5 must prove parity with actual collision/support/navigation consumers and actor/body context. M6 must provide Surveyor evidence and performance acceptance. The M7/M8 vertical-slice and master-plan gates remain prerequisites for the controlled M9 reset.

**Immediate next engineering task:** implement M4 transactional construction and lifecycle against the accepted M3 identity/coordinate boundary. Do not begin mass content construction or the clean-slate reset until M4–M8, the retirement manifest, restore point and rollback procedure are accepted.
