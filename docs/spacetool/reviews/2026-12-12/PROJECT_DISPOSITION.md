# Project disposition — Grok reviews 2026-12-12

This document records **project-owned** disposition of findings from the external Grok reviews in this package. It does not rewrite the external reports.

Status values: `fixed` · `accepted` · `deferred` · `rejected` · `open`

Update this file when a finding is addressed; leave the external reports unchanged.

## Viewpoint coverage review (`7e741b4`)

| ID | Finding (summary) | Disposition | Notes / commit |
|----|-------------------|-------------|----------------|
| H1 | `poseDifference` did not re-normalize quaternions | fixed | Normalized in later commits; covered by unit test at MCP review baseline |
| H2 | No capture-time preflight | fixed | `tools/spacetool/capture-preflight.cjs` + runner integration |
| H3 | CI green while coverage FAIL under-communicated | fixed | Step summary prints audit status and grouped codes |
| M1 | Greedy distinct-pose clustering | fixed | Connected-component semantics + unit test |
| M2 | Inspect-before-screenshot temporal skew | open | Dual-sample / atomic snapshot not yet implemented |
| M3 | Latest-only without historical best-valid | deferred | Intentional current policy; dual status optional later |
| M4 | Missing pose only WARNING | accepted | Keep as warning until release gate policy defined |
| L1 | 1 m / 2° thresholds under-documented | open | Document rationale in guided-viewpoints docs |

## MCP + preflight review (`4e6e571`)

| ID | Finding (summary) | Disposition | Notes / commit |
|----|-------------------|-------------|----------------|
| H1 | MCP interop only via custom JSON-RPC client | open | Official Inspector smoke still recommended |
| H2 | Strict modern `_meta` on every request | accepted | Document request template; behavior intentional |
| M1 | Inspect-before-screenshot temporal skew | open | Same as coverage M2 |
| M2 | Malformed historical JSON silently skipped in preflight | open | Warn or strict mode recommended |
| M3 | Override easy to confuse with acceptance | open | Coverage summary should call out OVERRIDDEN |
| M4 | Campaign reset runbook missing | open | Document in GUIDED_VIEWPOINTS_V2 |

## Authoritative signals

- Repository tests and live capture validation remain authoritative over external review conclusions.
- Coverage audit status on archived evidence remains **FAIL** until a clean guided-viewpoint campaign is captured with distinct measured poses.
