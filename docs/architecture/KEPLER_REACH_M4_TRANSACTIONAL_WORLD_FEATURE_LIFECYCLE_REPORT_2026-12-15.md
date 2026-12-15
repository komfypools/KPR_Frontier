# M4 Transactional World Feature Lifecycle — Engineering Report

**Date:** 2026-12-15  
**Repository:** `komfypools/KPR_Frontier`  
**Work branch:** `m4-transactional-world-feature-lifecycle`  
**Base:** `m3-browser-runtime-acceptance`  
**Status:** IN PROGRESS — initial transaction boundary implemented; acceptance not yet met

## 1. Objective

M4 makes feature construction and retirement atomic from the perspective of the One World registry and the resource adapters participating in construction. A failed operation must not leave an active logical entity or resources that the transaction successfully created. Retirement must release owned resources before removing the logical entity and tombstoning its stable identity.

No production structures, live room settings, or deployed release files were changed.

## 2. Implemented in this increment

- Added `tools/world-feature/lifecycle-adapter.cjs`.
- Added `tests/world-feature-lifecycle-adapter.test.cjs`.
- Added `rollbackRegistration(id)` to the M3 identity adapter. It returns a registered identity to `reserved` only after One World confirms the entity is absent. It refuses to reset retired identities or identities with registered children.
- Strengthened `markRetired(id)` so an identity cannot be tombstoned while its One World entity still exists.
- Added lifecycle tests to the `test:world-feature` package script and a focused `test:world-feature-lifecycle` script.
- Extended static verification workflow triggers to cover the stacked M4 pull request against the M3 integration branch.

## 3. Transaction behavior

### Construction

1. Register the logical feature through the M3 identity adapter / One World.
2. Create declared resource adapters in deterministic declaration order.
3. Record the feature as active only after every required resource succeeds.
4. On failure, dispose successfully created resources in reverse order.
5. Remove any partially registered One World entity.
6. Reset its durable identity reservation to `reserved` only after One World confirms the entity is absent.
7. Return a structured lifecycle error that preserves the original cause and any rollback errors.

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

The first CI run exposed two fixture defects (captured method binding and a teardown fixture configured without resources). Both were corrected and the complete rerun passed. CI evidence: static release verification [run #49505697534](https://github.com/komfypools/KPR_Frontier/actions/runs/49505697534) PASS; 285 tests passed, 0 failed. SpaceTool/repository validation [run #49505697319](https://github.com/komfypools/KPR_Frontier/actions/runs/49505697319) PASS, including the repository suite, MCP Inspector interoperability, accepted-condition validation, committed spatial-report validation and guided-viewpoint coverage. Manual report validation was skipped because no manual report was supplied.

## 5. Known gaps — M4 is not accepted

1. **Rebuild/replace transaction:** not implemented. A safe rebuild must stage replacement resources, preserve the old working feature until the replacement is ready, and compensate if the swap fails.
2. **Reparent retirement:** intentionally rejected for now. The current identity reservation contract treats logical parentage as immutable; pretending to support reparenting would corrupt the authoritative identity graph. A versioned parentage-migration contract or explicit policy revision is required.
3. **Reload reconciliation:** the identity catalog persists, but the lifecycle adapter's active resource-handle map is currently in memory. Startup reconciliation/reconstruction of render and physical resources is not implemented.
4. **Production resource adapters:** no live Three.js, collision, support, navigation, or interaction adapters are wired into this lifecycle module yet. Tests use disposable fakes.
5. **Browser integration:** not run for this increment. Headless browser acceptance must prove that the adapter works against the actual One World runtime and real resource consumers.
6. **Failure completeness:** the current tests inject failures at the declared resource stages. Additional tests are required for storage-write failures, One World removal failures, partial resource allocation, duplicate calls/concurrency, and reload/recovery paths.

## 6. Acceptance status

| Criterion | Status | Evidence |
|---|---|---|
| Reverse-order rollback of completed resource stages | AUTHORED / NOT CI VERIFIED | lifecycle unit tests |
| One World entity removal and reservation reset | AUTHORED / NOT CI VERIFIED | lifecycle + identity tests |
| Parent/child retirement behavior | PARTIAL | reject + cascade tests; reparent unsupported |
| Idempotent cleanup | PARTIAL | repeated retirement test; adapters must honor idempotence |
| Rebuild transaction | NOT IMPLEMENTED | — |
| Durable lifecycle/resource recovery | NOT IMPLEMENTED | — |
| Actual One World/browser integration | NOT RUN | — |
| Full static regression | PASS | [run #49505697534](https://github.com/komfypools/KPR_Frontier/actions/runs/49505697534), 285/285 |
| Production world unchanged | PASS BY SCOPE | no runtime release or live content modified |

**M4 decision:** remain IN PROGRESS. Do not promote this increment to acceptance until rebuild, reload reconciliation, all failure-injection cases, real One World integration, and full static/browser regression pass.
