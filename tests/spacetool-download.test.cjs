"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("v0.6.174 exposes SpaceTool JSON download in panel and public API", () => {
  const file = path.join(__dirname, "../v-0-6-XXX/KEPLER-REACH_v0.6.174.js");
  const source = fs.readFileSync(file, "utf8");
  assert.match(source, /DOWNLOAD JSON/);
  assert.match(source, /function downloadHavenSpatialReport\(report\)/);
  assert.match(source, /downloadJSON\(options=\{\}\)/);
  assert.match(source, /URL\.createObjectURL/);
  assert.match(source, /URL\.revokeObjectURL/);
});
