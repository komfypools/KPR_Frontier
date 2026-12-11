"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { validateTargetUrl, reportFilename, attachCaptureMetadata } = require("../tools/spacetool/capture-runner.cjs");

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
  assert.equal(result.capture.runner, "spacetool-playwright-capture/1");
  assert.equal(result.status, "OK");
});

test("capture runner uses Playwright's explicit waitForFunction options argument", () => {
  const source = fs.readFileSync(path.join(__dirname, "../tools/spacetool/capture-runner.cjs"), "utf8");
  assert.match(source, /waitForFunction\([\s\S]*?undefined, \{ timeout: timeoutMs \}\)/);
});
