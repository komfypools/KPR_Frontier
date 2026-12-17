"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const APPROVED_BASELINE_VERSION = "0.6.195";
assert.equal(packageJson.version, APPROVED_BASELINE_VERSION, "Testing baseline must remain KEPLER REACH " + APPROVED_BASELINE_VERSION + " until an explicit baseline change is approved.");
const currentReleaseFile = "KEPLER-REACH_v" + packageJson.version + ".js";
const currentReleasePath = path.join(root, "v-0-6-XXX", currentReleaseFile);

const currentReleaseTests = [
  "haven-coordinate-model.test.cjs",
  "haven-navigation-spatial.test.cjs",
  "haven-astronomy-model.test.cjs",
  "haven-calendar.test.cjs",
  "haven-schedule-model.test.cjs",
  "world-clock-service.test.cjs",
  "world-time-authority-client.test.cjs",
  "stationary-player-planet-rotation.test.cjs",
  "spatial-inventory-reconciliation.test.cjs",
  "surveyor-ui.test.cjs"
];

test("package version resolves to an existing versioned runtime release", () => {
  assert.ok(fs.existsSync(currentReleasePath), "Missing current runtime release: " + currentReleasePath);
});

test("core runtime model tests target the package's current release", () => {
  for (const file of currentReleaseTests) {
    const testPath = path.join(__dirname, file);
    const source = fs.readFileSync(testPath, "utf8");
    const targetsCurrentRelease =
      source.includes(currentReleaseFile) ||
      (/packageJson\.version/.test(source) && /KEPLER-REACH_v/.test(source)) || (/package\.json/.test(source) && /KEPLER-REACH_v/.test(source) && /\.version/.test(source));
    assert.ok(
      targetsCurrentRelease,
      file + " must test " + currentReleaseFile + " or resolve it from package.json rather than a historical runtime"
    );
  }
});


test("candidate-specific Surveyor tests target the declared development candidate", () => {
  const manifestPath = path.join(root, "docs", "architecture", "KEPLER_REACH_CURRENT_CANDIDATE.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const candidateTestPath = path.join(__dirname, "surveyor-candidate-ui.test.cjs");
  const candidateTest = fs.readFileSync(candidateTestPath, "utf8");
  assert.ok(candidateTest.includes("KEPLER-REACH_v" + manifest.candidateRelease + ".js"));
  assert.equal(manifest.releaseStatus, "development-candidate");
  assert.equal(manifest.deployedToLiveRoom, false);
});

test("M3 browser acceptance resolves the package's current runtime release", () => {
  const runnerPath = path.join(root, "tools", "world-feature", "browser-acceptance.cjs");
  const runner = fs.readFileSync(runnerPath, "utf8");
  assert.ok(runner.includes("const RELEASE = process.env.KEPLER_RELEASE_UNDER_TEST || PACKAGE.version"));
  assert.ok(runner.includes('const RELEASE_FILE = "KEPLER-REACH_v" + RELEASE + ".js"'));
  assert.ok(runner.includes('const RELEASE_PATH = path.join(ROOT, "v-0-6-XXX", RELEASE_FILE)'));
  assert.ok(!runner.includes("0.6.193"), "browser acceptance must not pin a historical runtime");
});
