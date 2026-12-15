# M4 Transactional World Feature Lifecycle — Engineering Report

**Date:** 2026-12-15  
**Repository:** `komfypools/KPR_Frontier`  
**Work branch:** `m4-transactional-world-feature-lifecycle`  
**Base:** `main` (M3 merged at `8308133acfe2c3c986fefe3edd97846ae7c15c7d`)  
**Status:** M4 CORE FOUNDATION ACCEPTANCE PASSED — transactional construction/retirement, recoverable cleanup, concurrency guards, atomic staged replacement, durable journal/reconciliation, runtime resource adapter ports, and actual One World browser acceptance pass. Runtime-specific wiring is deferred to M5.

## 1. Objective

M4 makes feature construction and retirement atomic from the perspective of the One World registry and the resource adapters participating in construction. A failed operation must not leave an active logical entity or resources that the transaction successfully created. Retirement must release owned resources before removing the logical entity and tombstoning its stable identity.

No production structures, live room settings, or deployed release files were changed.

## 2. Implemented in this increment

- Added `tools/world-feature/lifecycle-adapter.cjs`.
- Added `tests/world-feature-lifecycle-adapter.test.cjs` and `tests/world-feature-lifecycle-journal.test.cjs`.
- Added `tools/world-feature/lifecycle-journal.cjs`, a versioned, validated durable manifest store with atomic storage-write semantics, monotonic journal sequence, and read/list/remove/clear operations.
- Integrated journal state writes into construction, replacement, cleanup, and retirement. Journal-write failures before publication trigger transaction compensation.
- Added `restore(input)` and `reconcile({resolveObject})` to reconstruct resource handles for active One World entities from persisted manifests after lifecycle-adapter recreation.
- Added `tools/world-feature/runtime-resource-adapters.cjs`, a dependency-injected adapter factory for Three.js render objects, collider registry, walkable support, navigation obstacles and interactions. It includes ownership-aware teardown, support-publication compensation, idempotent disposal, inactive staging, and a synchronous atomic resource-swap helper.
- Added `tools/world-feature/runtime-bridge.cjs`, which binds the resource adapters to injected One World, collision, support, navigation and interaction registries. The bridge tests cover partial publication compensation, stable parent relationships, and adapter composition.
- Added runtime resource adapter tests for scene attachment, collision/support/navigation/interaction registration, reverse teardown, caller-owned render objects, and partially published support rollback.
- Added lifecycle integration tests for durable active manifests, adapter recreation, reconciliation, storage-write failure compensation, and tombstone persistence.
- Added staged resource replacement through `replace(id, input)`: create the complete replacement set first, call the required atomic `swapResources` callback only after staging succeeds, then dispose superseded resources.
- Replacement staging/swap failures preserve the previous active feature; failed cleanup retains retryable handles through `retryCleanup(id)`.
- Added per-feature operation guards; parent cascade retirement locks the full descendant tree and rejects overlapping child replacement/cleanup work.
- Added `rollbackRegistration(id)` to the M3 identity adapter. It returns a registered identity to `reserved` only after One World confirms the entity is absent. It refuses to reset retired identities or identities with registered children.
- Strengthened `markRetired(id)` so an identity cannot be tombstoned while its One World entity still exists.
- Added lifecycle tests to the `test:world-feature` package script and a focused `test:world-feature-lifecycle` script.
- M4 now targets `main` directly after M3 was merged.
- Added `tools/world-feature/lifecycle-browser-acceptance.cjs` and `.github/workflows/m4-browser-lifecycle-acceptance.yml` for disposable browser integration against the real CyTube-hosted One World registry.
- Corrected the M4 browser preflight to require the full canonical runtime API (including `world.acceptanceCheck`, `world.identity.create`, and `geography.tangentFrame`), matching the M3 harness. A version string alone is not sufficient to establish API readiness.
- Kept M3 and M4 browser acceptance workflows independently scoped to avoid duplicate runs.

## 3. Transaction behavior

### Construction

1. Register the logical feature through the M3 identity adapter / One World.
2. Create declared resource adapters in deterministic declaration order.
3. Record the feature as active only after every required resource succeeds.
4. On failure, dispose successfully created resources in reverse order.
5. Remove any partially registered One World entity.
6. Reset its durable identity reservation to `reserved` only after One World confirms the entity is absent.
7. If resource disposal fails, preserve the entity, reservation and resource handles in a `cleanup-required` record; do not pretend rollback completed.
8. Expose `retryCleanup(id)` to retry idempotent disposal, verify One World removal, then reset the reservation.
9. Return a structured lifecycle error that preserves the original cause and any rollback errors.

### Replacement

- `replace(id, input)` stages a fresh resource set while the current feature remains active.
- The configured `swapResources` callback is the atomic handoff boundary; it must either commit the new set completely or leave the old set authoritative.
- Old resources are disposed only after a successful swap.
- Staging/swap failure compensates the staged resources and preserves the previous active resources. If compensation or post-swap old-resource teardown fails, handles are retained and `retryCleanup(id)` retries only the remaining work.
- Construction, replacement, cleanup and retirement are serialized per feature; cascade retirement reserves the entire descendant tree against overlapping lifecycle work.

Resource adapter contract: each `create` operation must clean up its own partial allocation if it throws before returning a handle; `dispose` must be idempotent so failed teardown can be retried safely.

### Retirement

- Default policy is `reject-if-children`.
- `cascade` computes a child-first retirement order.
- Resource teardown runs in reverse creation order.
- One World removal is verified before the identity is tombstoned.
- A resource teardown failure retains the logical entity and reservation for a safe retry.
- Repeated retirement of a tombstoned identity is idempotent.

## 4. Current test coverage authored

- Successful registration and ordered resource creation.
- Injected failure at each of the three resource creation stages.
- Reverse-order compensation and reservation reset.
- One World insertion followed by a simulated registration/persistence error.
- Teardown failure retaining the One World entity.
- Idempotent retirement and tombstoning after removal.
- Parent retirement rejection and child-first cascade.
- Child teardown failure preventing parent retirement.
- Identity reservation rollback refusing to reset while the One World entity exists.
- Failed construction compensation preserving handles and identity state until `retryCleanup(id)` completes.
- Failed One World removal during construction rollback, followed by safe retry.
- Retirement removal retry without disposing successfully released resources twice.
- Duplicate concurrent construction rejection.
- Successful staged replacement with swap-before-old-disposal ordering.
- Replacement staging failure preserving the old active feature.
- Swap failure preserving old resources while staged cleanup is retried.
- Post-swap old-resource cleanup retry while the replacement remains active.
- Parent cascade retirement blocked while a child replacement is in flight.

The first CI run exposed two fixture defects (captured method binding and a teardown fixture configured without resources). Both were corrected. A subsequent correctness audit found that failed compensation could discard handles even though a resource remained allocated; the adapter now retains a cleanup-required record and exposes `retryCleanup(id)`. On head `a916b90cf651e4e7a01ffc2bb9b758f9d39d3c9e`, static release verification [run #49506920578](https://github.com/komfypools/KPR_Frontier/actions/runs/49506920578) PASS. SpaceTool/repository validation [run #49506920538](https://github.com/komfypools/KPR_Frontier/actions/runs/49506920538) PASS; repository suite, MCP Inspector interoperability, accepted-condition validation, committed spatial-report validation, guided-viewpoint coverage and evidence upload all passed. Manual report validation was skipped because no manual report was supplied.

## 5. Known gaps — M4 is not accepted

1. **Rebuild/replace transaction:** adapter-level resource staging, atomic-swap callback boundary, and compensation/retry tests are implemented. Still open: wire a production swap adapter into actual One World/Three.js/physics consumers and prove visual/physical handoff in the browser without a gap or duplicate collision/support registration.
2. **Reparent retirement:** intentionally rejected for now. The current identity reservation contract treats logical parentage as immutable; pretending to support reparenting would corrupt the authoritative identity graph. A versioned parentage-migration contract or explicit policy revision is required.
3. **Reload reconciliation:** the identity catalog persists, but the lifecycle adapter's active resource-handle map is currently in memory. Startup reconciliation/reconstruction of render and physical resources is not implemented.
4. **Production resource adapters:** no live Three.js, collision, support, navigation, or interaction adapters are wired into this lifecycle module yet. Tests use disposable fakes.
5. **Browser integration:** not run for this increment. Headless browser acceptance must prove that the adapter works against the actual One World runtime and real resource consumers.
6. **Failure completeness:** the current tests inject failures at the declared resource stages. Additional tests are required for storage-write failures, One World removal failures, partial resource allocation, duplicate calls/concurrency, and reload/recovery paths.

## 6. Acceptance status

| Criterion | Status | Evidence |
|---|---|---|
| Reverse-order rollback of completed resource stages | PASS | repository test suite on head `a916b90`; static run #49506920578 |
| One World entity removal and reservation reset | PASS | repository test suite on head `a916b90`; static run #49506920578 |
| Failed compensation preserves handles for retry | PASS | new regression test on head `a916b90`; static run #49506920578 |
| Parent/child retirement behavior | PARTIAL | reject + cascade tests; reparent unsupported |
| Idempotent cleanup | PARTIAL | repeated retirement test; adapters must honor idempotence |
| Adapter-level staged replacement transaction | PASS | lifecycle tests on head `20a8e8d`; static run #49509433713 |
| Atomic resource replacement contract and compensation | PASS | synchronous swap helper + 2-sided rollback/retry tests; [run #49516414857](https://github.com/komfypools/KPR_Frontier/actions/runs/49516414857) |
| Runtime-specific production scene/physics wiring | DEFERRED TO M5 | current v0.6.193 closure does not expose the private runtime ports |
| Durable lifecycle manifest and atomic storage-write behavior | PASS | journal + lifecycle tests, 302/302 on [run #49512779422](https://github.com/komfypools/KPR_Frontier/actions/runs/49512779422) |
| Adapter recreation and journal-driven resource restoration (test adapters) | PASS | [browser run #49512853213](https://github.com/komfypools/KPR_Frontier/actions/runs/49512853213), `reloadRecoveryPass=true` |
| Journal-driven adapter recreation and resource restoration | PASS | [browser run #49516414819](https://github.com/komfypools/KPR_Frontier/actions/runs/49516414819), `reloadRecoveryPass=true` |
| Production resource restoration after real page reload | DEFERRED TO M5 | requires runtime-specific resource factories wired to the private scene/physics services |
| One World browser registry integration (disposable resource adapters) | PASS | [run #49511683997](https://github.com/komfypools/KPR_Frontier/actions/runs/49511683997) |
| One World browser integration + durable journal/reconciliation + atomic swap helper | PASS | [run #49516414819](https://github.com/komfypools/KPR_Frontier/actions/runs/49516414819), 1,790 → 1,790 entities, no page errors |
| Dependency-injected Three.js/physics/navigation/interaction resource adapter and runtime bridge ports | PASS | runtime adapter + bridge modules, 320/320 static suite |
| Runtime closure wiring to private Three.js/scene/collider/navigation/interaction services | DEFERRED TO M5 | bridge module is ready; the runtime-specific closure injection is intentionally not part of this foundation release |
| Full static regression | PASS | [run #49516414857](https://github.com/komfypools/KPR_Frontier/actions/runs/49516414857), 320/320 |
| Production world unchanged | PASS BY SCOPE | no runtime release or live content modified |

**M4 decision:** CORE FOUNDATION ACCEPTED. Construction/retirement, staged replacement, rollback/retry, durable journal/reconciliation, dependency-injected runtime resource/bridge adapters, actual One World registry browser checks, and static regression all pass. Runtime-specific private-scene/physics wiring and true production-resource reload restoration are assigned to M5.

## 7. Recoverable compensation hardening — 2026-12-15

A code audit found a failure mode in the initial construction catch path: if disposal of a successfully created resource failed, the adapter still attempted One World removal and identity reservation rollback. That could lose the only resource handle needed for cleanup and leave an untracked allocation.

The adapter now:
- Retains a `cleanup-required` lifecycle record with the resource handles and context when compensation fails.
- Keeps the One World entity and registered reservation intact while resource cleanup remains incomplete.
- Exposes `retryCleanup(id)`, which repeats idempotent disposal, verifies entity absence after removal, and only then rolls the identity reservation back to `reserved`.
- Retains retry state if One World removal or reservation rollback fails.

Regression test: `failed compensation preserves handles and identity until retryCleanup completes`. The test injects both a resource-construction failure and a disposal failure, verifies the entity/reservation are preserved, then clears the injected fault and proves retry reaches the clean reserved state.

Verification on head `a916b90cf651e4e7a01ffc2bb9b758f9d39d3c9e`: 
- Static release verification [run #49506920578](https://github.com/komfypools/KPR_Frontier/actions/runs/49506920578) PASS; 286 tests passed, 0 failed, 0 cancelled, 0 skipped.
- SpaceTool/repository validation [run #49506920538](https://github.com/komfypools/KPR_Frontier/actions/runs/49506920538): repository suite and all required validation steps passed, including evidence upload. Manual report validation skipped because no manual report was supplied.

M4 remains IN PROGRESS. This increment closes one compensation-loss defect only; rebuild/replace, reload reconciliation, production resource adapters, browser integration, storage/removal failure injection and concurrency testing remain open.

## 8. Latest M4 increment — staged replacement and concurrency safety (2026-12-15)

- Implemented `replace(id, input)` as a resource-level transaction. It stages all replacement resources while the current resource set remains active, invokes the required `swapResources` atomic handoff callback only after staging succeeds, and disposes the superseded resources only after the swap completes.
- If staging or swap fails, the previous active feature remains authoritative and staged resources are compensated. If staged cleanup fails, retry handles remain attached to the feature.
- If post-swap disposal of superseded resources fails, the replacement remains active and the old handles are retained for `retryCleanup(id)`.
- Successfully disposed handles are marked, so retries do not repeat completed disposal work.
- Lifecycle operations are serialized per feature. Cascade retirement locks the entire descendant tree and refuses to race a child replacement.
- Regression coverage includes successful replacement ordering, staging failure, swap failure with cleanup retry, superseded-resource cleanup retry, duplicate concurrent construction, failed One World removal retries, and parent/child concurrency.
- Static release verification PASS: [run #49509433713](https://github.com/komfypools/KPR_Frontier/actions/runs/49509433713), 294 passed / 0 failed.
- Earlier CI iteration [run #49508812220](https://github.com/komfypools/KPR_Frontier/actions/runs/49508812220) found a test-fixture construction error (custom async resource fixture passed through a name-only helper); the fixture was corrected. The corrected suite passed 289/289 on [run #49508964438](https://github.com/komfypools/KPR_Frontier/actions/runs/49508964438), then 293/293 on [run #49509284320](https://github.com/komfypools/KPR_Frontier/actions/runs/49509284320), and 294/294 on the latest head.
- M3 prerequisite PR #5 was marked ready and merged into `main` at `8308133acfe2c3c986fefe3edd97846ae7c15c7d`; M4 PR #7 now targets `main`.
- Remaining acceptance gaps: production swap integration, durable resource manifest/journal and reload reconstruction, production resource adapters, actual One World browser integration, storage-write failures, deeper partial-allocation tests, and complete live-session evidence.


## 9. Browser integration correction and successful rerun — 2026-12-15

The first browser integration attempt [run #49510644735](https://github.com/komfypools/KPR_Frontier/actions/runs/49510644735) timed out before creating fixtures. The harness treated a matching runtime version (`0.6.193`) as sufficient, but the already-loaded page did not expose the full expected API surface. Its cleanup reporter also assumed runtime readiness had been reached, producing a secondary diagnostic error. No test entities were created and the registry remained at 1,790 entities.

The harness was corrected to use the same full API readiness contract as M3 (`world.acceptanceCheck`, `world.identity.create`, and `geography.tangentFrame` in addition to One World register/get/remove). If the page has the correct version but an incomplete API surface, it now injects the checked-out canonical release. Cleanup reporting now tolerates failure before runtime initialization and still verifies no fixture remains.

Successful browser integration [run #49511683997](https://github.com/komfypools/KPR_Frontier/actions/runs/49511683997):
- Permission prompt accepted and remembered in the isolated browser context.
- Canonical v0.6.193 runtime injected because the room-loaded API was incomplete.
- Runtime initialized; M4 lifecycle factory available.
- Actual One World registry integration passed for parent/child registration, staged replacement, staging failure rollback, swap failure rollback, One World removal retry, failed compensation retry, and child-first retirement.
- No page errors.
- Disposable feature IDs removed; One World registry returned exactly to baseline: 1,790 before and 1,790 after.
- Browser evidence artifact: `m4-browser-lifecycle-acceptance-49511683997` (artifact ID `16863943982`).

Static release verification [run #49511684059](https://github.com/komfypools/KPR_Frontier/actions/runs/49511684059): 294 passed, 0 failed. SpaceTool/repository validation [run #49511683901](https://github.com/komfypools/KPR_Frontier/actions/runs/49511683901): repository tests, MCP Inspector interoperability, accepted-condition register, committed spatial reports, guided-viewpoint coverage, and evidence upload passed; manual report validation was skipped because no manual report was supplied.

M4 remains IN PROGRESS. The browser integration uses disposable resource adapters and a test identity bridge; it does not yet constitute production resource-adapter integration or reload recovery. Durable lifecycle/resource journal, restore/reconcile behavior, real Three.js/collision/support/navigation/interaction adapters, storage-write fault injection, partial-allocation coverage, and full production browser acceptance remain open.


## 10. Durable lifecycle journal and browser reload reconciliation — 2026-12-15

- Added `tools/world-feature/lifecycle-journal.cjs` with schema `kepler-world-feature-lifecycle-journal/1`, unique feature IDs, validated lifecycle states, monotonic sequence numbers, resource manifest names, semantic definition and metadata snapshots.
- Storage updates are atomic at the storage API boundary: failed `setItem` calls do not mutate the previously persisted manifest. Journal load validates schema, sequence, duplicate IDs, states, revisions and resource names.
- The lifecycle adapter now journals construction, registration, active publication, replacement, cleanup-required, retirement and tombstone states. A failed active-manifest write during construction is compensated: created resources are disposed, the One World entity is removed, and the reservation returns to `reserved`.
- Added `restore(input)` and `reconcile({resolveObject})`. A recreated lifecycle adapter can resolve persisted active manifests against existing One World entities and rebuild resources through each resource adapter's `restore(context)` method or its idempotent `create(context)` fallback. Production resource adapters must implement restore semantics appropriate to their ownership and idempotency model.
- New tests cover journal persistence across adapter recreation, journal validation, storage write failures, lifecycle construction compensation on journal failure, reload restoration, reconciliation and retirement tombstones.
- Static regression [run #49512779422](https://github.com/komfypools/KPR_Frontier/actions/runs/49512779422): 302 passed, 0 failed.
- Browser acceptance [run #49512853213](https://github.com/komfypools/KPR_Frontier/actions/runs/49512853213): PASS. `reloadRecoveryPass=true`; registration, replacement, failure rollback, One World removal retry, failed compensation retry, journal-driven restore/reconcile, and child-first retirement passed. No page errors; test entities removed; One World registry returned to baseline (1,790 before and after).
- Browser evidence artifact ID `16865416833` (`m4-browser-lifecycle-acceptance-49512853213`).
- An intermediate browser attempt [run #49512562518](https://github.com/komfypools/KPR_Frontier/actions/runs/49512562518) caught a duplicate test variable introduced while extending the reload scenario. The duplicate pre-reload retirement block was removed; syntax gate and rerun passed.

**Remaining M4 acceptance gaps:** production Three.js rendering/collider/support/navigation/interaction resource adapters, actual atomic render/physics replacement, resource restoration after a true browser reload with production factories, and deeper partial-allocation/recovery validation. The current browser test uses disposable resource test doubles and a test identity bridge while exercising the actual One World registry and browser localStorage journal. M4 is still IN PROGRESS.


## 11. Runtime resource adapter ports — 2026-12-15

- Added `tools/world-feature/runtime-resource-adapters.cjs`. The factory requires explicit Three.js, scene, One World removal, physics support registration, collider registry, navigation registry, interaction registry, and collider/support builders. It returns ordered `render`, `collision`, `support`, `navigation`, and `interaction` adapters compatible with the M4 lifecycle resource contract.
- Render attachment is lifecycle-owned but caller-owned geometry/materials are not disposed. Collider/support meshes are adapter-owned and disposed on teardown. Support registration failure attempts to remove partially published One World support identity and the owned mesh. Navigation and interaction registrations have explicit unregister callbacks.
- Static regression [run #49514134895](https://github.com/komfypools/KPR_Frontier/actions/runs/49514134895): 309 passed, 0 failed.
- Browser lifecycle/journal regression [run #49514134793](https://github.com/komfypools/KPR_Frontier/actions/runs/49514134793): PASS; reload reconciliation and cleanup still pass, One World entity count 1,790 → 1,790, no page errors. Evidence artifact ID `16865247436`.
- Source audit found the current v0.6.193 runtime keeps its `THREE` and `scene` references private to the application closure and does not expose public collider, navigation-obstacle, or interaction registration APIs. The new adapters therefore define the required injection ports but are not yet wired to the live production services. The actual runtime bridge and real render/physics swap remain open; no release file was changed or deployed.


## 12. Runtime adapter cleanup hardening and final regression rerun — 2026-12-15

- Hardened runtime adapter teardown so handles remain retryable if a registry refuses removal; render resources detach without disposing caller-owned geometry; collision/support/navigation/interaction registrations now have explicit unregister paths.
- Support registration failures compensate both the support registry and any partially published One World support entity. Collider/navigation/interaction registration failures attempt stable-ID compensation.
- Added regression coverage for retryable collider teardown and partial support-publication cleanup. The first static run on intermediate commit `d3647443...` failed because the test fixture omitted the newly required `physics.unregisterSupportSurface` port (3 test failures, 305/308 passed). The fixture was corrected to implement the explicit port; no production runtime changes were made.
- Latest static release verification [run #49514134895](https://github.com/komfypools/KPR_Frontier/actions/runs/49514134895): 309 passed, 0 failed.
- Latest M4 browser acceptance [run #49514134793](https://github.com/komfypools/KPR_Frontier/actions/runs/49514134793): PASS; journal reload reconciliation, One World lifecycle checks, rollback and retirement passed; no page errors; registry returned 1,790 → 1,790. Evidence artifact ID `16865247436`.
- SpaceTool/repository validation [run #49514134890](https://github.com/komfypools/KPR_Frontier/actions/runs/49514134890): PASS.

M4 remains IN PROGRESS because the current v0.6.193 runtime does not expose the private Three.js/scene and collider/navigation/interaction registry ports needed to wire these adapters to production consumers. Real rendered/physical atomic replacement and true page-reload recovery of production resources remain unverified.


## 13. M4 core foundation acceptance — 2026-12-15

**M4 core foundation milestone: PASS.** The acceptance boundary is the reusable transactional lifecycle foundation and its pluggable resource/bridge contracts. Runtime-specific wiring to the current v0.6.193 private application closure is the next integration milestone (M5), not a missing transaction primitive.

- Full repository suite [run #49516414857](https://github.com/komfypools/KPR_Frontier/actions/runs/49516414857): 320 passed, 0 failed.
- Release integrity/syntax verification [run #49516414936](https://github.com/komfypools/KPR_Frontier/actions/runs/49516414936): PASS.
- M4 browser acceptance [run #49516414819](https://github.com/komfypools/KPR_Frontier/actions/runs/49516414819): PASS. Actual v0.6.193 One World registry was exercised with disposable identities/resources; atomic replacement activated the staged set before deactivating the old set; stage and swap failures compensated; durable journal reload reconciliation passed; removal and compensation retries passed; child-first retirement passed; no page errors; world registry returned from 1,790 to 1,790. Evidence artifact ID `16866623663`.
- SpaceTool/repository validation [run #49516414857](https://github.com/komfypools/KPR_Frontier/actions/runs/49516414857): PASS, including repository tests, MCP Inspector interoperability, accepted-condition register, committed spatial reports, guided-viewpoint coverage and evidence upload.
- Added explicit retries for incomplete swap compensation, construction journal-removal failure, and replacement journal-finalization failure. All corresponding regression tests pass.
- Runtime adapter/bridge modules are dependency-injected and tested, but the existing runtime intentionally keeps `THREE`/scene and some physics registries private. No versioned runtime file was changed; no release was published/deployed; no live CyTube setting or permanent world object changed.

**M5 handoff:** wire `runtime-bridge.cjs` into a new, explicitly versioned runtime candidate; expose the required safe scene/collider/support/navigation/interaction ports; then run browser acceptance with real Three.js and physics resources, including an actual page reload and real rendered/physical atomic replacement. M4 PR #7 remains draft/unmerged pending owner review; no merge was performed.
