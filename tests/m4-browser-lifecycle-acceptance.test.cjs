"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const runnerPath = path.join(__dirname, "../tools/world-feature/lifecycle-browser-acceptance.cjs");
const workflowPath = path.join(__dirname, "../.github/workflows/m4-browser-lifecycle-acceptance.yml");

test("M4 browser acceptance targets the current package release and can reinject it after reload", () => {
  const source = fs.readFileSync(runnerPath, "utf8");
  const workflow = fs.readFileSync(workflowPath, "utf8");
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "../package.json"), "utf8"));

  assert.doesNotThrow(() => new vm.Script(source, { filename: runnerPath }));
  assert.equal(pkg.version, "0.6.195");
  assert.ok(source.includes('const RELEASE = require(path.join(ROOT, "package.json")).version;'));
  assert.ok(source.includes('const RELEASE_FILE = path.join(ROOT, "v-0-6-XXX", `KEPLER-REACH_v${RELEASE}.js`);'));
  assert.ok(source.includes("timeout: 15000 }).catch(() => {}"));
  assert.ok(source.includes("report.runtimeInjection.afterReloadSource = \"exact checked-out candidate file; re-injected unconditionally after reload\";"));
  assert.ok(!source.includes("if (afterReloadVersion !== RELEASE)"), "Reload acceptance must not trust a same-version CDN runtime instead of the checked-out candidate.");
  assert.ok(source.includes("await page.addScriptTag({ path: RELEASE_FILE });"));
  assert.ok(source.includes("snapshot.ready !== true || !Number.isFinite(size) || size < 1000"), "M4 must wait for a populated, ready One World registry before recording its baseline.");
  assert.ok(source.includes("now - previous.since >= 2000"), "M4 must require a stable population window, not merely the first registered entity.");
  assert.ok(workflow.includes('KEPLER_RELEASE_VERSION: "0.6.195"'));
  assert.ok(workflow.includes("Automatic testing target: YES"));
});
