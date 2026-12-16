"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));
const releasePath = path.join(__dirname, "..", "v-0-6-XXX", "KEPLER-REACH_v" + packageJson.version + ".js");
const source = fs.readFileSync(releasePath, "utf8");

function loadCoordinateModel() {
  const start = source.indexOf("// HAVEN GEOGRAPHIC COORDINATE MODEL");
  const end = source.indexOf("// HAVEN NAVIGATION + SPATIAL INSPECTION MODEL", start);
  assert.ok(start >= 0 && end > start, "geographic coordinate model must be present before the world clock");
  const sandbox = {};
  vm.runInNewContext(source.slice(start, end) + "\nthis.HavenCoordinateModel = HavenCoordinateModel;", sandbox, {
    filename: "HavenCoordinateModel.extract.js"
  });
  return sandbox.HavenCoordinateModel;
}

test("geographic coordinate convention matches the terrain generator axes", () => {
  const model = loadCoordinateModel();
  assert.equal(Array.from(model.directionFromLatLon(0, 0), v => Math.round(v * 1e9) / 1e9).join(","), "1,0,0");
  assert.equal(Array.from(model.directionFromLatLon(0, 90), v => Math.round(v * 1e9) / 1e9).join(","), "0,0,1");
  assert.equal(Array.from(model.directionFromLatLon(90, 0), v => Math.round(v * 1e9) / 1e9).join(","), "0,1,0");
  assert.match(model.convention, /\+X prime meridian/);
});

test("latitude and east-positive longitude round-trip across representative locations", () => {
  const model = loadCoordinateModel();
  for (const [lat, lon] of [[0, 0], [45, 90], [-33.9, 151.2], [89.5, -179.9], [-90, 0]]) {
    const result = model.latLonFromDirection(model.directionFromLatLon(lat, lon));
    assert.ok(Math.abs(result.latitudeDegrees - lat) < 1e-9);
    if (Math.abs(lat) < 90) {
      const deltaLon = ((result.longitudeDegrees - lon + 540) % 360) - 180;
      assert.ok(Math.abs(deltaLon) < 1e-9);
    }
  }
});

test("great-circle distance and initial bearing are physically coherent", () => {
  const model = loadCoordinateModel();
  const origin = { latitudeDegrees: 0, longitudeDegrees: 0 };
  const east = { latitudeDegrees: 0, longitudeDegrees: 1 };
  assert.ok(Math.abs(model.surfaceDistanceM(origin, east, 330) - 330 * Math.PI / 180) < 1e-9);
  assert.ok(Math.abs(model.initialBearingDegrees(origin, east) - 90) < 1e-9);
  assert.ok(Math.abs(model.initialBearingDegrees(origin, { latitudeDegrees: 1, longitudeDegrees: 0 })) < 1e-9);
});

test("destination calculation reverses great-circle distance and bearing", () => {
  const model = loadCoordinateModel();
  const origin = { latitudeDegrees: 12.5, longitudeDegrees: -44.2 };
  const destination = model.destinationPoint(origin, 123, 125, 330);
  const distance = model.surfaceDistanceM(origin, destination, 330);
  assert.ok(Math.abs(distance - 125) < 1e-7);
  assert.ok(Math.abs(model.initialBearingDegrees(origin, destination) - 123) < 1e-8);
});

test("invalid coordinates and radii are rejected", () => {
  const model = loadCoordinateModel();
  assert.throws(() => model.directionFromLatLon(91, 0), /latitudeDegrees/);
  assert.throws(() => model.latLonFromDirection([0, 0, 0]), /non-zero/);
  assert.throws(() => model.surfaceDistanceM({ latitudeDegrees: 0, longitudeDegrees: 0 }, { latitudeDegrees: 0, longitudeDegrees: 0 }, 0), /positive/);
  assert.throws(() => model.destinationPoint({ latitudeDegrees: 0, longitudeDegrees: 0 }, 0, -1, 330), /non-negative/);
});

test("live geography and navigation APIs are exposed and explicitly label route limitations", () => {
  assert.match(source, /geography:\s*\{/);
  assert.match(source, /current\(\)\s*\{ const frame=getControlFrame\(\); return frame \? getCurrentGeographicPosition/);
  assert.match(source, /navigation:\s*\{/);
  assert.match(source, /obstacleClearance:"not-evaluated"/);
  assert.match(source, /terrain-following route planner/);
  assert.match(source, /HAVEN WORLD DATA/);
  assert.match(source, /SHARED TIME AUTHORITY NOT CONNECTED/);
  assert.match(source, /clock.status==="STALE"\?"AUTHORITY SAMPLE EXPIRED"/);
  assert.match(source, /solarEventsAt\(position.latitudeDegrees,position.longitudeDegrees,clock.worldSeconds\)/);
  assert.match(source, /SUNRISE .*SUNSET .*LOCAL SOLAR/);
  assert.match(source, /updateWorldInfoPanel\(time\)/);
  assert.match(source, /geography: getCurrentGeographicPosition\(frame\)/);
  assert.match(source, /east.applyQuaternion\(bodyRotation\);north.applyQuaternion\(bodyRotation\)/);
});
