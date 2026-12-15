# KEPLER REACH M5 Runtime Bridge Integration — Engineering Report

**Date:** 2026-12-15  
**Repository:** `komfypools/KPR_Frontier`  
**Candidate:** `v-0-6-XXX/KEPLER-REACH_v0.6.194.js`  
**PR:** [#7 — M4 transactional World Feature lifecycle](https://github.com/komfypools/KPR_Frontier/pull/7)  
**Status:** IN PROGRESS — implementation candidate committed; automated acceptance NOT RUN

## 1. Objective

Connect the M4 dependency-injected World Feature runtime bridge to the actual private Three.js/One World runtime closure without creating a second entity registry, scene, collider list, support solver, or physics authority.

## 2. Source audit

The audited v0.6.193 source blob on `main` was `db297333d5616f54599effd3d48461f6757bd672`.

Confirmed runtime boundaries:
- `THREE` and `scene` are private variables in the application closure and become available only after asynchronous renderer initialization.
- `solidColliders` and `walkableSurfaces` are private arrays used by the existing movement/support systems.
- `registerPhysicalWorldEntity` publishes physical role tags into the authoritative One World registry.
- `removeWorldEntity` removes One World records and cleans matching collider/support array membership, collision-cache state, and physical-body records.
- `registerWalkableSurface` publishes support identity through the existing WorldService and support array.
- There is no separate public navigation-obstacle registry or interaction-volume registry exposed by v0.6.193. The M4 bridge's navigation/interaction marker entities therefore publish stable One World identities/tags and inherit owner transforms; they must not be misrepresented as a separate navigation solver or action-execution service.

## 3. M5 implementation candidate

Created `v0.6.194` as an unpublished candidate. It adds `world.features.runtimePorts()`, schema `kepler-world-feature-runtime-ports/1`, which is available only after the actual Three.js scene is initialized.

The ports provide the M4 bridge with the actual closure-owned:
- Three.js namespace and scene;
- authoritative collider and support arrays;
- One World physical registration/removal functions;
- walkable-surface registration;
- collision broadphase invalidation that resets the existing runtime cache/index rather than creating another one;
- read-only diagnostics for scene readiness, collider/support counts, entity count and index frame.

The existing M4 browser acceptance harness now injects the real bridge/resource-adapter modules and attempts a production-runtime scenario using actual Three.js meshes/groups:
1. register/unregister a real collider against the movement collider array and One World;
2. register/unregister a real support mesh against the support array and One World;
3. publish/remove navigation and interaction marker identities under an owner;
4. create real render/collision/support resources;
5. stage replacement resources and execute the M4 synchronous atomic swap;
6. dispose all old/new resources and verify One World and physics-array counts return to baseline.

No parallel registry is introduced. No permanent Haven feature is created.

## 4. Verification status

| Check | Status | Evidence |
|---|---|---|
| Source seam audit | PASS | v0.6.193 source blob and exact closure/function locations inspected |
| Candidate file creation | PASS | v0.6.194 committed on the existing M4 PR branch |
| Release integrity test updated | PASS — code committed | Expects v0.6.194, preserves v0.6.193, checks runtime-port contract |
| Browser acceptance harness extended | PASS — code committed | Production Three.js/One World scenario added |
| Harness bundle newline escaping | FIXED by source inspection | Corrected before attempting acceptance |
| JavaScript syntax / repository test suite | NOT RUN | No new GitHub Actions run was returned for the candidate commits |
| Actual browser/Three.js runtime acceptance | NOT RUN | No execution evidence yet |
| True reload reconstruction of production resources | NOT RUN | Remains an acceptance requirement |
| Dedicated navigation solver/action registry integration | BLOCKED / NOT EXPOSED | Current runtime does not expose dedicated registries; marker publication is not equivalent |

The browser workflow was updated to check the candidate source and run on candidate-branch pushes as well as PR updates. The GitHub Actions run lookup returned no run for the latest workflow commit, so no green status is claimed.

## 5. Safety and release boundary

- v0.6.194 exists only on the existing draft PR branch.
- No merge, release publication, jsDelivr publication, CyTube External Javascript URL change, or live deployment occurred.
- No permanent Haven world content was changed.
- PR #7 remains draft and unmerged.

## 6. M5 exit criteria still outstanding

1. Obtain an actual successful syntax/repository Actions run on the candidate head.
2. Run the production browser acceptance and inspect its JSON evidence; fix and rerun every failure.
3. Prove collider registration is visible to the real movement collision query and removed from all caches/indexes.
4. Prove support registration is visible to the actual actor support query and removed after teardown.
5. Prove atomic replacement preserves old resources on staged failure and leaves no collider/support/render leaks on swap failure.
6. Perform an actual browser reload and reconstruct production render/collider/support resources from the durable journal using the new runtime's factories.
7. Resolve whether navigation and interaction markers are sufficient for the intended runtime consumers or whether additional actual consumer APIs must be introduced.
8. Re-run all repository, release-integrity, browser and SpaceTool validations; accept M5 only when evidence supports every required gate.

**Conclusion:** M5 has moved from source-audit-only to an implemented integration candidate. It is not accepted. The next action is execution of the candidate workflows and iterative correction from their concrete results.
