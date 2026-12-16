# KEPLER REACH M3 Identity and Coordinate Adapter — Engineering Report

**Original report date:** 2026-12-13  
**Latest acceptance update:** 2026-12-16  
**Repository:** komfypools/KPR_Frontier  
**Branch:** main  
**Approved package baseline:** v0.6.195 (locked; unchanged)  
**M3 runtime candidate:** v0.6.196  
**Candidate source blob:** ffab4e994780628b1cfcfd230b888576435b5c1a  
**Preceding M1 audit baseline:** v0.6.192 (preserved)  
**Milestone status:** M3 COMPLETE — authenticated live CyTube browser acceptance passed on candidate v0.6.196; durable identity graph, browser semantic validation, One World transform reconstruction, local-ENU conversion, reload recovery, retirement and rollback are verified. The room's saved External Javascript URL was not changed; candidate promotion remains a separate deployment decision.

## 1. M3 objective

Implement deterministic feature identity reservations, explicit logical parentage, canonical body identity, durable survey origins, and coordinate/transform conversion while retaining the existing One World runtime as the only live registry and transform authority.

No production-world structures or terrain were changed. A new versioned runtime release v0.6.193 was created; historical v0.6.192 and earlier releases remain preserved.

## 2. Source-grounded runtime contract

The M1 audit baseline v0.6.192 exposed these One World operations; v0.6.193 retains them and adds explicit logical/render parentage fields:

- world.register → registerWorldEntity (source lines 400–443; public API around 18754–18760).
- world.get → getWorldEntity (public API around 18756).
- world.remove → removeWorldEntity (source lines 673–705; public API around 18890).
- world.setTransform → setWorldEntityTransform (public API around 18889–18890).

The registry rejects an ID already owned by a different object and stores parentId, metadata, lifecycle and transform snapshots. The generic transform setter rejects instanced entities (instanceId !== null); M3 must not claim generic instance transform mutation is supported.

### Logical/render parentage separation

Before v0.6.193, syncWorldEntity inferred parentId from the registered Three.js render parent and could overwrite a logical parent supplied at registration. Release v0.6.193 now preserves an explicitly supplied logical parentId, stores it as logicalParentId, and tracks the render hierarchy separately as renderParentId. Entities without explicit logical parentage retain the legacy inferred-render-parent fallback. The adapter exposes parentageConsistent for the logical ID postcondition and renderParentMatchesLogical as a separate comparison; a render parent is allowed to differ from the logical parent.

## 3. Deterministic identity adapter

Implementation: tools/world-feature/identity-adapter.cjs.

- Canonicalizes input aliases planet → haven and moon → luna.
- Derives IDs from canonical body ID, feature kind, template identity and immutable authored key using SHA-256.
- Does not use display names, coordinates, array indices, iteration order or mutable transforms as identity inputs.
- Requires body roots to be reserved before children and parents to be reserved before descendants.
- Rejects cross-body parentage, duplicate body roots, parent changes for an existing stable key, dangling parents and parent cycles in persisted reservations.
- Persists reservations through an injected synchronous storage adapter that must explicitly declare persistent=true; fails closed on corrupt storage or failed writes. The caller remains responsible for supplying genuinely durable storage.
- Marks retired IDs as tombstones; retired IDs cannot be reused.
- Validates a feature definition with the M2 semantic validator before calling the authoritative world.register.
- Confirms registration through world.get and stores the immutable identity key and logical parent ID in One World metadata.
- Does not create a second runtime registry. Its reservation catalog is durable identity-allocation metadata only.

The runtime-facing registerFeature requires a valid M2 feature definition and an object/data representation accepted by the current One World register API. A parent must already be registered in One World before a child is registered.

## 4. Coordinate and transform adapter

Implementation: tools/world-feature/coordinate-adapter.cjs.

### 4.1 Canonical body-local geographic conversion

The adapter preserves the body-local convention audited in v0.6.192 and retained in v0.6.193:

- +Y is the north pole;
- +X is 0° latitude / 0° longitude;
- increasing east longitude points toward +Z;
- latitude is geocentric;
- longitude is east-positive and normalized to [-180°, +180°);
- altitude is measured above deterministic terrain.

geographicToBodyLocal requires body radius, terrain elevation and terrain-relative altitude in metres. bodyLocalToGeographic requires an authoritative terrain sampling callback to recover terrain-relative altitude. The adapter normalizes moon to canonical luna at its input/output boundary even though the current internal terrain body descriptor reports moon.

### 4.2 Immutable survey origins and ENU basis

createSurveyOriginStore persists versioned, immutable survey origins through an adapter that must declare persistent=true. Versions must be appended sequentially; existing versions cannot be edited or overwritten. Each origin records body ID, stable origin ID, version, latitude/longitude/altitude, body-local origin and explicit basis vectors.

**Important handedness finding:** with the existing body axes, at the prime meridian the physical basis vectors are East = +Z, North = +Y, Up = +X. The ordered [East, North, Up] basis has determinant -1. It is therefore left-handed relative to the existing body-local axes and cannot itself be represented by a unit quaternion. The adapter records this handedness and uses explicit basis-vector mapping for ENU positions. For feature rotations, it maps proper rotations by conjugation through the orthogonal reflection basis (B × R × Bᵀ), which produces a proper body-local rotation matrix; the inverse mapping is also implemented. It never attempts to represent the reflected ENU basis itself as a quaternion.

The adapter also verifies that the persisted body-local origin agrees with its latitude/longitude direction, that terrain Up points outward, and that the tangent basis is orthonormal. The accepted v1 feature schema has an additive M3 extension: local-enu features must carry a surveyOrigin object containing immutable originId and version; non-local-enu features must omit it. The identity adapter requires a persistent origin store and confirms the referenced origin exists on the same body before registration.

### 4.3 Transform composition

The adapter composes transforms as 4×4 affine matrices, supports nested rotated/scaled parents, computes inverse matrices, and resolves logical parent chains independent of map insertion order. Matrix representation is retained through composition so non-uniform scale combined with child rotation can preserve affine shear rather than being silently forced into an inaccurate TRS decomposition.

This is a pure deterministic math layer. It converts body-local/world positions through the body-root affine matrix and its inverse. Transform-chain composition follows logical parent IDs, rejects cross-body chains, and requires an explicit resolver whenever a feature's declared frame is not the expected root body-local or child object-local frame. The resolver can resolve the feature's versioned surveyOrigin and convert its transform into parent-local coordinates. It does not mutate live Three.js objects or replace One World's transform authority.

## 5. Source findings requiring continued M3 work

1. **Render/logical parent conflict:** runtime synchronization can overwrite parentId from the render hierarchy. The current wrapper preserves logical parent metadata only at its own boundary. A complete runtime integration decision and tests remain open.
2. **ENU handedness:** the current body axis convention makes the ordered East/North/Up basis left-handed, so the basis itself cannot be encoded as a unit quaternion. Position mapping uses explicit basis vectors; proper feature rotations are converted by conjugating through the orthogonal basis and are covered by round-trip/determinant tests.
3. **Terrain tangent naming:** terrainWorldSample constructs east as +Y cross radial. At the prime meridian this points toward -Z (west), opposite the declared +Z east direction. The terrain-normal finite-difference calculation uses symmetric samples; do not reuse that local vector as the canonical geographic East basis without a separate review.
4. **Luna alias:** terrainBodyInfo accepts luna but returns internal body ID moon; canonical persisted feature identity remains luna.
5. **Instanced transforms:** setWorldEntityTransform refuses instances. Per-instance mutation remains unsupported by the generic API and must not be assumed by M3.

## 6. Automated tests added

- tests/world-feature-identity-adapter.test.cjs
- tests/world-feature-coordinate-adapter.test.cjs
- tests/world-feature-runtime-contract.test.cjs

Coverage includes deterministic identity independent of mutable properties, alias normalization, persistence/reload, parent reservation ordering, body-root uniqueness, cross-body rejection, tombstones, One World registration postconditions, logical/render parent divergence, feature-definition validation, geographic round trips, terrain-relative altitude, immutable origin versions, polar ENU stability, basis orthogonality/handedness, nested rotated transforms, affine inverse round trips, insertion-order independence, and source-contract regression guards.

The first M3 CI run (#916) failed: 241 passed and 5 failed. Analysis identified a matrix-wrapper defect and incorrect test assumptions/fixtures; these were corrected. A later source-contract assertion was over-escaped and caused runs #930 and #298 to fail; it was rewritten as exact source assertions and run #931 passed. Follow-up runs #926/#297 passed 255/255, #933 passed 258/258, #937 passed 262/262, and final combined runs #949/#950/#299 passed 266/266. The failed runs remain recorded as FAIL and are not acceptance evidence.

## 7. Follow-up verification

- Static release verification: [run #959](https://github.com/komfypools/KPR_Frontier/actions/runs/49178205975) — PASS, 268 tests passed, 0 failed, 0 cancelled, 0 skipped; release integrity and syntax checks completed.
- Identity precondition hardening: [run #962](https://github.com/komfypools/KPR_Frontier/actions/runs/49178478824) — PASS, 270 tests passed, 0 failed, 0 cancelled, 0 skipped; validates that mismatched deterministic IDs and unregistered parents do not create reservations.
- SpaceTool and repository validation: [run #300](https://github.com/komfypools/KPR_Frontier/actions/runs/49178206030) — PASS, 268 tests passed, 0 failed, 0 cancelled, 0 skipped. Official MCP Inspector interoperability smoke test, accepted-condition register, committed spatial reports and guided-viewpoint coverage checks also passed. Manual report validation was skipped because no manually selected report was supplied; it was not required for this automated run.
- Previous verification baseline: [run #950](https://github.com/komfypools/KPR_Frontier/actions/runs/49177900205) — PASS, 266/266 tests; [run #949](https://github.com/komfypools/KPR_Frontier/actions/runs/49177840092) — PASS, 266/266 tests.
- Runtime release v0.6.193 static verification: [run #931](https://github.com/komfypools/KPR_Frontier/actions/runs/49177408657) — PASS, 255/255 tests; [run #933](https://github.com/komfypools/KPR_Frontier/actions/runs/49177495006) — PASS, 258/258 tests.

## 8. M3 limitations and remaining exit work

- No live Three.js/CyTube browser integration test has run; source-contract tests are static.
- The deterministic identity/coordinate adapter modules are currently CommonJS tooling modules with injected storage and One World API interfaces; they are not yet bundled or wired as a browser runtime service.
- v0.6.193 separates logical and render parentage, but end-to-end consumer parity in a live game session remains unverified.
- No generic instanced-entity transform writer is available; the current One World setter rejects instance IDs.
- The identity adapter has deterministic reservations and One World registration hooks, but it does not yet implement a transaction spanning all physical/render resource allocations; that belongs to M4.
- No live-world content or structures were created, removed or modified.

M3 remains **IN PROGRESS** until the adapter is integrated into the browser runtime, live One World registration/lookup and transform tests pass, and multi-body, rotating-parent and ENU-origin integration evidence is recorded.


## 9. Identity precondition hardening

The registration boundary now computes and compares the deterministic ID before creating a reservation, and verifies that a logical parent is already registered in One World before reserving the child. This prevents failed preconditions from leaving persistent orphan reservation records. Regression tests cover both cases. Static release verification [run #962](https://github.com/komfypools/KPR_Frontier/actions/runs/49178478824) passed 270/270 tests.


## 10. Browser verification readiness audit

A follow-up audit of the existing GitHub Actions browser workflows found that none is currently a valid M3 live-integration gate for runtime v0.6.193:

- `.github/workflows/surveyor-browser-acceptance.yml` dispatch input and path filters still identify v0.6.192. Its runner is Surveyor acceptance, not identity-adapter integration. It must not be counted as v0.6.193 M3 evidence without updating and extending the harness.
- `.github/workflows/spacetool-live-capture.yml` explicitly targets v0.6.179 and runs a spatial-camera capture campaign, not identity/coordinate adapter registration tests.
- The existing Playwright adapter unit tests use mocked browser/page objects. They validate the SpaceTool orchestration boundary, not a real Three.js runtime.
- The current v0.6.193 browser API exposes One World `register`, `get`, `setTransform`, `remove` and snapshot operations. The CommonJS M3 identity/coordinate adapters are not bundled or exposed as a browser runtime service. Therefore, a genuine integration test requires a deliberate runtime adapter integration seam and a dedicated browser harness; simply dispatching either existing workflow would produce misleading evidence.

**Disposition:** browser integration remains NOT RUN, not failed. No stale workflow was dispatched. The next safe implementation step is a dedicated M3 browser integration harness using disposable test features, asserting identity reservation/registration/readback, explicit logical versus render parentage, body-local and versioned ENU conversion, parent-transform composition, and guaranteed cleanup. The harness must not mutate authored production structures. Generic instanced transform writing remains unsupported and should be separately scoped rather than simulated as a pass.


## 11. Follow-up persistence verification — 2026-12-14

A file-backed identity reservation regression test was added to `tests/world-feature-identity-adapter.test.cjs`. It writes a Haven body root and child reservation to a temporary on-disk catalog, starts a separate Node.js process, reconstructs the adapter against the same file, and verifies that both records, the immutable parent relationship, the child ID, and idempotent reservation reuse survive the process boundary. The temporary catalog is removed in a `finally` block.

- Static release verification: [run #49191326366](https://github.com/komfypools/KPR_Frontier/actions/runs/49191326366) — PASS, 271 tests passed, 0 failed.
- Browser runtime acceptance: [run #49191326293](https://github.com/komfypools/KPR_Frontier/actions/runs/49191326293) — PASS. The browser-origin localStorage reload smoke test, disposable Three.js hierarchy, geographic checks, registry cleanup and zero-page-error assertions passed.
- These results verify file-backed adapter persistence across a Node process restart and separately verify browser-origin localStorage reload behavior. They do **not** prove that the CommonJS identity adapter is bundled into or invoked by the browser runtime, nor that identity reservations are stored in browser localStorage. Browser-runtime adapter integration remains NOT COMPLETE.



## 12. Browser-native identity adapter integration — implementation under verification

The canonical v0.6.193 browser runtime now exposes `KeplerReach.world.identity.create({ storageKey })`. This browser-native adapter:
- derives the same deterministic identity format using WebCrypto SHA-256;
- persists reservation catalogs in origin storage (localStorage by default; a dedicated key can be injected for isolated acceptance);
- validates catalog shape, duplicate IDs/keys, body-root constraints and same-body parent references;
- reserves a parent before a child and requires the parent to be registered in One World before child registration;
- delegates registration, lookup and removal to the existing One World API; it does not create a parallel entity registry.

The Playwright acceptance harness now compares browser-generated IDs against the existing Node adapter's deterministic IDs, registers a disposable Three.js root/child pair, reloads the browser page, reconstructs the adapter from the same isolated storage key, re-registers fresh Three.js objects with the same IDs and parent relationship, and removes both objects and the temporary storage catalog.

A static source-contract test checks the browser adapter's WebCrypto, storage and One World delegation seams. This is an implementation milestone, **not yet a passed integration milestone**: the new browser and static workflows must complete on the resulting PR head, and their logs must be inspected before any pass claim. The adapter currently implements the reservation/registration slice of the feature identity contract; the richer CommonJS semantic feature-definition validator and full coordinate/ENU adapter are not yet ported into this browser boundary.


## 9. Browser-runtime integration update (2026-12-15)

The browser-runtime work on PR #5 now includes a browser-native integration surface in the v0.6.193 source:

- `KeplerReach.world.identity.create(...)` — browser durable identity reservations and One World registration.
- `KeplerReach.world.coordinates.createSurveyOriginStore(...)` — durable localStorage-backed immutable survey origins.
- `KeplerReach.world.coordinates.createIdentityAdapter(...)` — identity registration with the persisted survey-origin store injected, including a required existence and same-canonical-body check for local-ENU definitions.
- `KeplerReach.world.coordinates.createAdapter(...)` — browser geographic/body-local conversions, terrain-relative altitude recovery, body-root/world conversion and inverse, affine transform-chain composition, and survey-origin reference resolution.

### Browser evidence

- Browser acceptance: [run #49482471894](https://github.com/komfypools/KPR_Frontier/actions/runs/49482471894) — PASS.
- Static release verification: [run #49482471841](https://github.com/komfypools/KPR_Frontier/actions/runs/49482471841) — PASS, 274/274 tests, 0 failures.
- Browser evidence artifact: `m3-browser-runtime-acceptance-49482471894`.
- CyTube room target: `https://cytu.be/r/Kepler-Frontier`.
- The browser harness detected and remembered the room's special-feature permission prompt. It injected the checked-out PR runtime source into the test page after room navigation; it did not sign into the dedicated LLM account or save a changed External Javascript URL in channel admin settings.
- The browser tests verified immutable/version-sequential Haven and Luna origins, origin recovery after a full page reload, ENU/body-local round trips, rejection of a Haven feature referencing a Luna origin, local-ENU registration with a valid origin, geographic-to-body-local and reverse conversion with terrain sampling, body-root/world round trips, nested affine transform composition under non-uniform scale and rotation, insertion-order independence, and cross-body transform-chain rejection.
- Existing checks also passed: live Three.js hierarchy propagation, identity persistence and tombstones across reload, semantic-validator parity (58/58), registration rollback under injected storage failures, logical/render parent separation, duplicate-ID rejection and cleanup.
- Final report: `pass=true`, no page errors, no remaining test fixtures, and One World entity count restored to 1,790.

### Remaining M3 exit work

1. Connect transform-chain reconstruction directly to the durable identity catalog and authoritative One World parent transforms, rather than requiring a caller-built feature map.
2. Integrate the local-ENU frame resolver into that same reconstruction path, including orientation conversion through the documented left-handed ENU basis.
3. Verify multi-body body-root transform context against actual runtime body transforms.
4. Re-run full browser/static regression and document all M3 exit criteria.

**Acceptance boundary:** this browser run is headless browser integration against the actual CyTube room origin with the PR source injected for testing. It is not a live user-session observation of a newly saved External Javascript URL. The dedicated LLM account has not been used for an admin-setting change in this session because no authenticated interactive browser-control interface is available here. No live room configuration or permanent world content was changed.


## 13. Durable-catalog transform reconstruction and M3 technical acceptance — 2026-12-15

The final browser-runtime integration closes the transform-authority gap identified in the preceding section. The coordinate adapter now exposes `composeRegisteredFeatureTransformChain(featureId, identityAdapter)`; callers no longer build or pass a feature map.

The reconstruction path:
- Reads the durable identity catalog through `list()`, validates every ancestor reservation and semantic definition, rejects missing/retired identities and parent cycles, and checks canonical body consistency.
- Reads each registered feature through the identity adapter's One World lookup. It verifies the stored identity key and logical parent against the durable reservation; a tampered catalog parent is rejected.
- Requires the chain to terminate at a registered canonical body root and reads the root's current One World world-space transform as the body-root context.
- Uses the authoritative One World parent world transform for object-local children. Browser acceptance moved a parent and refreshed One World; the reconstructed child world position followed the parent.
- Resolves local-ENU references through the durable survey-origin store. It converts ENU position through the stored basis, converts proper rotations by conjugation through the left-handed basis (`B × R × Bᵀ`), preserves a positive transform determinant, and expresses the result relative to the current One World parent transform while retaining its canonical-body anchoring.
- Selects the correct root transform independently for Haven and Luna. Distinct test body-root transforms and origins produced the expected separate world positions.

### Final verification evidence

- Browser runtime acceptance: [run #49503156351](https://github.com/komfypools/KPR_Frontier/actions/runs/49503156351) — PASS on PR head `21f5928792f930cca87d83e1dd26fa5c22381f3e`. The new durable-catalog/authoritative-transform check passed, including local-ENU orientation matrix parity, parent-transform authority, tampered-parent rejection, positive determinant, and separate Haven/Luna root contexts. Existing reload, tombstone, semantic-validator parity, geographic, affine, registration rollback and cleanup checks also passed. No page errors; test fixtures were removed and the One World entity count returned to its baseline.
- Static release verification: [run #49503156463](https://github.com/komfypools/KPR_Frontier/actions/runs/49503156463) — PASS, 275 tests passed, 0 failed, 0 cancelled, 0 skipped.
- Preceding full browser acceptance: [run #49502715786](https://github.com/komfypools/KPR_Frontier/actions/runs/49502715786) — PASS, including the initial durable-catalog reconstruction and separate Haven/Luna body-root checks.

### Acceptance disposition

**M3 technical acceptance criteria are met.** The identity catalog remains allocation metadata, and One World remains the only live entity registry and transform authority. The adapter reconstructs transforms from durable definitions in the context of current One World parent/body-root transforms; it does not create a parallel runtime registry or mutate production structures.

This 2026-12-15 browser workflow navigated to the actual CyTube room origin and injected the checked-out PR source, but did not authenticate as the dedicated room account or save a new External Javascript URL. That limitation was addressed by the authenticated 2026-12-16 acceptance recorded in section 14. No permanent world content was changed. That operational URL/admin verification remains separate from the completed M3 technical acceptance and must be performed only with an authenticated session and explicit deployment authorization.

During harness development, intermediate runs exposed and corrected test-fixture defects (assuming a page-global `THREE`, incomplete Object3D-compatible test doubles, missing origin-store injection, and a Luna fixture defaulting to Haven). The final acceptance evidence above is from the corrected harness and is the authoritative result.



## 14. Authenticated live CyTube acceptance and M3 closure — 2026-12-16

### Tested release and evidence

- Approved package baseline: `0.6.195`; `package.json` remains locked to this version. It was not silently advanced.
- Candidate runtime: `v-0-6-XXX/KEPLER-REACH_v0.6.196.js`; source blob `ffab4e994780628b1cfcfd230b888576435b5c1a`.
- Full static verification: [run #49772747735](https://github.com/komfypools/KPR_Frontier/actions/runs/49772747735) — PASS, 277 tests, 0 failures.
- M3 candidate contract and browser syntax validation: [run #49772747736](https://github.com/komfypools/KPR_Frontier/actions/runs/49772747736) — PASS.
- Authenticated live browser acceptance: [run #49772497669](https://github.com/komfypools/KPR_Frontier/actions/runs/49772497669) — PASS against the actual `https://cytu.be/r/Kepler-Frontier` room.
- The GitHub Actions browser used the configured CyTube account secrets to authenticate, reached the room's channel UI, detected the actual special-feature permission prompt, checked Remember, clicked Allow, and injected the checked-out v0.6.196 candidate into that authenticated room page. The workflow did not save or change the room's External Javascript URL field; the candidate was exercised as a test injection, not permanently deployed.
- Browser acceptance passed 21/21 checks, including runtime readiness, Three.js hierarchy, geographic axes/tangent/boundaries, durable Haven/Luna survey origins, local-ENU registration, geographic/body-local/world conversion, authoritative One World parent/body-root transform reconstruction, parentage separation, identity reload/reuse, tombstone retirement, identity graph cycle/cross-body rejection, semantic-validator parity, semantic registration guards, storage-failure rollback, duplicate-ID rejection and fixture cleanup.
- Semantic-validator parity: 58/58 cases matched the canonical Node validator.
- Browser report: `pass=true`, zero page errors, no remaining test fixtures, and One World entity count returned to 1,817 after cleanup.

### Runtime defects discovered and corrected by the live loop

1. The browser adapter initially referenced an out-of-scope tangent-frame helper. A browser-native top-level tangent-frame function now validates input and returns numeric east/north/up vectors.
2. Scene traversal registered Sancho's NPC under a render-derived ID before the authored `haven:npc:sancho` registration. Automatic registration now uses the authored NPC identity when present, eliminating the duplicate-object initialization failure.
3. The permission helper incorrectly required extra dialog wording that the actual CyTube prompt did not display. It now detects the real prompt title and verifies the Allow/Remember controls.
4. Browser identity catalog loading now rejects duplicate IDs/keys, missing parents, parent cycles, cross-body parentage, active children of retired parents, and non-body roots.
5. Durable retirement is leaf-first and persists the tombstone before removing the One World entity. Storage failure leaves the live entity intact.
6. Registration rollback restores a durable `reserved` definition after removing a partially registered One World entity, allowing safe retry after reload.
7. The browser adapter now exposes the canonical semantic validator; registration validates deterministic IDs and the full semantic catalog before any reservation or One World mutation. Parity is verified against the Node validator.
8. The browser acceptance runner waits for asynchronous game initialization before asserting live-session readiness.

### M3 disposition and next gate

**M3 is accepted and closed.** The tested browser identity adapter delegates live entity ownership and transforms to One World; durable reservations/origins are persistence metadata, not a second world registry. The browser acceptance does not certify physical collision/support/navigation registration parity, full feature-owned GPU/listener/timer teardown, actor/body support context, or production content. Those remain M4/M5/M6 gates.

**Next milestone: M4 transactional construction and lifecycle.** Extend the verified identity-registration rollback into an atomic feature-owned transaction across render objects, physical registrations, support/navigation/interaction entries, DOM/global listeners, timers, asynchronous work and GPU resources. No built-environment reset or demolition is authorized by this M3 acceptance.
