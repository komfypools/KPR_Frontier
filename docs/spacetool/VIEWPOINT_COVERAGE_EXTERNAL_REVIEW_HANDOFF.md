# External LLM Review Handoff — SpaceTool Guided Viewpoint Coverage

**Project:** KEPLER REACH / KPR_Frontier  
**Repository:** https://github.com/komfypools/KPR_Frontier  
**Branch:** `main`  
**Review target commit:** `7e741b48479efefe196e8c68277b413f5d71c476`  
**Review type:** Independent execution + engineering analysis  
**Requested reviewer:** Grok (or another independent LLM with a code execution environment)

---

## 1. Mission

Independently review the SpaceTool Guided Viewpoint Coverage Audit v1. Do not assume that the implementation, documentation, CI result, or prior assistant conclusions are correct.

The review has two mandatory phases and two separate deliverables:

1. **Execution Report:** produce this immediately after attempting the prescribed setup, tests, and audit. Record what was actually run, what succeeded, what failed, exact commands, environment, and observed output. Do not infer execution from reading code.
2. **Independent Analysis Report:** after completing the execution phase, conduct a deeper engineering review of the audit implementation and how operators use the capture workflow. Assess correctness, omissions, false positives/negatives, operational usability, security, and recommended improvements.

Do not combine the two reports into one undifferentiated narrative. The execution report is factual evidence; the analysis report is your technical assessment.

**Do not modify the repository, create commits, change workflow files, or alter archived evidence during this review.** Work in a disposable local clone or separate temporary copy. If you cannot execute something, state that explicitly and explain why. Do not claim tests passed unless you ran them and observed the result.

## 2. Project context

SpaceTool captures spatial inspection reports and screenshots from the live CyTube-based Haven world. The Guided Viewpoints v2 plan defines six ordered camera viewpoints:

1. `orbital-overview`
2. `haven-approach`
3. `central-settlement`
4. `railway-corridor`
5. `spaceport-interface`
6. `terrain-perimeter`

The capture runner records a selected guided-viewpoint label as metadata. The operator is responsible for navigating the live camera to the intended view. The label itself does **not** move the camera or prove that the framing is correct. The top-level `viewpoint` object is intended to contain the measured runtime camera pose.

A previous capture sequence showed why this distinction matters: multiple reports had different guided-viewpoint IDs but identical measured camera position and orientation. Some later reports had no usable measured pose. Different screenshot hashes were present, but a different hash only establishes different file bytes; it does not prove a different camera viewpoint.

The coverage audit was built to detect this kind of evidence-quality problem automatically.

## 3. Files to inspect

At minimum, inspect these files at the review commit:

- `tools/spacetool/viewpoint-coverage.cjs` — coverage audit implementation
- `tests/spacetool-viewpoint-coverage.test.cjs` — focused unit/regression tests
- `tools/spacetool/report-tool.cjs` — report validation API and schema assumptions used by the audit
- `docs/spacetool/guided-viewpoints-v2.json` — required viewpoint plan
- `docs/spacetool/GUIDED_VIEWPOINTS_V2.md` — operator workflow and evidence semantics
- `tools/spacetool/capture-runner.cjs` — capture metadata and measured camera-pose collection
- `.github/workflows/spacetool-report-validation.yml` — CI integration and artifact upload
- `package.json` — npm scripts
- `tools/spacetool/README.md` — documented usage

Also inspect the relevant archived spatial reports and screenshot evidence in `docs/reports/spatial/`. Do not assume every report is valid or complete.

## 4. Phase 1 — Execute and verify

Use a clean checkout of the review commit. Record the OS, Node.js version, npm version, commit SHA, and any dependency-install steps.

Run at least:

```bash
npm ci
npm run test:spacetool
npm run spacetool:coverage
```

If the repository's current scripts differ, record the discrepancy and inspect `package.json`; do not silently substitute commands.

Also generate a saved coverage report:

```bash
node tools/spacetool/viewpoint-coverage.cjs docs/reports/spatial /tmp/spacetool-viewpoint-coverage.json --allow-findings
```

Inspect the complete JSON output. Record:

- Overall status and summary counts.
- Which viewpoint IDs are missing, lack measured poses, or have other warnings.
- Every duplicate-pose pair, position delta, and orientation delta.
- Screenshot integrity outcomes.
- Invalid source report outcomes.
- Unassigned captures.
- Whether the latest capture per viewpoint ID is selected correctly.
- Whether the generated report is deterministic apart from its generation timestamp.

Run the full repository test suite as well if practical:

```bash
npm test
```

If that script does not exist, report that fact rather than inventing a replacement.

### Required execution checks

In addition to the repository tests, independently exercise or construct disposable fixtures for these cases:

1. Six required viewpoint IDs, six distinct valid measured poses, valid screenshot hashes: expected PASS.
2. Two different IDs with effectively identical position and orientation: expected FAIL.
3. Quaternion sign equivalence (`q` and `-q`): must be treated as the same orientation.
4. Missing required viewpoint ID: expected FAIL.
5. Missing or invalid measured camera pose: expected WARNING, unless another failure exists.
6. Missing screenshot file: expected WARNING.
7. Screenshot hash mismatch or malformed hash: expected FAIL.
8. Screenshot path traversal or absolute path escaping the repository: must not be accepted.
9. Multiple captures for one ID: newest capture must be selected; older valid evidence must not mask a newer incomplete capture.
10. Invalid JSON or malformed source report: must be reported, not silently ignored.
11. Extra capture with an unknown/unassigned viewpoint ID: must not satisfy any required viewpoint and must be reported.
12. Duplicate-pose clustering: check whether the reported distinct-pose count is mathematically correct for three or more poses where tolerance relationships are not transitive.

Do not edit project files to make a test pass. Temporary fixtures outside the repository are acceptable.

## 5. Phase 2 — Independent technical analysis

Review both the code and the operator workflow. Be adversarial and specific.

### A. Correctness of pose comparison

- Is the position tolerance appropriate and configurable?
- Is quaternion normalization correct?
- Is using the absolute quaternion dot product correct for treating `q` and `-q` as equivalent?
- Is the angular-distance calculation numerically safe near its limits?
- Does the implementation correctly cluster distinct poses? Consider non-transitive tolerance relationships (A close to B, B close to C, A not close to C).
- Should camera pose include additional data such as field of view, projection mode, viewport dimensions, or camera target?
- Could two meaningfully different views have similar camera positions but different orientations, or vice versa?
- Are the current defaults (1 metre, 2 degrees) justified for this world scale and capture purpose?

### B. Capture and evidence integrity

- Does the capture runner reliably record the actual runtime camera pose at the same moment as the screenshot?
- Could the camera move between pose measurement and screenshot capture?
- Are screenshots and JSON reports cryptographically linked strongly enough?
- Is SHA-256 checked against the actual archived screenshot bytes?
- Are path handling and symlink/path traversal risks adequately addressed?
- Are capture timestamps, release identifiers, runner versions, and viewpoint plan versions sufficient for reproducibility?
- Can stale or mislabeled reports pass?
- Does a different screenshot hash ever get incorrectly interpreted as proof of a different viewpoint?

### C. Latest-capture selection and coverage semantics

- Is selecting the latest report per viewpoint ID the right policy?
- What happens with malformed, missing, equal, or timezone-inconsistent timestamps?
- Should the audit distinguish “captured at least once” from “latest capture is valid”?
- Should old valid captures be retained as fallback evidence, or should a newer incomplete capture intentionally make coverage incomplete?
- Are unknown viewpoint IDs, duplicate captures, and extra captures surfaced clearly?
- Does the plan schema validation sufficiently protect against malformed or duplicate IDs/sequences?

### D. CI and operator experience

- Does the workflow run the audit at the correct stage?
- Is the JSON artifact actually uploaded and retained?
- Does the workflow summary expose useful findings, not just counts?
- Is `--allow-findings` appropriate in CI? Explain the difference between “CI job passed” and “coverage audit status PASS.”
- Should coverage findings be advisory, blocking, or configurable by workflow input?
- Can an operator understand what to do after a failure without reading source code?
- Would a preflight in the live capture workflow prevent mislabeled or duplicate-pose captures before archiving?

### E. Test quality

- Are tests representative of real report structures?
- Are important edge cases missing?
- Are there brittle assumptions about the report validator's return type, schema, or screenshot paths?
- Are there false confidence risks from mocks/fixtures that do not resemble production captures?
- Suggest specific additional tests with expected outcomes.

### F. Security and reliability

- Consider untrusted archived JSON, resource exhaustion, malformed vectors, symlinks, path traversal, hash validation, and CI artifact handling.
- Check for accidental mutation or deletion of historical evidence.
- Identify any unsafe assumptions about GitHub Actions environment variables or paths.
- Do not recommend adding credentials or secrets to the capture artifacts.

## 6. Current known CI baseline (verify independently)

At review commit `7e741b48479efefe196e8c68277b413f5d71c476`, the following GitHub Actions run was observed:

- SpaceTool report validation: https://github.com/komfypools/KPR_Frontier/actions/runs/48912293245
- Release verification: https://github.com/komfypools/KPR_Frontier/actions/runs/48912293287

The SpaceTool run reported 128 tests passed and 0 failed. The coverage audit itself reported:

- Required viewpoints: 6
- Viewpoints captured: 6
- Viewpoints with measured pose: 4
- Distinct measured poses: 1
- Duplicate pose pairs: 6
- Unassigned captures: 0
- Source reports inspected: 9
- Failures: 6
- Warnings: 2

The workflow used `--allow-findings`, so the CI job succeeded while the audit's own status was FAIL. This is intentional advisory behavior in the current implementation, but assess whether it is the right policy and whether the distinction is sufficiently visible.

Treat these numbers as a baseline to verify, not as unquestionable truth.

## 7. Future feature assessment: camera-pose preflight

Assess a follow-up feature that runs before a capture is accepted:

1. Operator chooses a guided viewpoint ID.
2. Runner reads the live camera pose.
3. Preflight compares it against the most recent accepted pose for that viewpoint and all other required viewpoints.
4. If the pose duplicates another viewpoint, is missing, or appears unchanged from the previous capture, show a clear warning/failure before archiving.
5. Operator can correct the camera framing and retry.
6. An explicit override, if allowed, must be recorded with a reason and must not silently turn a failed preflight into a PASS.
7. The final report should preserve both preflight result and actual measured pose.

Recommend the smallest reliable implementation. Do not assume that hard-coded target coordinates are correct without inspecting the world and camera controls. Consider whether each viewpoint should eventually have a documented pose/framing envelope, not merely be distinct from the other five.

## 8. Deliverable 1 — Execution Report template

Create a standalone Markdown file named:

`SPACETOOL_VIEWPOINT_COVERAGE_EXECUTION_REPORT.md`

Include:

- Reviewer/model name.
- Date and environment.
- Exact repository commit reviewed.
- Exact commands run.
- Test results (counts, failures, skipped tests).
- Coverage audit status and complete key summary.
- Fixture/edge-case tests attempted and results.
- Any command that could not be run and why.
- Evidence links or relevant excerpts.
- Clear distinction between observed facts and assumptions.

Do not claim a live capture was tested unless you actually ran a live capture against the target environment and have evidence.

## 9. Deliverable 2 — Independent Analysis Report template

After the execution report is complete, create a second standalone Markdown file named:

`SPACETOOL_VIEWPOINT_COVERAGE_INDEPENDENT_ANALYSIS.md`

Include:

- Executive verdict: sound / sound with caveats / needs changes / unsafe to rely on.
- Findings ordered by severity: Critical, High, Medium, Low, Informational.
- For each finding: file and function/line, concrete scenario, impact, reproducibility, and recommended correction.
- False-positive and false-negative analysis.
- Assessment of the six viewpoint capture workflow.
- Assessment of CI behavior and advisory FAIL semantics.
- Security/reliability findings.
- Test gaps and recommended regression tests.
- Camera-pose preflight design recommendation.
- Prioritized remediation plan (P0/P1/P2).
- What should remain unchanged.
- Questions that require a human operator or live-world inspection.

Separate confirmed defects from design preferences and speculative risks. If no issue is found in an area, say what you checked and why it appears sound.

## 10. Return protocol

Return both complete Markdown reports as separate artifacts or complete copyable Markdown documents. Do not edit the repository or open a PR unless explicitly authorized.

At the end, provide a short handoff summary stating:

1. What you actually ran.
2. What you independently verified.
3. The most important findings.
4. Recommended next action.
5. Any uncertainty or limitation.

The reports must be detailed enough that another LLM can continue the work without repeating the entire investigation. Include exact file paths, function names, command output excerpts, and reproduction steps where possible.

**Important:** Do not implement fixes during this review. First report findings. We will compare your two reports against our own audit, decide which recommendations are valid, and then make changes deliberately.
