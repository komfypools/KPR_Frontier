"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const {
  PRESET_SCHEMA, RUNTIME_RELEASE, CALIBRATION_COMPATIBLE_RELEASES, fingerprintPlan, poseFromSnapshot,
  poseDifference, validateCalibrationDocument
} = require("../tools/spacetool/camera-presets.cjs");

const plan = {
  schema: "spacetool-guided-viewpoints/2",
  viewpoints: [{ id: "orbital-overview", sequence: 1 }]
};

test("SpaceTool targets 0.6.179 while preserving verified historical calibration provenance", () => {
  assert.equal(RUNTIME_RELEASE, "0.6.179");
  assert.deepEqual(CALIBRATION_COMPATIBLE_RELEASES, ["0.6.177", "0.6.178", "0.6.179"]);
});

test("plan fingerprint is stable and changes when viewpoint content changes", () => {
  assert.equal(fingerprintPlan(plan), fingerprintPlan(JSON.parse(JSON.stringify(plan))));
  assert.notEqual(fingerprintPlan(plan), fingerprintPlan({ ...plan, viewpoints: [{ id: "orbital-overview", sequence: 2 }] }));
});

test("camera snapshot becomes a world-space position/target/up preset", () => {
  const preset = poseFromSnapshot({
    schema: "kepler-camera-pose/1",
    positionM: [1, 2, 3],
    forwardM: [0, 0, -2],
    upM: [0, 1, 0],
    quaternion: [0, 0, 0, 1]
  }, 50);
  assert.deepEqual(preset.positionM, [1, 2, 3]);
  assert.deepEqual(preset.targetM, [1, 2, -47]);
  assert.deepEqual(preset.upM, [0, 1, 0]);
});

test("pose comparison treats q and -q as the same camera orientation", () => {
  const expected = { positionM: [0, 0, 0], quaternion: [0, 0, 0, 1] };
  const actual = { positionM: [0.01, 0, 0], quaternion: [0, 0, 0, -1] };
  const delta = poseDifference(actual, expected);
  assert.equal(delta.positionM, 0.01);
  assert.ok(delta.angleDeg < 1e-6);
});

test("calibration document requires exact plan, target, operator approval and intact screenshot evidence", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "spacetool-presets-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const bytes = Buffer.from("calibration screenshot");
  const screenshotPath = "docs/reports/spatial/calibrations/test/01-orbital-overview.png";
  const absolute = path.join(root, screenshotPath);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, bytes);
  const document = {
    schema: PRESET_SCHEMA,
    runtimeRelease: RUNTIME_RELEASE,
    targetUrl: "https://cytu.be/r/Kepler-Frontier",
    planSha256: fingerprintPlan(plan),
    viewpoints: [{
      id: "orbital-overview",
      pose: { positionM: [0, 0, 10], targetM: [0, 0, 0], upM: [0, 1, 0], quaternion: [0, 0, 0, 1] },
      framing: { operatorApproved: true, approvalNote: "Globe and orbit are clearly framed.", landmarks: [{ label: "focus", positionM: [0, 0, 0] }] },
      evidence: { screenshotPath, screenshotSha256: crypto.createHash("sha256").update(bytes).digest("hex") }
    }]
  };
  assert.equal(validateCalibrationDocument(document, {
    repositoryRoot: root, plan, targetUrl: "https://cytu.be/r/Kepler-Frontier"
  }).ok, true);
  const incompatible = { ...document, runtimeRelease: "0.6.176" };
  assert.throws(() => validateCalibrationDocument(incompatible, {
    repositoryRoot: root, plan, targetUrl: "https://cytu.be/r/Kepler-Frontier"
  }), /verified compatible runtime release/);
  assert.throws(() => validateCalibrationDocument({ ...document, targetUrl: "https://cytu.be/r/Other" }, {
    repositoryRoot: root, plan, targetUrl: "https://cytu.be/r/Kepler-Frontier"
  }), /exactly match/);
  const unapproved = structuredClone(document);
  unapproved.viewpoints[0].framing.operatorApproved = false;
  assert.throws(() => validateCalibrationDocument(unapproved, {
    repositoryRoot: root, plan, targetUrl: "https://cytu.be/r/Kepler-Frontier"
  }), /not been explicitly approved/);
  fs.writeFileSync(absolute, Buffer.from("tampered"));
  assert.throws(() => validateCalibrationDocument(document, {
    repositoryRoot: root, plan, targetUrl: "https://cytu.be/r/Kepler-Frontier"
  }), /hash does not match/);
});
