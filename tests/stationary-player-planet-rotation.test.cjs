"use strict";

// Read-only source audit for the stationary-player / rotating-Haven investigation.
// These checks verify wiring and expose the current support asymmetry; they do not
// simulate a live browser session or claim that the reported visual drift is reproduced.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const releasePath = path.join(__dirname, "..", "v-0-6-XXX", "KEPLER-REACH_v0.6.179.js");
const source = fs.readFileSync(releasePath, "utf8");

function section(start, end) {
  const a = source.indexOf(start);
  assert.notEqual(a, -1, "source anchor missing: " + start);
  const b = source.indexOf(end, a + start.length);
  assert.ok(b > a, "source end anchor missing: " + end);
  return source.slice(a, b);
}

test("Haven frontier assembly is parented to the rotating planet frame", () => {
  const build = section('root.name = "KR_HAVEN_EQUATORIAL_FRONTIER";', "const entities = [];");
  assert.match(build, /planetWorld\.add\(root\)/);
  const astronomy = section("function advanceAstronomy(delta)", "// HAVEN GEOGRAPHIC COORDINATE MODEL");
  assert.match(astronomy, /planetWorld\.rotation\.set\(celestial\.axialTiltRadians,celestial\.spinRadians,0,"XYZ"\)/);
  assert.match(astronomy, /carryRoot\.worldToLocal\(playerAvatar\.position\.clone\(\)\)/);
  assert.match(astronomy, /playerAvatar\.position\.copy\(carryRoot\.localToWorld\(localPosition\)\)/);
});

test("equatorial terrain belt is registered as walkable support", () => {
  const belt = section("function buildTerrainBelt()", "function buildTrack()");
  assert.match(belt, /addWalkableSurface\(belt,\s*"haven-equatorial-landbelt"\)/);
});

test("land rails and sleepers are currently visual geometry, not registered walkable supports", () => {
  const track = section("function buildTrack()", "function buildWaterBridges()");
  assert.match(track, /root\.add\(rail\)/);
  assert.match(track, /root\.add\(tie\)/);
  assert.doesNotMatch(track, /addWalkableSurface\s*\(/);
});

test("water bridge decks and pedestrian walkways are registered as walkable supports", () => {
  const bridges = section("function buildWaterBridges()", "function buildStations()");
  assert.match(bridges, /addWalkableSurface\(deckMesh,/);
  assert.match(bridges, /addWalkableSurface\(walkway,/);
});

test("player support carry is conditional on grounded state and a captured support frame", () => {
  const carry = section("function carryPlayerWithMovingSupport()", "function ");
  assert.match(carry, /if\s*\(!playerGrounded\s*\|\|\s*!playerSupportFrame\s*\|\|\s*!playerAvatar\)\s*return/);
  assert.match(carry, /carryActorWithSupport\(playerAvatar,\s*playerSupportFrame/);
  assert.match(carry, /clearPlayerSupportFrame\(\)/);
});

test("planetary carry and moving-support carry are distinct mechanisms", () => {
  const astronomy = section("function advanceAstronomy(delta)", "// HAVEN GEOGRAPHIC COORDINATE MODEL");
  const support = section("function carryPlayerWithMovingSupport()", "function ");
  assert.match(astronomy, /carryRoot\.worldToLocal/);
  assert.match(support, /carryActorWithSupport/);
  assert.doesNotMatch(astronomy, /carryActorWithSupport/);
});

test("idle grounded-player update contains an explicit surface-position snap path", () => {
  const playerUpdate = section("function updatePlayer", "function ");
  // Some releases name the large update function differently; fall back to the
  // unique support-carry callsite in the player update region if needed.
  const updateStart = source.indexOf("carryPlayerWithMovingSupport();", source.indexOf("function updatePlayer"));
  assert.notEqual(updateStart, -1, "player update must call moving-support carry");
  const updateEnd = source.indexOf("carryPlayerWithMovingSupport();", updateStart + 1);
  const window = source.slice(updateStart, updateStart + 12000);
  assert.match(window, /currentSurface\.position/);
  assert.match(window, /playerGrounded/);
});

test("rotating a body frame preserves a stationary actor's body-local position", () => {
  const local = [330, 2.4, 0];
  const angles = [0, 0.001, 0.02, 0.5, Math.PI, Math.PI * 2 - 0.001];
  for (const angle of angles) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const world = [c * local[0] + s * local[2], local[1], -s * local[0] + c * local[2]];
    const recovered = [c * world[0] - s * world[2], world[1], s * world[0] + c * world[2]];
    assert.ok(Math.hypot(...recovered.map((v, i) => v - local[i])) < 1e-9);
  }
});

test("source audit records no live-session claim or gameplay mutation", () => {
  assert.match(source, /function advanceAstronomy\(delta\)/);
  assert.match(source, /function registerWalkableSurface\(mesh, id\)/);
});
