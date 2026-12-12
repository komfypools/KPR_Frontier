# SpaceTool Guided Viewpoint Coverage — Execution Report

**Reviewer / model:** Grok (xAI), Grok 4.5  
**Date (UTC):** 2026-12-12  
**Review type:** Independent execution (Phase 1 only)  
**Repository:** https://github.com/komfypools/KPR_Frontier  
**Review commit (exact):** `7e741b48479efefe196e8c68277b413f5d71c476`  
**Commit subject:** `Fix screenshot coverage assertion`

---

## 1. Environment

| Item | Observed value |
|------|----------------|
| OS | Linux 6.12.8 x86_64 (`Linux hds-evfwowpvclsi 6.12.8 #1 SMP Tue Dec 1 22:22:54 UTC 2026 x86_64`) |
| Node.js | v24.15.0 |
| npm | 11.12.1 |
| Working copy | Disposable clone at `/tmp/KPR_Frontier_review` (detached HEAD at review commit) |
| Dependencies | No `package-lock.json`; `npm ci` failed. Project has no production dependencies. `npm install --no-save` reported “up to date, audited 1 package”. Tests and tools run on built-in Node modules only. |
| Playwright | Not installed in this environment; **no live capture was attempted**. |

**Commands used to establish environment:**

```bash
git clone https://github.com/komfypools/KPR_Frontier.git /tmp/KPR_Frontier_review
cd /tmp/KPR_Frontier_review
git checkout 7e741b48479efefe196e8c68277b413f5d71c476
git rev-parse HEAD   # → 7e741b48479efefe196e8c68277b413f5d71c476
node -v && npm -v && uname -a
```

---

## 2. Commands actually run

### 2.1 Dependency install

```bash
npm ci
# FAILED: no package-lock.json present

npm install --no-save
# OK: up to date, audited 1 package, 0 vulnerabilities
```

### 2.2 SpaceTool tests

```bash
npm run test:spacetool
```

**Result (observed):**

```
ℹ tests 37
ℹ pass 37
ℹ fail 0
ℹ duration_ms ~823
```

Includes focused viewpoint-coverage tests:

- `quaternion comparison treats q and -q as the same orientation`
- `six complete, distinct poses and intact screenshot files pass coverage`
- `same measured pose under different labels is a failure even with different screenshot hashes`
- `missing measured pose is a warning and missing required viewpoint is a failure`
- `latest capture is selected per viewpoint rather than allowing old evidence to mask it`
- `tampered screenshot evidence is a failure`

### 2.3 Full repository test suite

```bash
npm test
```

**Result (observed):**

```
ℹ tests 128
ℹ pass 128
ℹ fail 0
ℹ duration_ms ~1595
```

Matches the known CI baseline of 128 tests passed.

### 2.4 Coverage audit (default CLI)

```bash
npm run spacetool:coverage
# equivalent: node tools/spacetool/viewpoint-coverage.cjs
```

**Stdout (observed):**

```json
{
  "schema": "spacetool-viewpoint-coverage/1",
  "status": "FAIL",
  "summary": {
    "requiredViewpoints": 6,
    "viewpointsCaptured": 6,
    "viewpointsWithMeasuredPose": 4,
    "distinctMeasuredPoses": 1,
    "duplicatePosePairs": 6,
    "unassignedCaptures": 0,
    "sourceReportsInspected": 9,
    "failures": 6,
    "warnings": 2
  },
  "output": null
}
```

**Exit code:** `1` (because `--allow-findings` was not supplied).

### 2.5 Coverage audit with saved JSON

```bash
node tools/spacetool/viewpoint-coverage.cjs docs/reports/spatial /tmp/spacetool-viewpoint-coverage.json --allow-findings
```

**Exit code:** `0`  
**Output file:** `/tmp/spacetool-viewpoint-coverage.json` (13 391 bytes)  
**generatedAt:** `2026-12-12T01:31:53.992Z`

Summary matches the CLI summary above. Thresholds recorded:

```json
"thresholds": {
  "duplicatePositionToleranceM": 1,
  "duplicateOrientationToleranceDeg": 2
}
```

---

## 3. Coverage audit detailed observations

### 3.1 Per-viewpoint status (latest capture each)

| ID | Sequence | Status | Measured pose | Screenshot | Notes |
|----|----------|--------|---------------|------------|-------|
| orbital-overview | 1 | PASS | yes (identical pose A) | PASS (hash match) | file `haven-spatial-2026-12-12T00-36-40-319Z.json` |
| haven-approach | 2 | PASS | yes (identical pose A) | PASS | `…00-45-56-398Z.json` |
| central-settlement | 3 | PASS | yes (identical pose A) | PASS | `…00-48-34-488Z.json` |
| railway-corridor | 4 | WARNING | **missing** | PASS | `CAMERA_POSE_MISSING` |
| spaceport-interface | 5 | PASS | yes (identical pose A) | PASS | `…00-53-51-208Z.json` |
| terrain-perimeter | 6 | WARNING | **missing** | PASS | `CAMERA_POSE_MISSING` |

**Shared measured pose A** (all four posed captures):

```
positionM:  [-985.1999521094353, 50.88798250811485, -645.73582323102]
quaternion: [-0.19469549018117455, 3.567759542070493e-06, 7.081785861824131e-07, 0.9808637347205175]
```

Position delta between every posed pair: **0 m**  
Orientation delta between every posed pair: **0 deg**

### 3.2 Duplicate pose pairs (6)

All six pairwise combinations among the four posed viewpoints are reported as `DUPLICATE_CAMERA_POSE` / severity `error` / status `FAIL`.

### 3.3 Other issue classes

- **CAMERA_POSE_MISSING** (warning): railway-corridor, terrain-perimeter  
- **Unassigned captures:** 0  
- **Source report invalid / inputErrors:** 0  
- **Screenshot integrity failures:** 0

### 3.4 Interpretation block (from report)

- `screenshotHashesAreIntegrityEvidenceOnly: true`
- `screenshotHashProvesDistinctViewpoint: false`
- `poseComparisonUsesPositionAndQuaternion: true`

### 3.5 Determinism check

Two successive `auditCoverage` calls with fixed `now` produced **byte-identical** JSON. Only `generatedAt` changes when `now` is omitted.

---

## 4. Independent edge-case / fixture checks

| # | Case | Result |
|---|------|--------|
| 1 | Six distinct valid poses + valid hashes → PASS | PASS (unit test) |
| 2 | Two IDs, identical pose → FAIL | FAIL as expected |
| 3 | Quaternion sign equivalence `q` / `-q` (unit) | angleDeg = 0 |
| 3b | Non-unit `q` / `-q` to `poseDifference` | ~36.39° (pre-fix behavior; fixed in later commit) |
| 4 | Missing required viewpoint ID → FAIL | FAIL as expected |
| 5 | Missing measured pose → WARNING | WARNING as expected |
| 7 | Hash mismatch → FAIL | FAIL as expected |
| 9 | Latest wins per ID | Confirmed by unit test |
| 12 | Non-transitive clustering | greedy count 2 for A–B–C chain |

**Not executed:** live Playwright capture against CyTube.

---

## 5. Alignment with known CI baseline

Local results matched the stated CI baseline exactly for the coverage audit summary (6 required, 6 captured, 4 with pose, 1 distinct, 6 duplicate pairs, 6 failures, 2 warnings).

---

## 6. What was not run / limitations

- `npm ci` could not run (no lockfile).
- No Playwright / no live CyTube capture in this session.
- No modification of repository files, workflows, or archived evidence during the review.
- GitHub Actions UI was not re-queried; baseline numbers were verified by reproducing the audit locally.

---

## 7. Facts vs assumptions

**Facts:** Commit SHA, Node/npm/OS versions; 37/37 and 128/128 tests pass; coverage FAIL with exact summary counts; four latest captures share one identical pose; six duplicate-pose pairs at 0 m / 0°; `--allow-findings` changes exit code without changing audit status; report deterministic when `generatedAt` fixed.

**Assumptions / not claimed:** CI artifact retention details; operator camera framing correctness; meaningful visual differences beyond file bytes.

---

*End of Execution Report. Independent Analysis Report is a separate document.*
