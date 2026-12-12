# SpaceTool MCP and Capture Preflight — Independent Analysis Report

**Reviewer / model:** Grok (xAI), Grok 4.5  
**Date (UTC):** 2026-12-12  
**Review commit:** `4e6e571f14a489fcb3672410524a4d27072fcb3b`  
**Companion:** `SPACETOOL_MCP_PREFLIGHT_EXECUTION_REPORT.md`

---

## Executive verdict

**Sound with minor caveats.**

At this commit the project has closed the highest-severity gaps from the prior viewpoint-coverage review (quaternion normalization, connected-component distinct poses, CI summary visibility) and shipped a useful read-only MCP surface plus a campaign-scoped capture preflight that blocks missing/duplicate poses **before** artifacts are written.

Remaining issues are mostly design/process and edge-case hardening, not show-stoppers. The largest residual risks are: (1) protocol tests use a hand-rolled client rather than the official MCP SDK/Inspector; (2) modern requests require a strict `_meta` envelope that is easy to get wrong; (3) inspect-before-screenshot temporal skew remains; (4) historical captures without `preflight.campaignId` are ignored by design, so a clean campaign depends on operator discipline.

---

## Findings by severity

### Critical

None observed that would invert test or audit results on the current tree.

### High

**H1 — MCP interop proven only against a custom JSON-RPC client**  
- **Where:** `tests/spacetool-mcp.test.cjs`; no dependency on `@modelcontextprotocol/*`.  
- **Scenario:** Official Inspector or SDK may send capability shapes, notification sequences, or `_meta` placement that differ slightly.  
- **Impact:** Residual risk of host-specific rejection despite green CI.  
- **Recommendation:** Add one optional CI job or documented manual step using the official Inspector against `npm run spacetool:mcp`. Keep the hand-rolled tests as fast regression guards.

**H2 — Modern protocol is strict; client capability envelope required on every request**  
- **Where:** `mcp-server.cjs` `handleMessage` (~175–180): modern path requires `params._meta["io.modelcontextprotocol/clientCapabilities"]` object and JSON-RPC `id`.  
- **Scenario:** Client discovers successfully but omits capabilities on later `tools/list` → `-32022` / `-32602`.  
- **Impact:** Correctly defensive, but operators/LLMs integrating the server may misread failures as server bugs.  
- **Recommendation:** Document a minimal modern request template in `tools/spacetool/README.md`; optionally echo a clearer error string naming the missing keys.

### Medium

**M1 — Inspect-then-screenshot temporal skew unchanged**  
- **Where:** `capture-runner.cjs` — `api.inspect()` then later `page.screenshot()`. Preflight uses the inspect-time pose.  
- **Impact:** Pose metadata may not describe the archived pixels if the camera moves. Preflight cannot detect that class of mismatch.  
- **Mitigation (minimal):** Sample pose immediately before and after screenshot; if deltas exceed tolerance, fail or record both poses. Prefer a single in-page hook that returns `{ report, viewpoint, pngBytes }` atomically when the runtime allows it.

**M2 — Malformed historical reports are silently skipped in preflight**  
- **Where:** `capture-preflight.cjs` lines 23–24: `catch (_) { continue; }`.  
- **Impact:** A corrupt file that *should* be a same-campaign baseline is ignored → possible false PASS (duplicate not detected).  
- **Recommendation:** Count parse failures; surface `preflight.warnings[]` or fail closed when any same-prefix file is unreadable, at least in strict mode.

**M3 — Override is process-only; easy to confuse with “accepted”**  
- **Where:** Override ≥10 characters → `OVERRIDDEN`; coverage audit still flags `DUPLICATE_CAMERA_POSE`.  
- **Impact:** Correct separation, but humans may treat override as resolution.  
- **Recommendation:** Coverage summary should explicitly list captures with `preflight.status === "OVERRIDDEN"`. Keep accepted-conditions as the only time-bounded annotation channel for findings.

**M4 — Campaign default is global string; no runbook for reset**  
- **Where:** Default `guided-viewpoints-v2` via env/`options.campaignId`.  
- **Impact:** Two operators sharing the default campaign share baseline; intentional clean start requires a new campaign ID.  
- **Recommendation:** Document “start a clean campaign” steps in `GUIDED_VIEWPOINTS_V2.md` (choose new `SPACETOOL_CAPTURE_CAMPAIGN`, do not rewrite old JSON).

### Low

**L1 — Resource payloads can be multi-megabyte**  
Archived reports are ~2–6+ MB. `resources/read` and tool results stringify entire reports into JSON-RPC lines. Fine for current scale; may stress stdio clients. Consider optional summary-only tools (already partly present via validate/list).

**L2 — `ttlMs: 0` and `cacheScope: "private"` on modern results**  
Honest for immutable-but-growing archives. Document that clients must not assume long-lived cache of `coverage/latest`.

**L3 — Ping only on legacy**  
Matches stated modern removal; ensure README states it so modern clients do not probe `ping`.

### Informational

**I1 — Era pinning per stdio connection is the right fix** for mixed modern/legacy clients and matches the commit subject.  
**I2 — Read-only boundary is clear** in instructions, path guards, and absence of write tools.  
**I3 — Preflight runs before any `wx` open** — no partial files on `BLOCKED` under normal flow.  
**I4 — Prior coverage defects fixed:** non-unit quaternion normalization in `poseDifference`; connected-component `distinctMeasuredPoses`; CI step summary prints audit status and grouped codes.

---

## MCP protocol review

| Topic | Assessment |
|-------|------------|
| Newline-delimited stdio | Correct; one JSON object per line; notifications produce no response. |
| Declared version / capabilities | Modern discover advertises `2026-07-28` + four legacy versions; capabilities tools/resources/prompts with `listChanged: false`. Accurate for a static archive server. |
| Init / discover / era pin | Legacy `initialize` and modern `server/discover` are mutually exclusive per connection; second negotiation rejected with `-32022`. Solid. |
| Tools / resources / prompts | Eight tools, four static resources + dynamic report URIs, one template, two prompts. Shapes match exercised clients. |
| Errors | Unknown method `-32601`; bad params `-32602`; protocol envelope `-32022`; tool failures often returned as `isError` content rather than JSON-RPC errors — acceptable MCP tool pattern, slightly inconsistent with resource errors that use JSON-RPC errors. |
| Archive-only boundary | Explicit in instructions; no live capture tools. Good. |
| Spec completeness | Missing optional features (progress, logging, resource subscribe) are unnecessary for this use case. |

**Test quality:** Strong behavioral coverage for both eras inside the repo; **does not** substitute for one official-client smoke test (H1).

---

## Security and reliability

| Area | Assessment |
|------|------------|
| Path traversal | `safeFile` + `realpathSync` confinement; tool path traversal denied in probe. |
| URI encoding | Dynamic report URIs use `encodeURIComponent(basename)`; read path must stay on allowlisted schemes/paths. |
| Symlinks | Realpath check reduces escape risk for trusted repos. |
| Malformed JSON | Line parser errors become JSON-RPC errors; preflight skips bad files (see M2). |
| Read-only | No write tools; capture runner writes only when preflight not BLOCKED and only under report/evidence dirs with `wx`. |
| Stdout discipline | Probe saw only JSON-RPC on stdout. |
| Request IDs | Modern path requires id; notifications without id correctly silent. |

No critical security defect found in the reviewed paths.

---

## Capture preflight review

| Topic | Assessment |
|-------|------------|
| Quaternion / tolerance | Uses shared `poseOf` / `isWithinPoseTolerance` (now normalizing). Consistent with coverage audit. |
| Campaign isolation | Only baselines with matching `capture.preflight.campaignId`; historical unlabeled archive ignored — intentional. |
| Latest-per-other-viewpoint | Correct; same viewpoint ID excluded so reshoots work. |
| Override | ≥10 chars → `OVERRIDDEN`; does not silence coverage duplicates. |
| Ordering | BLOCKED before screenshot and before file create — correct. |
| Malformed history | Silent skip (M2). |
| Invalid campaign ID | Throws early — good. |

**Design preference:** Campaign-scoped clean slate is the right operational model for a known-bad archive; document it explicitly (M4).

---

## Camera / screenshot evidence

- Pose still comes from `inspect()` before screenshot → temporal skew risk (M1).  
- Screenshot hash remains integrity evidence only; coverage interpretation already states it does not prove distinct viewpoint.  
- Preflight does not claim framing correctness — appropriate.

---

## Coverage audit (re-check)

| Item | Status |
|------|--------|
| Non-unit quaternion | Fixed and tested |
| Connected components for distinct poses | Fixed and tested |
| `duplicatePosePairs` authoritative | Yes — pairwise list remains the failure source |
| CI summary | Now prints `**Audit status**` and grouped finding codes |
| Thresholds 1 m / 2° | Still defaults; rationale still under-documented (low priority) |
| Current archive | Still FAIL (1 distinct pose) — expected until a clean campaign is captured |

---

## Confirmed defects vs design preferences

| Item | Class |
|------|--------|
| No official MCP client in CI | Gap (H1) |
| Strict modern `_meta` on every request | Design (document better) — H2 |
| Silent skip of malformed preflight baselines | Defect risk (M2) |
| Inspect-before-screenshot | Reliability gap (M1) |
| Override vs acceptance confusion | Process (M3) |
| Campaign runbook missing | Docs (M4) |
| Quaternion / connected-component / CI summary | Prior defects **resolved** |

---

## Recommended fixes (do not implement in this review)

### P0

1. Document modern MCP request envelope and era pinning in `tools/spacetool/README.md`.  
2. Add optional official Inspector smoke instructions or CI path (H1).

### P1

3. Preflight: warn or strict-fail when archived JSON in the report directory cannot be parsed (M2).  
4. Dual-sample or atomic pose+screenshot capture (M1).  
5. Coverage summary callout for `OVERRIDDEN` preflight captures (M3).  
6. Campaign reset runbook in guided-viewpoints docs (M4).

### P2

7. Align tool-error vs JSON-RPC-error patterns slightly for resources vs tools.  
8. Optional summary-only tool for huge reports (L1).  
9. Document 1 m / 2° threshold rationale.

---

## What should remain unchanged

- Per-connection protocol era pinning.  
- Read-only MCP boundary and path realpath checks.  
- Campaign-scoped preflight that ignores pre-campaign history.  
- Blocking preflight **before** screenshot/file writes.  
- Override metadata that does **not** suppress coverage `DUPLICATE_CAMERA_POSE`.  
- Honest coverage interpretation (hash ≠ viewpoint; pose ≠ framing).  
- Connected-component distinct pose count and normalizing `poseDifference`.

---

## Remaining limitations

- No live game validation of preflight in this review.  
- No official MCP host verification.  
- Archive still reflects the known bad six-label / one-pose campaign.  
- Framing quality is still operator-dependent even when poses are distinct.

---

*End of Independent Analysis Report.*
