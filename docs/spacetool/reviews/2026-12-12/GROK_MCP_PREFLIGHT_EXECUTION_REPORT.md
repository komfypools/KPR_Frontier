# SpaceTool MCP and Capture Preflight — Execution Report

**Reviewer / model:** Grok (xAI), Grok 4.5  
**Date (UTC):** 2026-12-12  
**Review type:** Independent execution (Phase 1)  
**Repository:** https://github.com/komfypools/KPR_Frontier  
**Review commit (exact):** `4e6e571f14a489fcb3672410524a4d27072fcb3b`  
**Commit subject:** `Pin MCP protocol era per stdio connection`

---

## 1. Environment

| Item | Observed |
|------|----------|
| OS | Linux 6.12.8 x86_64 |
| Node.js | v24.15.0 (local); CI uses Node 20 (validation) / Node 22 (capture) per handoff |
| npm | 11.12.1 |
| Working copy | `/tmp/KPR_Frontier_mcp` (disposable, detached HEAD) |
| Dependencies | No lockfile; pure Node built-ins for MCP/preflight/coverage |
| Official MCP Inspector / SDK | **Not used** (not installed). Interop exercised via independent JSON-RPC stdio client and repository tests. |
| Live CyTube / Playwright | **Not attempted** |

```text
git checkout 4e6e571f14a489fcb3672410524a4d27072fcb3b
git rev-parse HEAD  → 4e6e571f14a489fcb3672410524a4d27072fcb3b
```

---

## 2. Commands run and results

### 2.1 Full test suite

```bash
npm test
```

**Observed:**

```
ℹ tests 133
ℹ pass 133
ℹ fail 0
ℹ duration_ms ~2299
```

Matches the stated final CI baseline (133 passed, 0 failed).

### 2.2 SpaceTool-focused tests

```bash
npm run test:spacetool
```

**Observed:**

```
ℹ tests 42
ℹ pass 42
ℹ fail 0
```

Includes MCP stdio protocol tests, capture-runner/preflight tests, and viewpoint-coverage tests (including non-unit quaternion normalization and connected-component distinct-pose counting).

### 2.3 Coverage audit

```bash
npm run spacetool:coverage
```

**Observed stdout:**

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

**Exit code:** `1` (expected on current archived evidence; not a test-suite failure).

---

## 3. MCP protocol execution

### 3.1 Client identity

- **Primary:** Independent hand-written newline-delimited JSON-RPC client (Node `child_process.spawn` of `tools/spacetool/mcp-server.cjs`).
- **Secondary:** Repository test `tests/spacetool-mcp.test.cjs` (also a custom JSON-RPC client, not the official MCP SDK/Inspector).
- **Official MCP Inspector / SDK:** Not available in this environment — **host interoperability with the official client is not claimed**.

### 3.2 Legacy protocol checks

| Check | Result | Evidence |
|-------|--------|----------|
| `initialize` with `2024-11-05` | PASS | Negotiated `protocolVersion: "2024-11-05"`, `serverInfo.name: "kepler-reach-spacetool"`, `version: "1.3.0"` |
| Unsupported version counter-offer | PASS | Request `2099-01-01` → result `protocolVersion: "2025-11-25"` |
| `notifications/initialized` | PASS | No response line (notification) |
| `ping` (legacy only) | PASS | `{ result: {} }` |
| `tools/list` | PASS | 8 tools returned |
| `tools/call` `spacetool_list_reports` | PASS | content payload, not isError |
| `resources/list` | PASS | ≥4 static resources + per-report URIs |
| `resources/read` `spacetool://reports` | PASS | JSON index of archived reports |
| `resources/templates/list` | PASS | template `spacetool://reports/{filename}` |
| `prompts/list` | PASS | 2 prompts |
| `prompts/get` `review_latest_spacetool_capture` | PASS | messages present |
| Unknown method | PASS | JSON-RPC error with code |
| Report path traversal `../package.json` | PASS | error / isError (denied) |
| Stdout discipline | PASS | Only JSON-RPC lines; `nonJsonStdout: []`; stderr empty in probe |

Legacy versions advertised / accepted via counter-offer path: `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05` (full per-version matrix covered in repo tests; this probe exercised 2024-11-05 + counter-offer).

### 3.3 Modern protocol checks (`2026-07-28`)

| Check | Result | Evidence |
|-------|--------|----------|
| `server/discover` with full `_meta` | PASS | `resultType: "complete"`; `supportedVersions` includes `2026-07-28` and four legacy versions; `serverInfo` version `1.3.0`; `ttlMs: 0`, `cacheScope: "private"` |
| Second `server/discover` on same connection | PASS | error `-32022` (era pinned) |
| Modern request without discovery / without meta | PASS | error `-32022` |
| Legacy `initialize` after modern discovery | PASS | error `-32022` (“already negotiated the modern MCP protocol”) |
| `tools/list` / `tools/call` / `resources/read` with full modern meta | PASS (via repo test) | Repo test asserts `resultType: "complete"`, `ttlMs: 0`, coverage audit status `FAIL`, plan has 6 viewpoints |
| Modern `ping` | Not separately probed as removed; legacy ping works only pre-modern | Consistent with design |

**Note:** Independent modern follow-up calls initially failed when `_meta` omitted `clientCapabilities` (server requires it on every modern request after discover). With full meta (as in repo tests), calls succeed. This is correct strict behavior, not a server defect.

### 3.4 Tool and resource surface (observed)

**Tools (8):**  
`spacetool_list_reports`, `spacetool_get_latest_report`, `spacetool_compare_latest_reports`, `spacetool_get_report`, `spacetool_validate_report`, `spacetool_compare_reports`, `spacetool_get_accepted_conditions`, `spacetool_audit_viewpoint_coverage`

**Resources:**  
`spacetool://reports`, `spacetool://viewpoints/plan`, `spacetool://coverage/latest`, `spacetool://accepted-conditions`, plus dynamic `spacetool://reports/<filename>` entries.

**Prompts (2):**  
`review_latest_spacetool_capture`, `assess_guided_viewpoint_coverage`

### 3.5 Read-only boundary

- No write APIs exposed.
- Path checks use `path.resolve` + `realpathSync` confinement to `docs/reports/spatial/` (and accepted-conditions file).
- Instructions string explicitly states read-only archive analysis; modern instructions add that live browser/camera control are not provided.
- Server does not launch browsers or mutate archives.

---

## 4. Capture preflight execution

Module: `tools/spacetool/capture-preflight.cjs`  
Integrated in `capture-runner.cjs` **after** `inspect()` and **before** screenshot/file writes.

### 4.1 Disposable fixture results (direct API)

| Case | Observed status |
|------|-----------------|
| Missing / invalid measured pose | `BLOCKED` |
| Duplicate pose vs another viewpoint in same campaign | `BLOCKED` (reason explains navigation or ≥10-char override) |
| Same pose but **different campaign** | `PASS` (historical without matching `campaignId` ignored) |
| Duplicate with override reason ≥10 chars | `OVERRIDDEN` (reason recorded) |
| Reshoot same viewpoint ID | `PASS` (same-id baseline skipped) |
| Unassigned (no guided viewpoint) | `SKIPPED` |
| Invalid campaign ID (spaces/special chars) | throws validation error |
| Malformed historical JSON in directory | skipped; preflight continues (`PASS` for distinct pose) |

### 4.2 Integration ordering (source observation)

```text
inspect() → preflightCapture(raw, guidedViewpoint)
  → if BLOCKED: throw (no files written)
  → else: screenshot → attachCaptureMetadata(..., preflight) → validate → write screenshot (wx) + JSON (wx)
```

**Observed fact:** On `BLOCKED`, the runner throws before `page.screenshot` and before any `openSync(..., "wx")`. No partial archive from a blocked preflight under normal control flow.

### 4.3 Override vs coverage audit

Preflight `OVERRIDDEN` records metadata only. Coverage audit still compares measured poses across latest captures and will still emit `DUPLICATE_CAMERA_POSE` if poses match. **Not re-run end-to-end with a synthetic overridden archive in git** (would require writing into the disposable tree only — verified by unit test `capture preflight blocks duplicate poses within a campaign and records explicit overrides` and by code path inspection).

---

## 5. Coverage / pose hardening (regression of prior findings)

| Prior issue | Status at this commit |
|-------------|------------------------|
| Non-unit quaternion in `poseDifference` | **Fixed** — `poseDifference` calls `normalizeQuaternion` on both inputs; unit test `poseDifference normalizes non-unit quaternions and preserves q/-q equivalence` passes |
| Greedy distinct-pose count | **Fixed** — test `distinct pose count uses order-independent connected components for non-transitive tolerances` passes |
| CI summary visibility | **Improved** — workflow prints `**Audit status: ...**` and groups issue codes in `$GITHUB_STEP_SUMMARY` |

Archived evidence still yields coverage **FAIL** (1 distinct pose, 6 duplicate pairs) — expected.

---

## 6. What was not tested

- Official MCP Inspector or `@modelcontextprotocol` SDK host.
- All four legacy versions as separate full sessions (one legacy + counter-offer + repo tests).
- Live Playwright capture against CyTube (no claim of live preflight under real GPU/browser timing).
- Symlink escape attempts against a crafted filesystem.
- Multi-megabyte resource exhaustion under concurrent MCP clients.
- Whether `OVERRIDDEN` captures committed to the real archive still surface as coverage FAIL (logic says yes; not demonstrated with a committed fixture).

---

## 7. Facts vs assumptions

**Facts:** 133/133 tests pass; coverage FAIL with known counts; independent legacy MCP session succeeded for list/call/resources/prompts/errors/traversal denial; modern discover + era pinning verified; preflight API behaviors listed above; blocked preflight runs before file writes; pose normalization and connected-component tests pass.

**Assumptions / not claimed:** Binary compliance with every line of the external MCP specification beyond exercised methods; production behavior under official Inspector; live-world camera stability between inspect and screenshot.

---

*End of Execution Report. Analysis report is separate.*
