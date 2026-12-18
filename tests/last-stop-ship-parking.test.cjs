"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const source = fs.readFileSync(path.join(root, "v-0-6-XXX", `KEPLER-REACH_v${pkg.version}.js`), "utf8");
test("runtime reports the package version in its visible HUD", () => {
  assert.doesNotThrow(() => new vm.Script(source));
  assert.match(source, /PROCEDURAL UNIVERSE \/\/ BUILD 0\\.6\\.203/);
});
test("Last Stop startup stores RV transform relative to the moving station root", () => {
  assert.match(source, /captureLandedBodyFrame\(stationGroup\);/);
  assert.match(source, /landedShipLocalPosition=root\.worldToLocal\(worldPosition\.clone\(\)\)/);
  assert.match(source, /shipParked=root===station/);
});
test("station-relative RV transform is reapplied after astronomy and not overwritten by static park pose", () => {
  const astronomy=source.indexOf('measureFrameTask(subsystemTimings, "astronomy", () => advanceAstronomy(delta));');
  const sync=source.indexOf('if(landedBodyRoot)syncLandedShipToBody();',astronomy);
  const movement=source.indexOf('measureFrameTask(subsystemTimings, "movement"',astronomy);
  assert.ok(astronomy>=0 && sync>astronomy && movement>sync);
  assert.ok(source.indexOf('if (!landedBodyRoot) {',movement)>movement);
});
test("Last Stop landing captures station frame and boarding releases the anchor", () => {
  assert.match(source, /activeLandingBody==="last"\?station:null/);
  assert.match(source, /landedBodyRoot=null;landedShipLocalPosition=null;landedShipLocalQuaternion=null;/);
});
test("unmigrated Haven frontier buildings, equatorial railway and train are not spawned", () => {
  assert.match(source, /const ENABLE_LEGACY_HAVEN_FRONTIER = false;/);
  assert.match(source, /if \(ENABLE_LEGACY_HAVEN_FRONTIER\) \{\s*havenEquatorialFrontier = installHavenEquatorialFrontier/);
});
