# SpaceTool Report Intelligence Audit — 2026-12-11

## Scope

This audit covers the report comparator, accepted-condition handling, report coverage semantics, and the archived-report MCP interface. It does not inspect or alter the live game world or the v0.6.174 game client.

## Defect found

The previous comparator converted each report's findings into a `Map` keyed by a stable identity. A `Map` can hold only one value per key, so repeated findings with the same code and evidence identity overwrote each other. The comparison could therefore undercount duplicates and report misleading added/resolved totals.

The old fallback identity also had no principled way to distinguish anonymous findings. A simplistic code-only or empty-evidence identity would collapse unrelated findings; including message text unconditionally would instead break continuity when wording changed.

## Changes implemented

### 1. Multiplicity-aware comparison

- Findings are grouped by stable identity into arrays; repeated instances are preserved.
- Evidence IDs are normalized as an unordered set for pair findings, so swapping endpoints does not create a false new issue.
- Where IDs are absent, named/semantic evidence is used; message text is the final fallback only when no better identity exists.
- Repeated instances are paired deterministically using a content fingerprint.
- Added, resolved and persisting counts now represent occurrences rather than unique map keys.
- Severity changes and message changes are reported separately while the finding remains visible as persisting.

### 2. Coverage-regression safeguard

A disappearing finding is not called resolved when the newer report shows a coverage regression. The comparator classifies that occurrence as `unverified`.

The conservative regression triggers include:
- loss of complete coverage;
- loss of mesh-level confirmation;
- transition into registered-inventory-only mode;
- a decrease in inspected objects, active world entities, solid colliders or walkable surfaces.

Count deltas and explicit regression reasons are included in the diff. A decrease may reflect legitimate world changes; the comparator intentionally errs on the side of not claiming a repair without sufficient evidence.

### 3. Accepted-condition register

Added:
- `docs/spacetool/accepted-conditions.json`
- `docs/schemas/kepler-spatial-accepted-conditions-v1.schema.json`
- CLI validation command `npm run spacetool:validate-accepted`

The register starts empty. Each condition must identify a finding by stable finding key or by code plus evidence ID, and include rationale, evidence reference, owner, acceptance timestamp, review timestamp and expiry timestamp. Review cannot be later than expiry.

Conditions annotate matching findings as `ACCEPTED`, `REVIEW_DUE` or `EXPIRED`. They never suppress a finding, reduce totals, or mark it resolved. Expiry does not auto-close the underlying defect. Matching by a finding key does not fall back to matching every finding with the same code.

### 4. MCP protocol and tool hardening

The read-only stdio MCP server now exposes seven tools:
- `spacetool_list_reports`
- `spacetool_get_latest_report`
- `spacetool_compare_latest_reports`
- `spacetool_get_report`
- `spacetool_validate_report`
- `spacetool_compare_reports`
- `spacetool_get_accepted_conditions`

Tool arguments are checked for required fields and unknown properties. Report paths remain confined to `docs/reports/spatial/`; the accepted-condition register is separately confined to `docs/spacetool/`. Symlinks escaping the permitted directories are rejected.

The test suite now starts the actual server as a child process, negotiates the MCP JSON-RPC stdio protocol, lists tools, invokes all seven tools, checks report validation and same-report comparison, verifies the expected insufficient-history response for compare-latest, and tests path traversal, unexpected arguments and unsupported protocol versions.

This is a protocol-level stdio integration test using a purpose-built client in Node's test runner. It is not a test against every third-party MCP host or the official MCP SDK. Native host interoperability remains a separate external validation.

## Regression tests added

The report comparator tests cover:
- duplicate finding occurrences;
- pair endpoint order normalization;
- anonymous identity fallback;
- wording changes without losing named identity;
- severity changes;
- coverage regression and unverified classification;
- true resolution when coverage is stable;
- accepted, review-due and expired annotations;
- required evidence and valid date ordering;
- prevention of accepted-condition overmatching.

## Validation status

The changes have been committed to `main`. GitHub Actions validation completed successfully against commit `63627b8a04ae04b950946514cfc28970fba1ad48`:\n- SpaceTool report validation run [#39 / 48898197045](https://github.com/komfypools/KPR_Frontier/actions/runs/48898197045): success.\n- Full repository test suite: **114 passed, 0 failed**.\n- Accepted-condition register validation: success (0 conditions; register intentionally starts empty).\n- Archived live report validation: success (637 findings, 1,479 inspected objects; report correctly remains coverage-incomplete).\n- Release verification run [#338 / 48898197012](https://github.com/komfypools/KPR_Frontier/actions/runs/48898197012): success.\n\nThe later documentation-only commits do not change the code tested by that run.

No game JavaScript release was created: this is development/report tooling and documentation only. The current game release remains v0.6.174. No live browser capture, mesh-level inspection, visual verification or in-game repair was performed as part of this work.
