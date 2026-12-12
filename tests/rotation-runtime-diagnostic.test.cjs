"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze, finiteVector, vectorDistance, boundedNumber } = require("../tools/spacetool/rotation-runtime-diagnostic.cjs");

test("runtime diagnostic accepts finite vector representations only", () => {
  assert.deepEqual(finiteVector([1, 2, 3]), [1, 2, 3]);
  assert.deepEqual(finiteVector({ x: 1, y: 2, z: 3 }), [1, 2, 3]);
  assert.equal(finiteVector({ x: 1, y: 2, z: NaN }), null);
  assert.equal(vectorDistance([0, 0, 0], [3, 4, 0]), 5);
  assert.equal(vectorDistance(null, [0, 0, 0]), null);
});

test("runtime diagnostic summarizes stationary grounded observations and support changes", () => {
  const samples = [
    { t: 1000, mode: "on-foot", onFoot: true, grounded: true, supportId: "rail", geography: { ready: true, position: { ready: true, positionM: [10, 2, 3] } }, playerWorldPosition: [100, 2, 3] },
    { t: 1500, mode: "on-foot", onFoot: true, grounded: true, supportId: "rail", geography: { ready: true, position: { ready: true, positionM: [10, 2, 3] } }, playerWorldPosition: [100, 2, 3] },
    { t: 2000, mode: "on-foot", onFoot: true, grounded: false, supportId: "terrain", geography: { ready: true, position: { ready: true, positionM: [10.1, 2, 3] } }, playerWorldPosition: [100.1, 2, 3] }
  ];
  const summary = analyze(samples);
  assert.equal(summary.sampleCount, 3);
  assert.equal(summary.elapsedSeconds, 1);
  assert.equal(summary.onFootSamples, 3);
  assert.equal(summary.groundedSamples, 2);
  assert.equal(summary.validGeographySamples, 3);
  assert.ok(Math.abs(summary.geographyLocalPositionDeltaM - 0.1) < 1e-9);
  assert.equal(summary.supportIdentityChanges, 1);
  assert.deepEqual(summary.supportIds, ["rail", "terrain"]);
});

test("runtime diagnostic handles missing player and geography data without inventing measurements", () => {
  const summary = analyze([{ t: 1 }, { t: 501 }]);
  assert.equal(summary.onFootSamples, 0);
  assert.equal(summary.groundedSamples, 0);
  assert.equal(summary.geographyLocalPositionDeltaM, null);
  assert.equal(summary.playerWorldPositionDeltaM, null);
  assert.deepEqual(summary.supportIds, ["none"]);
});

test("runtime diagnostic bounds sampling configuration", () => {
  assert.equal(boundedNumber("UNSET_ROTATION_TEST_VALUE", 500, 100, 1000), 500);
  assert.throws(() => boundedNumber("UNSET_ROTATION_TEST_VALUE", 50, 100, 1000));
});

test("runtime diagnostic reads the live API's direct geography and self-player shapes", () => {
  const samples = [
    {
      t: 1000, mode: "walk", onFoot: true, grounded: true,
      playerWorldPosition: [-985.2, 45.9, -655.39],
      geography: { ready: true, bodyLocalPositionM: { x: -985.2, y: 45.9, z: -655.39 } },
      navigation: { ready: true, position: { bodyLocalPositionM: { x: -985.2, y: 45.9, z: -655.39 } } }
    },
    {
      t: 2000, mode: "walk", onFoot: true, grounded: true,
      playerWorldPosition: [-984.2, 45.9, -655.39],
      geography: { ready: true, bodyLocalPositionM: { x: -984.2, y: 45.9, z: -655.39 } },
      navigation: { ready: true, position: { bodyLocalPositionM: { x: -984.2, y: 45.9, z: -655.39 } } }
    }
  ];
  const summary = analyze(samples);
  assert.equal(summary.modes[0], "walk");
  assert.equal(summary.onFootSamples, 2);
  assert.equal(summary.groundedSamples, 2);
  assert.equal(summary.validGeographySamples, 2);
  assert.equal(summary.geographyLocalPositionDeltaM, 1);
  assert.equal(summary.navigationLocalPositionDeltaM, 1);
  assert.equal(summary.playerWorldPositionDeltaM, 1);
});

test("runtime diagnostic distinguishes Haven surface observations from orbital station observations", () => {
  const samples = [
    { t: 1000, onFoot: true, grounded: true, location: { surfaceBody: "haven", structure: "railway" }, geography: { ready: true, bodyLocalPositionM: { x: 1, y: 2, z: 3 } } },
    { t: 2000, onFoot: true, grounded: true, location: { station: "last-stop", surfaceBody: null, gravityField: "last-stop-deck" }, geography: { ready: true, bodyLocalPositionM: { x: 1, y: 2, z: 3 } } }
  ];
  const summary = analyze(samples);
  assert.equal(summary.surfaceBodySamples, 1);
  assert.equal(summary.stationSamples, 1);
  assert.deepEqual(summary.structures, ["railway"]);
  assert.deepEqual(summary.gravityFields, ["last-stop-deck"]);
});

test("runtime diagnostic tracks physics support grounding and player-to-support offset", () => {
  const samples = [
    { t: 1000, onFoot: true, grounded: true, supportGrounded: true, supportId: "haven-station-platform-0", supportDistanceM: 0.42 },
    { t: 1500, onFoot: true, grounded: true, supportGrounded: true, supportId: "haven-station-platform-0", supportDistanceM: 0.43 },
    { t: 2000, onFoot: true, grounded: false, supportGrounded: false, supportId: null, supportDistanceM: null }
  ];
  const summary = analyze(samples);
  assert.equal(summary.supportGroundedSamples, 2);
  assert.equal(summary.supportIdentityChanges, 1);
  assert.deepEqual(summary.supportIds, ["haven-station-platform-0", "none"]);
});

test("runtime diagnostic detects accidental character/controller handoff during the observation window", () => {
  const summary = analyze([
    { t: 1, character: { id: "moonman" }, controller: { source: "rotation-runtime-probe" } },
    { t: 2, character: { id: "moonman" }, controller: { source: "rotation-runtime-probe" } },
    { t: 3, character: { id: "explorer" }, controller: { source: "human" } }
  ]);
  assert.deepEqual(summary.characterIds, ["moonman", "explorer"]);
  assert.deepEqual(summary.controllerSources, ["rotation-runtime-probe", "human"]);
  assert.equal(summary.characterIdentityChanges, 1);
});

test("runtime diagnostic identifies only verified nearest railway platform support samples", () => {
  const summary = analyze([
    { t: 1000, onFoot: true, grounded: true, supportGrounded: true, supportId: "terrain:haven", railwayTargetWalkableId: "haven-station-platform-0" },
    { t: 1500, onFoot: true, grounded: true, supportGrounded: true, supportId: "haven-station-platform-0", railwayTargetWalkableId: "haven-station-platform-0" },
    { t: 2000, onFoot: true, grounded: true, supportGrounded: true, supportId: "haven-station-platform-0", railwayTargetWalkableId: "haven-station-platform-0" }
  ]);
  assert.equal(summary.railwayPlatformSamples, 2);
});

test("runtime diagnostic measures platform-local drift independently of world rotation", () => {
  const summary = analyze([
    { t: 1000, supportLocalPositionM: [1, 2, 3], playerWorldPosition: [10, 20, 30] },
    { t: 2000, supportLocalPositionM: [1.03, 2, 3], playerWorldPosition: [-10, 20, 30] },
    { t: 3000, supportLocalPositionM: [1.04, 2, 3], playerWorldPosition: [10, -20, 30] }
  ]);
  assert.ok(Math.abs(summary.supportLocalPositionDeltaM - 0.04) < 1e-9);
  assert.ok(Math.abs(summary.supportLocalPositionMaxDeviationM - 0.04) < 1e-9);
  assert.equal(summary.supportLocalPositionSamples, 3);
});

test("runtime diagnostic measures drift in the active physics support frame", () => {
  const summary = analyze([
    { t: 1000, currentSupportLocalPositionM: [0, 0.5, 0], supportId: "haven-equatorial-landbelt" },
    { t: 2000, currentSupportLocalPositionM: [0.01, 0.5, 0], supportId: "haven-equatorial-landbelt" },
    { t: 3000, currentSupportLocalPositionM: [0.02, 0.5, 0], supportId: "haven-equatorial-landbelt" }
  ]);
  assert.ok(Math.abs(summary.currentSupportLocalPositionDeltaM - 0.02) < 1e-9);
  assert.ok(Math.abs(summary.currentSupportLocalPositionMaxDeviationM - 0.02) < 1e-9);
  assert.equal(summary.currentSupportLocalPositionSamples, 3);
});
