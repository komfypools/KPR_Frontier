# KEPLER REACH Clean-Slate Built-Environment Reset — Decision Record

**Date:** 2026-12-13  
**Authority:** Architecture-owner direction in project conversation  
**Repository:** `komfypools/KPR_Frontier`  
**Status:** Direction accepted; reset execution remains gated by M7/M8 and a recoverable reset plan.

## 1. Decision

The existing built environment is legacy content. The project direction is to retire it and create a new Haven built environment from a clean slate rather than preserve existing structures as permanent production content.

This supersedes earlier language that treated existing built structures as content to preserve or replace one-for-one. Existing surveys, spatial captures, screenshots, reports, manifests, source releases and measurements remain immutable reference evidence. They are not a mandate to reproduce the old structures or inherit their dimensions and placements.

## 2. Working scope

For planning purposes, “existing structures” means existing authored or constructed built-environment content, including buildings, settlements, rail/transport structures, stations, bridges, port/spaceport facilities, platforms and related constructed props.

Planetary bodies, terrain systems, natural geography, procedural natural features, fauna/flora and core runtime systems are not included in this retirement scope unless separately identified and approved. The exact object inventory and any exceptions must be recorded before reset execution.

## 3. Execution boundary

This decision does **not** authorize immediate deletion from a live world. Retirement occurs only after:

1. M1 source/API audit is accepted.
2. M2–M7 establish and verify the canonical feature contract, validator, identity/coordinate adapter, transactional lifecycle, physical registration and a disposable vertical slice.
3. M8 approves the new Haven master plan and clean-slate content packages.
4. The reset manifest identifies the complete legacy built-content scope, dependencies, retained exceptions and expected post-reset inventory.
5. A recoverable snapshot/restore point and rollback procedure are verified.
6. The reset is executed in a controlled batch and the post-reset inventory is independently checked.

No legacy structure is to be individually repaired merely to keep it. No replacement is required to preserve a legacy structure's exact shape, coordinates or identity. New content receives new stable IDs; retired IDs are never reused.

## 4. Evidence and migration policy

- Preserve all prior versioned runtime releases and source history.
- Preserve surveys and runtime captures as evidence, including uncertainty and coverage limitations.
- Treat legacy coordinates and dimensions as observations, not authoritative design inputs.
- Record each retired structure or group in a reset manifest with its legacy identifier, evidence references, retirement status and any replacement package reference.
- Keep the reset reversible until the new baseline passes its agreed acceptance checks.

## 5. Milestone effect

- M1 acceptance authorizes M2 implementation.
- M2–M8 remain required architecture and design gates.
- M9 is redefined as **Clean-slate built-environment reset and rebuild**, not one-for-one legacy migration.
- No production-world deletion occurs as part of M2 or other isolated architecture/test work.
