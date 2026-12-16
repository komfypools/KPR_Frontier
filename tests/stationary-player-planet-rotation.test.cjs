"use strict";

// Read-only source audit. It verifies code wiring and identifies support asymmetry;
// it is not a live-browser reproduction and does not assert the visual bug is confirmed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.join(__dirname, "..", "v-0-6-XXX", "KEPLER-REACH_v" + JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version + ".js"), "utf8");
function section(start, end) {
  const a = source.indexOf(start);
  assert.notEqual(a, -1, "missing source anchor: " + start);
  const b = source.indexOf(end, a + start.length);
  assert.ok(b > a, "missing end anchor: " + end);
  return source.slice(a, b);
}

test("Haven frontier and railway are children of the rotating planet frame", () => {
  const assembly = section('root.name = "KR_HAVEN_EQUATORIAL_FRONTIER";', "const entities = [];");
  assert.match(assembly, /planetWorld\.add\(root\)/);
  const astronomy = section("function advanceAstronomy(delta)", "// HAVEN GEOGRAPHIC COORDINATE MODEL");
  assert.match(astronomy, /planetWorld\.rotation\.set/);
  assert.match(astronomy, /carryRoot\.worldToLocal\(playerAvatar\.position\.clone\(\)\)/);
  assert.match(astronomy, /playerAvatar\.position\.copy\(carryRoot\.localToWorld\(localPosition\)\)/);
});

test("the equatorial landbelt is a registered walkable support", () => {
  const belt = section("function buildBelt()", "function buildTrack()");
  assert.match(belt, /addWalkableSurface\(belt,\s*"haven-equatorial-landbelt"\)/);
});

test("land rails and sleepers are not independently registered as walkable supports", () => {
  const track = section("function buildTrack()", "function buildWaterBridges()");
  assert.match(track, /root\.add\(rail\)/);
  assert.match(track, /root\.add\(tie\)/);
  assert.doesNotMatch(track, /addWalkableSurface\s*\(/);
});

test("water bridge deck and walkway meshes are registered as walkable supports", () => {
  const bridges = section("function buildWaterBridges()", "function buildStations()");
  assert.match(bridges, /addWalkableSurface\(deckMesh,/);
  assert.match(bridges, /addWalkableSurface\(walkway,/);
});

test("moving-support carry requires a grounded player and captured support frame", () => {
  const carry = section("function carryPlayerWithMovingSupport()", "function ");
  assert.match(carry, /!playerGrounded\s*\|\|\s*!playerSupportFrame\s*\|\|\s*!playerAvatar/);
  assert.match(carry, /carryActorWithSupport\(playerAvatar,\s*playerSupportFrame/);
});

test("planetary transform carry and moving-support carry are separate code paths", () => {
  const astronomy = section("function advanceAstronomy(delta)", "// HAVEN GEOGRAPHIC COORDINATE MODEL");
  const support = section("function carryPlayerWithMovingSupport()", "function ");
  assert.match(astronomy, /carryRoot\.worldToLocal/);
  assert.doesNotMatch(astronomy, /carryActorWithSupport/);
  assert.match(support, /carryActorWithSupport/);
});

test("idle grounded-player update snaps to the sampled support position", () => {
  const updateStart = source.indexOf("carryPlayerWithMovingSupport();", source.indexOf("const turn ="));
  assert.notEqual(updateStart, -1, "surface player update must carry moving support");
  const window = source.slice(updateStart, updateStart + 12000);
  assert.match(window, /sampleFootSupport\(playerAvatar\.position/);
  assert.match(window, /playerAvatar\.position\.copy\(currentSurface\.position\)/);
  assert.match(window, /else if \(currentSurface\)/);
});

test("body-local coordinates are invariant under a rotating orthonormal frame", () => {
  const local = [330, 2.4, 0];
  for (const angle of [0, 0.001, 0.02, 0.5, Math.PI, Math.PI * 2 - 0.001]) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const world = [c * local[0] + s * local[2], local[1], -s * local[0] + c * local[2]];
    const recovered = [c * world[0] - s * world[2], world[1], s * world[0] + c * world[2]];
    assert.ok(Math.hypot(...recovered.map((v, i) => v - local[i])) < 1e-9);
  }
});
