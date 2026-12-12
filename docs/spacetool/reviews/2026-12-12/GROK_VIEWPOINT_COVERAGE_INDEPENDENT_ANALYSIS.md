# SpaceTool Guided Viewpoint Coverage — Independent Analysis Report

**Reviewer / model:** Grok (xAI), Grok 4.5  
**Date (UTC):** 2026-12-12  
**Review commit:** `7e741b48479efefe196e8c68277b413f5d71c476`  
**Companion document:** `SPACETOOL_VIEWPOINT_COVERAGE_EXECUTION_REPORT.md` (factual execution evidence)

---

## Executive verdict

**Sound with caveats.**

The coverage audit correctly detects the real evidence-quality failure present in the archived captures (six required labels, only one distinct measured camera pose, two captures without usable pose). Unit tests are green and cover the most important failure modes. Path safety, screenshot hash verification, and honest interpretation text are thoughtfully designed.

However, several engineering issues reduce reliability or operator clarity (some later fixed at MCP-preflight baseline):

1. Pose comparison assumed unit quaternions inside `poseDifference` without re-normalizing (latent false-negative risk).
2. Distinct-pose counting was greedy single-pass clustering (later upgraded to connected components).
3. CI treated audit FAIL as advisory; step summary originally only printed counts.
4. No preflight prevented operators from archiving duplicate poses (later added).
5. Camera pose is sampled by `inspect()` before the screenshot; a moving camera can desynchronize pose metadata from the image.

None of these made the FAIL result on the archive wrong. The tool is useful; it needs process and hardening for use as a hard quality gate.

---

## Findings by severity

### Critical

*None confirmed that would invert the current FAIL/PASS outcome on the archived data.*

### High

**H1 — `poseDifference` does not re-normalize quaternions**  
- **Where:** `tools/spacetool/viewpoint-coverage.cjs` → `poseDifference`, `normalizeQuaternion`, `poseOf`.  
- **Scenario:** Non-unit quaternion inputs yield incorrect angular distance (experiment: unnormalized opposite-sign pair ≈ 36.4° instead of 0°).  
- **Impact:** Potential false distinct pose.  
- **Status at later baseline:** Fixed and unit-tested.

**H2 — No capture-time preflight**  
- Operators can archive mislabeled duplicate poses; evidence is immutable.  
- **Status at later baseline:** `capture-preflight.cjs` blocks before write.

**H3 — CI green while coverage status is FAIL is under-communicated**  
- **Status at later baseline:** Step summary prints audit status and grouped codes.

### Medium

**M1 — Distinct-pose count used greedy non-transitive clustering**  
- **Status at later baseline:** Connected-component semantics.

**M2 — Pose sampled before screenshot (temporal skew)**  
- Still open at MCP-preflight review.

**M3 — Latest-only policy discards older valid evidence without fallback**  
- Design choice; dual latest/best-valid optional later.

**M4 — Missing pose is only a warning while duplicate pose is an error**  
- Acceptable until release-gate policy is defined.

### Low / Informational

- Defaults 1 m / 2° plausible but under-documented.
- FOV/projection/viewport not part of pose identity.
- Interpretation block is excellent — keep it.
- Path safety and plan validation are solid.
- Unit tests are representative of real report shapes.

---

## False-positive / false-negative analysis

| Risk | Assessment |
|------|------------|
| FP: distinct views flagged duplicate | Unlikely at 1 m / 2° unless intentional viewpoints are truly that close. |
| FN: same view not flagged | Possible with non-unit quaternions (H1, later fixed) or orientation beyond 2° with similar framing. |
| FP: hash mismatch on benign re-encode | Correct integrity failure. |
| FN: different hash as different viewpoint | **Avoided** by design and tests. |

---

## Assessment of the six-viewpoint workflow

Clear separation of guided label vs measured pose. Immutable timestamped artifacts. Audit catches the production failure mode. Remaining gaps: mechanical enforcement at capture time (later added), per-viewpoint framing envelopes, operator remediation docs.

---

## CI behavior and advisory FAIL semantics

Advisory mode is acceptable while the archive is known-bad. Must not be mistaken for “coverage is fine.” Recommend prominent status in step summary (later done) and optional blocking workflow input later.

---

## Security and reliability

Path traversal mitigated; SHA-256 checked against bytes; writes use `wx`; no credentials in coverage artifacts. No critical security defect in the coverage audit path.

---

## Test gaps and recommended regressions

1. Non-unit quaternion duplicate detection (later added).  
2. Non-transitive cluster connected components (later added).  
3. Equal timestamps selection stability.  
4. Malformed timestamp handling.  
5. Screenshot path absolute / `../` rejection.  
6. CLI exit codes for FAIL vs WARNING-only.

---

## Camera-pose preflight — recommended minimal design

(Later implemented in campaign-scoped form.) Distinctness checks before archive; override ≥10 chars recorded but does not suppress coverage FAIL; no hard-coded world coordinates required for v1.

---

## Prioritized remediation plan

### P0 (later largely done before MCP review)
1. Normalize quaternions in `poseDifference`.  
2. Improve CI step summary.  
3. Capture-time preflight.

### P1
4. Latest + best-valid historical evidence.  
5. Document thresholds and clustering semantics.  
6. Dual-sample or atomic pose+screenshot.

### P2
8. Optional framing envelopes.  
9. Optional blocking coverage gate.  
10. Uniform `findings[]` in coverage JSON.

---

## What should remain unchanged

- Separation of guided label vs measured pose.  
- Honest interpretation limitations.  
- Screenshot hash as integrity evidence only.  
- Immutable timestamped artifacts.  
- Read-only coverage audit.  
- Advisory default until a clean six-pose set exists.

---

## Questions requiring human / live-world input

1. Were identical-pose captures intentional?  
2. Why do railway-corridor and terrain-perimeter lack pose?  
3. What physical separation should “distinct viewpoint” mean on Haven?  
4. Should a newer incomplete capture invalidate older good evidence?  
5. When should coverage become a blocking CI gate?

---

## Confirmed defects vs design preferences

| Item | Class |
|------|--------|
| Non-renormalizing `poseDifference` | Confirmed defect (later fixed) |
| Advisory CI without prominent FAIL text | Process/UX defect (later improved) |
| No preflight | Missing control (later added) |
| Greedy distinct count | Approximate metric (later fixed) |
| Latest-only without fallback | Design choice |
| 1 m / 2° defaults | Design choice — document |
| Pose-before-screenshot ordering | Reliability risk — still open |

---

*End of Independent Analysis Report.*
