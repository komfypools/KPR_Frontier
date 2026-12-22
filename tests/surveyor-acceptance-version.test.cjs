"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const runner = fs.readFileSync(path.join(root, "tools/spacetool/surveyor-acceptance.cjs"), "utf8");
const workflow = fs.readFileSync(path.join(root, ".github/workflows/surveyor-browser-acceptance.yml"), "utf8");

test("Surveyor live acceptance targets the active 0.6.209 candidate by default", () => {
  assert.ok(runner.includes('const RELEASE = process.env.KEPLER_RELEASE_UNDER_TEST || "0.6.209";'));
  assert.ok(!runner.includes("page.addScriptTag"));
  assert.ok(runner.includes("Live CyTube runtime mismatch"));
  assert.ok(!runner.includes("v0.6.195 release file injected"));
  assert.ok(workflow.includes('KEPLER_RELEASE_UNDER_TEST: "0.6.209"'));
  assert.ok(workflow.includes("KEPLER-REACH_v0.6.209.js"));
  assert.ok(!workflow.includes("v0.6.195"));
});
