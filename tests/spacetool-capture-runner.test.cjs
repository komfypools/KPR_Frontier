"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { validateTargetUrl, reportFilename, attachCaptureMetadata, acceptCyTubeScriptPermission } = require("../tools/spacetool/capture-runner.cjs");

test("capture runner accepts HTTPS on an explicitly allowed host", () => {
  assert.equal(validateTargetUrl("https://cytu.be/r/MediaEmpire", ["cytu.be"]), "https://cytu.be/r/MediaEmpire");
  assert.equal(validateTargetUrl("https://room.example.org/path", ["example.org"]), "https://room.example.org/path");
});
test("capture runner rejects insecure, credentialed, nonstandard-port and unapproved URLs", () => {
  for (const url of [
    "http://cytu.be/r/MediaEmpire",
    "https://user:pass@cytu.be/r/MediaEmpire",
    "https://cytu.be:8443/r/MediaEmpire",
    "https://evil.example/r/MediaEmpire"
  ]) assert.throws(() => validateTargetUrl(url, ["cytu.be"]));
});
test("capture filenames are timestamped and collision-resistant", () => {
  assert.equal(reportFilename(new Date("2026-12-11T12:34:56.789Z")), "haven-spatial-2026-12-11T12-34-56-789Z.json");
});
test("capture metadata identifies the actual origin, runner and release", () => {
  const report = { schema: "kepler-spatial-inspection/2", status: "OK" };
  const result = attachCaptureMetadata(report, "https://cytu.be/r/MediaEmpire", "2026-12-11T12:00:00.000Z");
  assert.equal(result.capture.targetOrigin, "https://cytu.be");
  assert.equal(result.capture.release, "0.6.174");
  assert.equal(result.capture.runner, "spacetool-playwright-capture/2");
  assert.equal(result.status, "OK");
});

test("capture runner uses Playwright's explicit waitForFunction options argument", () => {
  const source = fs.readFileSync(path.join(__dirname, "../tools/spacetool/capture-runner.cjs"), "utf8");
  assert.match(source, /waitForFunction\([\s\S]*?undefined, \{ timeout: timeoutMs \}\)/);
});

test("permission handler leaves the page alone when CyTube prompt is absent", async () => {
  let evaluated = false;
  const page = {
    waitForFunction: async () => {},
    evaluate: async () => { evaluated = true; return { promptDetected: false, remembered: false, clickedAllow: false }; },
    waitForTimeout: async () => { throw new Error("Unexpected wait after no prompt."); }
  };
  const result = await acceptCyTubeScriptPermission(page);
  assert.equal(evaluated, true);
  assert.equal(result.promptDetected, false);
});
test("permission handler requires both remembered choice and Allow confirmation", async () => {
  let delay = 0;
  const page = {
    waitForFunction: async () => {},
    evaluate: async () => ({ promptDetected: true, remembered: true, clickedAllow: true }),
    waitForTimeout: async ms => { delay = ms; }
  };
  const result = await acceptCyTubeScriptPermission(page);
  assert.equal(result.clickedAllow, true);
  assert.equal(result.remembered, true);
  assert.equal(delay, 1500);
});
test("permission handler fails closed if the remember-choice checkbox is unavailable", async () => {
  const page = {
    waitForFunction: async () => {},
    evaluate: async () => ({ promptDetected: true, remembered: false, clickedAllow: false, error: "Remember-choice checkbox not found." }),
    waitForTimeout: async () => {}
  };
  await assert.rejects(() => acceptCyTubeScriptPermission(page), /could not safely complete it/);
});

test("capture metadata binds a screenshot path, SHA-256 and viewport to the report", () => {
  const evidence = { screenshotPath: "docs/reports/spatial/evidence/test.png", screenshotSha256: "a".repeat(64), screenshotBytes: 1234, viewport: { width: 1440, height: 1000 } };
  const result = attachCaptureMetadata({ schema: "kepler-spatial-inspection/2" }, "https://cytu.be/r/MediaEmpire", "2026-12-11T12:00:00.000Z", evidence);
  assert.equal(result.capture.evidence.screenshotPath, evidence.screenshotPath);
  assert.equal(result.capture.evidence.screenshotSha256, evidence.screenshotSha256);
  assert.deepEqual(result.capture.evidence.viewport, evidence.viewport);
  assert.equal(result.capture.release, "0.6.175");
});
test("runtime evidence API reports mesh inventory and viewpoint without claiming mesh intersections", () => {
  const source = fs.readFileSync(path.join(__dirname, "../v-0-6-XXX/KEPLER-REACH_v0.6.175.js"), "utf8");
  assert.match(source, /meshInventory/);
  assert.match(source, /geometryLevelIntersectionTest:false/);
  assert.match(source, /viewpoint/);
  assert.match(source, /Mesh inventory is descriptive/);
});
