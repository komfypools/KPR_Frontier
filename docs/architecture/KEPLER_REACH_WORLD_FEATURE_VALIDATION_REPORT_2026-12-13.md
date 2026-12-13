# KEPLER REACH World Feature Validation Report

**Date:** 2026-12-13  
**Contract:** `kepler-world-feature/1`  
**Validator:** `tools/world-feature/semantic-validator.cjs`  
**Focused tests:** `tests/world-feature-semantic-validator.test.cjs`  
**Status:** M2 accepted by architecture owner on 2026-12-13; full-suite verification includes run #907.

## Commands

Run the focused tests:

```sh
npm run test:world-feature
```

Validate a feature catalog:

```sh
npm run world-feature:validate -- path/to/catalog.json
```

Emit machine-readable JSON:

```sh
npm run world-feature:validate -- path/to/catalog.json --json
```

Exit codes:
- `0`: catalog is valid.
- `1`: catalog parsed, but one or more semantic rules failed.
- `2`: command usage or input-file/JSON parsing failure.

The CLI accepts either a JSON array of features or an object containing a `features` array. Each validation finding includes `path`, `ruleId`, `severity` and an actionable `message`.

## Validated contract

### Single-feature checks
- Required top-level, transform, bounds, physical-role and lifecycle fields.
- Rejection of unknown fields at the contract-controlled levels.
- Canonical schema version, feature kind, body ID, coordinate frame and metre units.
- Stable ID syntax, non-empty bounded names and positive integer versions.
- Frame agreement between feature, transform and bounds.
- Finite 3D position and bounds vectors.
- Normalized rotation quaternions (tolerance 1e-6).
- Positive scale and positive OBB half-extents.
- Ordered AABB minima/maxima.
- OBB exact field shape and normalized orientation.
- Physical component ID, role, owner ID and optional required flag.
- Lifecycle state, removal policy and optional transaction ID.

### Whole-catalog checks
- Globally unique feature IDs.
- Exactly one root feature for each represented body; only `body` features may be roots.
- No body feature may itself have a parent.
- Parent existence, no self-parenting, no cross-body parentage and no parent cycles.
- Globally unique physical component IDs.
- Every physical component owner must reference a feature in the same catalog.
- Catalog validity is independent of feature input order.

## Fixture coverage

- `tests/fixtures/world-feature/valid-catalog.json`: valid Haven body plus nested district.
- `tests/fixtures/world-feature/invalid-cycle-catalog.json`: invalid parent cycle.
- `tests/fixtures/world-feature/malformed.json`: malformed JSON parser path.

The CLI tests verify valid JSON output, actionable invalid-catalog findings, and exit codes 0, 1 and 2.

## Verification evidence

- Full repository static verification: [run #903](https://github.com/komfypools/KPR_Frontier/actions/runs/49171583780) — **PASS**, 218 tests passed, 0 failed.
- Follow-up documentation verification: [run #905](https://github.com/komfypools/KPR_Frontier/actions/runs/49171663631) — **PASS**, 218 tests passed, 0 failed; release integrity and syntax checks completed successfully.
- Post-acceptance verification: [run #907](https://github.com/komfypools/KPR_Frontier/actions/runs/49175738795) — **PASS**, 218 tests passed, 0 failed; release integrity and syntax checks completed successfully.
- Earlier full-suite baseline: [run #898](https://github.com/komfypools/KPR_Frontier/actions/runs/49171489271) — **PASS**, 214 tests passed, 0 failed.

## Important scope limitations

This is a definition/catalog validator, not a live runtime validator. It does not:
- Reserve or register IDs in the running One World registry.
- Generate feature IDs or prove that an external authoring tool did not derive them from array position or mutable coordinates. IDs are caller-supplied immutable identifiers; the M3 identity adapter must own deterministic ID reservation and persistence policy.
- Verify that a frame transform is physically meaningful or that an ENU origin exists and is versioned.
- Calculate world-space bounds through a nested or rotating parent graph.
- Prove mesh-level collision, support, navigation or visual correctness.
- Allocate or tear down runtime resources.
- Prove rollback, idempotent removal or leak-free lifecycle behavior.

These are intentionally assigned to M3–M7. A valid catalog means the authored definitions satisfy the current v1 structural and semantic contract only.

## Current milestone result

M2 has a working validator, positive/negative fixtures, CLI behavior and passing repository CI. The architecture owner accepted the v1 contract and this report on 2026-12-13; M3 identity and coordinate/transform adapter work is authorized.
