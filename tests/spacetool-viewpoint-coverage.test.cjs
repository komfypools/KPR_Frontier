"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const { loadPlan, poseDifference, isWithinPoseTolerance, countDistinctPoses, auditCoverage } = require("../tools/spacetool/viewpoint-coverage.cjs");

function makeReport(id, sequence, position = [sequence * 10, 2, 3], options = {}) {
  const screenshot = Buffer.from("png-evidence-" + id + "-" + (options.stamp || "one"));
  const hash = crypto.createHash("sha256").update(screenshot).digest("hex");
  return {
    schema: "kepler-spatial-inspection/2", status: "OK", scope: "test inventory", coordinateFrame: "Three.js world space",
    counts: { inspected: 1, activeWorldEntities: 1, railway: 0, spaceport: 0, settlement: 0, buildings: 0, solidColliders: 0, walkableSurfaces: 0 },
    checks: [], findings: [], objects: [], auditCounts: {}, registrationAudit: {},
    coverage: { complete: false, registeredInventoryOnly: true, meshLevelConfirmation: false }, limitations: [],
    viewpoint: options.noPose ? { available: false } : { available: true, positionM: position, quaternion: options.quaternion || [0, 0, 0, 1] },
    capture: {
      capturedAt: options.capturedAt || "2026-12-12T00:00:00.000Z",
      guidedViewpoint: { id, name: id, sequence },
      evidence: { screenshotPath: "docs/reports/spatial/evidence/" + id + "-" + (options.stamp || "one") + ".png", screenshotSha256: hash, screenshotBytes: screenshot.length }
    },
    _testScreenshot: screenshot
  };
}
function fixture(t, reports) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "spacetool-coverage-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const directory = path.join(root, "docs/reports/spatial");
  const evidence = path.join(directory, "evidence");
  fs.mkdirSync(evidence, { recursive: true });
  const files = [];
  for (let i = 0; i < reports.length; i++) {
    const report = reports[i];
    const imagePath = path.join(root, report.capture.evidence.screenshotPath);
    fs.writeFileSync(imagePath, report._testScreenshot);
    delete report._testScreenshot;
    const file = path.join(directory, "haven-spatial-" + String(i).padStart(3, "0") + ".json");
    fs.writeFileSync(file, JSON.stringify(report));
    files.push(file);
  }
  return { root, directory, files };
}
function sixReports(options = {}) {
  return loadPlan().viewpoints.map((view, index) => makeReport(
    view.id, view.sequence,
    options.samePose ? [0, 0, 0] : [index * 20, 0, 0],
    options.missingPoseAt === index ? { noPose: true } : {}
  ));
}

test("quaternion comparison treats q and -q as the same orientation", () => {
  const a = { positionM: [0, 0, 0], quaternion: [0, 0, 0, 1] };
  const b = { positionM: [0.1, 0, 0], quaternion: [0, 0, 0, -1] };
  assert.deepEqual(poseDifference(a, b), { positionM: 0.1, angleDeg: 0 });
  assert.equal(isWithinPoseTolerance(a, b).duplicate, true);
});
test("six complete, distinct poses and intact screenshot files pass coverage", t => {
  const reports = sixReports();
  const data = fixture(t, reports);
  const result = auditCoverage({ directory: data.directory, repositoryRoot: data.root, files: data.files, now: "2026-12-12T01:00:00Z" });
  assert.equal(result.status, "PASS");
  assert.equal(result.summary.requiredViewpoints, 6);
  assert.equal(result.summary.viewpointsWithMeasuredPose, 6);
  assert.equal(result.summary.duplicatePosePairs, 0);
  assert.equal(result.viewpoints.every(item => item.capture.screenshot.status === "PASS"), true);
  assert.equal(result.interpretation.screenshotHashProvesDistinctViewpoint, false);
});
test("same measured pose under different labels is a failure even with different screenshot hashes", t => {
  const reports = sixReports({ samePose: true });
  const data = fixture(t, reports);
  const result = auditCoverage({ directory: data.directory, repositoryRoot: data.root, files: data.files });
  assert.equal(result.status, "FAIL");
  assert.ok(result.summary.duplicatePosePairs >= 1);
  assert.ok(result.issues.some(item => item.code === "DUPLICATE_CAMERA_POSE"));
});
test("missing measured pose is a warning and missing required viewpoint is a failure", t => {
  const reports = sixReports({ missingPoseAt: 2 }).filter((_, index) => index !== 4);
  const data = fixture(t, reports);
  const result = auditCoverage({ directory: data.directory, repositoryRoot: data.root, files: data.files });
  assert.equal(result.status, "FAIL");
  assert.ok(result.issues.some(item => item.code === "CAMERA_POSE_MISSING" && item.severity === "warning"));
  assert.ok(result.issues.some(item => item.code === "VIEWPOINT_CAPTURE_MISSING" && item.severity === "error"));
});
test("latest capture is selected per viewpoint rather than allowing old evidence to mask it", t => {
  const old = makeReport("orbital-overview", 1, [0, 0, 0], { capturedAt: "2026-12-12T00:00:00Z", stamp: "old" });
  const newer = makeReport("orbital-overview", 1, [0, 0, 0], { noPose: true, capturedAt: "2026-12-12T01:00:00Z", stamp: "new" });
  const rest = sixReports().slice(1);
  const data = fixture(t, [old, newer, ...rest]);
  const result = auditCoverage({ directory: data.directory, repositoryRoot: data.root, files: data.files });
  const orbital = result.viewpoints.find(item => item.id === "orbital-overview");
  assert.equal(orbital.capture.capturedAt, "2026-12-12T01:00:00Z");
  assert.equal(orbital.status, "WARNING");
});
test("tampered screenshot evidence is a failure", t => {
  const reports = sixReports();
  reports[0].capture.evidence.screenshotSha256 = "0".repeat(64);
  const data = fixture(t, reports);
  const result = auditCoverage({ directory: data.directory, repositoryRoot: data.root, files: data.files });
  assert.equal(result.status, "FAIL");
  assert.ok(result.issues.some(item => item.code === "SCREENSHOT_EVIDENCE_FAIL"));
});

test("poseDifference normalizes non-unit quaternions and preserves q/-q equivalence", () => {
  const q = [0.1, 0.2, 0.3, 0.9];
  const a = { positionM: [0, 0, 0], quaternion: q };
  const b = { positionM: [0, 0, 0], quaternion: q.map(value => -value) };
  assert.ok(poseDifference(a, b).angleDeg < 1e-7);
  assert.equal(isWithinPoseTolerance(a, b).duplicate, true);
  assert.throws(() => poseDifference(a, { positionM: [0, 0, 0], quaternion: [0, 0, 0, 0] }), /non-zero quaternions/);
});

test("distinct pose count uses order-independent connected components for non-transitive tolerances", () => {
  const pose = x => ({ positionM: [x, 0, 0], quaternion: [0, 0, 0, 1] });
  const a = pose(0), b = pose(0.6), c = pose(1.2);
  const options = { positionToleranceM: 1, angleToleranceDeg: 2 };
  assert.equal(isWithinPoseTolerance(a, b, options).duplicate, true);
  assert.equal(isWithinPoseTolerance(b, c, options).duplicate, true);
  assert.equal(isWithinPoseTolerance(a, c, options).duplicate, false);
  assert.equal(countDistinctPoses([a, b, c], options), 1);
  assert.equal(countDistinctPoses([c, b, a], options), 1);
});


test("coverage explicitly lists preflight overrides without clearing duplicate pose failures", t => {
  const reports = sixReports({ samePose: true });
  reports[0].capture.preflight = { status: "OVERRIDDEN", overrideReason: "Intentional comparison baseline.", duplicatePairs: [{ viewpointId: "haven-approach" }] };
  const data = fixture(t, reports);
  const result = auditCoverage({ directory: data.directory, repositoryRoot: data.root, files: data.files });
  assert.equal(result.status, "FAIL");
  assert.equal(result.summary.overriddenCaptures, 1);
  assert.equal(result.overriddenCaptures[0].viewpointId, "orbital-overview");
  assert.match(result.overriddenCaptures[0].overrideReason, /Intentional/);
  assert.ok(result.issues.some(item => item.code === "DUPLICATE_CAMERA_POSE"));
});
