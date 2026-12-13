# KEPLER REACH M3 Identity and Coordinate Adapter — Engineering Report

**Date:** 2026-12-13  
**Repository:** komfypools/KPR_Frontier  
**Branch:** main  
**Runtime baseline:** v0.6.192  
**Source blob:** 4bdcd357e43fd6810c3ec2fb51025d13e4b51e6d  
**Milestone status:** IN PROGRESS — first isolated implementation slice; full M3 exit criteria not yet met.

## 1. M3 objective

Implement deterministic feature identity reservations, explicit logical parentage, canonical body identity, durable survey origins, and coordinate/transform conversion while retaining the existing One World runtime as the only live registry and transform authority.

No production-world structures, terrain, live runtime JavaScript, or historical release files were changed by this implementation slice.

## 2. Source-grounded runtime contract

The current v0.6.192 source exposes these One World operations:

- world.register → registerWorldEntity (source lines 400–443; public API around 18754–18760).
- world.get → getWorldEntity (public API around 18756).
- world.remove → removeWorldEntity (source lines 673–705; public API around 18890).
- world.setTransform → setWorldEntityTransform (public API around 18889–18890).

The registry rejects an ID already owned by a different object and stores parentId, metadata, lifecycle and transform snapshots. The generic transform setter rejects instanced entities (instanceId !== null); M3 must not claim generic instance transform mutation is supported.

### Logical/render parentage hazard

syncWorldEntity currently infers parentId from the registered Three.js render parent (source around line 466). This can overwrite the logical parent ID supplied at registration. The isolated identity adapter therefore persists logicalParentId in One World metadata and normalizes the adapter's returned lookup snapshot to distinguish:

- parentId: canonical logical parent;
- renderParentId: parent reported by the runtime snapshot;
- parentageConsistent: whether those values agree.

This protects callers using the adapter boundary but does not yet repair every existing One World consumer. A runtime-level parentage change requires dedicated regression analysis before it can be accepted.

## 3. Deterministic identity adapter

Implementation: tools/world-feature/identity-adapter.cjs.

- Canonicalizes input aliases planet → haven and moon → luna.
- Derives IDs from canonical body ID, feature kind, template identity and immutable authored key using SHA-256.
- Does not use display names, coordinates, array indices, iteration order or mutable transforms as identity inputs.
- Requires body roots to be reserved before children and parents to be reserved before descendants.
- Rejects cross-body parentage, duplicate body roots, parent changes for an existing stable key, dangling parents and parent cycles in persisted reservations.
- Persists reservations through an injected synchronous durable storage interface; fails closed on corrupt storage or failed writes.
- Marks retired IDs as tombstones; retired IDs cannot be reused.
- Validates a feature definition with the M2 semantic validator before calling the authoritative world.register.
- Confirms registration through world.get and stores the immutable identity key and logical parent ID in One World metadata.
- Does not create a second runtime registry. Its reservation catalog is durable identity-allocation metadata only.

The runtime-facing registerFeature requires a valid M2 feature definition and an object/data representation accepted by the current One World register API. A parent must already be registered in One World before a child is registered.

## 4. Coordinate and transform adapter

Implementation: tools/world-feature/coordinate-adapter.cjs.

### 4.1 Canonical body-local geographic conversion

The adapter preserves the v0.6.192 body-local convention:

- +Y is the north pole;
- +X is 0° latitude / 0° longitude;
- increasing east longitude points toward +Z;
- latitude is geocentric;
- longitude is east-positive and normalized to [-180°, +180°);
- altitude is measured above deterministic terrain.

geographicToBodyLocal requires body radius, terrain elevation and terrain-relative altitude in metres. bodyLocalToGeographic requires an authoritative terrain sampling callback to recover terrain-relative altitude. The adapter normalizes moon to canonical luna at its input/output boundary even though the current internal terrain body descriptor reports moon.

### 4.2 Immutable survey origins and ENU basis

createSurveyOriginStore persists versioned, immutable survey origins. Versions must be appended sequentially; existing versions cannot be edited or overwritten. Each origin records body ID, stable origin ID, version, latitude/longitude/altitude, body-local origin and explicit basis vectors.

**Important handedness finding:** with the existing body axes, at the prime meridian the physical basis vectors are East = +Z, North = +Y, Up = +X. The ordered [East, North, Up] basis has determinant -1. It is therefore left-handed relative to the existing body-local axes and cannot itself be represented by a unit quaternion. The adapter records this handedness and uses explicit basis-vector mapping for ENU positions; it does not fabricate a quaternion for the basis. A future schema/runtime orientation bridge must preserve this distinction.

The adapter also verifies that the persisted body-local origin agrees with its latitude/longitude direction, that terrain Up points outward, and that the tangent basis is orthonormal.

### 4.3 Transform composition

The adapter composes transforms as 4×4 affine matrices, supports nested rotated/scaled parents, computes inverse matrices, and resolves logical parent chains independent of map insertion order. Matrix representation is retained through composition so non-uniform scale combined with child rotation can preserve affine shear rather than being silently forced into an inaccurate TRS decomposition.

This is a pure deterministic math layer. It does not mutate live Three.js objects or claim to replace One World's transform authority.

## 5. Source findings requiring continued M3 work

1. **Render/logical parent conflict:** runtime synchronization can overwrite parentId from the render hierarchy. The current wrapper preserves logical parent metadata only at its own boundary. A complete runtime integration decision and tests remain open.
2. **ENU handedness:** the current body axis convention makes ordered East/North/Up left-handed. Position mapping is implemented using explicit basis vectors; quaternion orientation conversion is intentionally not provided.
3. **Terrain tangent naming:** terrainWorldSample constructs east as +Y cross radial. At the prime meridian this points toward -Z (west), opposite the declared +Z east direction. The terrain-normal finite-difference calculation uses symmetric samples; do not reuse that local vector as the canonical geographic East basis without a separate review.
4. **Luna alias:** terrainBodyInfo accepts luna but returns internal body ID moon; canonical persisted feature identity remains luna.
5. **Instanced transforms:** setWorldEntityTransform refuses instances. Per-instance mutation remains unsupported by the generic API and must not be assumed by M3.

## 6. Automated tests added

- tests/world-feature-identity-adapter.test.cjs
- tests/world-feature-coordinate-adapter.test.cjs
- tests/world-feature-runtime-contract.test.cjs

Coverage includes deterministic identity independent of mutable properties, alias normalization, persistence/reload, parent reservation ordering, body-root uniqueness, cross-body rejection, tombstones, One World registration postconditions, logical/render parent divergence, feature-definition validation, geographic round trips, terrain-relative altitude, immutable origin versions, polar ENU stability, basis orthogonality/handedness, nested rotated transforms, affine inverse round trips, insertion-order independence, and source-contract regression guards.

The first M3 CI run (#916) failed: 241 passed and 5 failed. Analysis identified a matrix-wrapper defect and three incorrect test assumptions plus a cycle fixture polluted by a duplicate ID. These have been corrected in follow-up commits. Corrected follow-up verification passed: static release verification [run #926](https://github.com/komfypools/KPR_Frontier/actions/runs/49176931123) PASS and SpaceTool/repository workflow [run #297](https://github.com/komfypools/KPR_Frontier/actions/runs/49176931089) PASS. Both independently report 255 passed, 0 failed, 0 cancelled, 0 skipped. The failed run remains recorded as FAIL and is not acceptance evidence.

## 7. Follow-up verification

- Static release verification: [run #926](https://github.com/komfypools/KPR_Frontier/actions/runs/49176931123) — PASS, 255 tests passed, 0 failed, 0 cancelled, 0 skipped; release integrity and syntax checks completed.
- SpaceTool and repository validation: [run #297](https://github.com/komfypools/KPR_Frontier/actions/runs/49176931089) — PASS, 255 tests passed, 0 failed, 0 cancelled, 0 skipped. Official MCP Inspector interoperability smoke test, accepted-condition register, committed spatial reports and guided-viewpoint coverage checks also passed. Manual report validation was skipped because no manually selected report was supplied; it was not required for this automated run.

## 8. M3 limitations and remaining exit work

- No live Three.js integration test has run.
- No runtime-level repair to logical parent synchronization has been made.
- No production runtime release has been modified.
- No generic instanced-entity transform writer is available.
- Quaternion/orientation conversion across the left-handed ENU/body-local basis is deliberately unresolved.
- The identity adapter has deterministic reservations and One World registration hooks, but it does not yet implement a transaction spanning all physical/render resource allocations; that belongs to M4.
- No live-world content or structures were created, removed or modified.

M3 remains **IN PROGRESS** until its identity, frame-conversion, parentage and rotating/nested transform exit criteria pass the required deterministic and runtime integration tests.
