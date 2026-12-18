"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const release = path.join(root, "v-0-6-XXX", `KEPLER-REACH_v${pkg.version}.js`);
const source = fs.readFileSync(release, "utf8");

test("0.6.203 planetary landing runtime parses", () => {
  assert.doesNotThrow(() => new vm.Script(source, { filename: path.basename(release) }));
});

test("free-site landing derives terrain-relative Haven and Luna touchdown frames", () => {
  assert.ok(source.includes('body:"haven",root:planetWorld,radius:CONFIG.planetRadius,profile:terrainProfile'));
  assert.ok(source.includes('body:"moon",root:moonWorld,radius:CONFIG.moonRadius,profile:moonTerrainProfile'));
  assert.ok(source.includes("const clearance=Math.abs(radialDistance-surfaceRadius)"));
  assert.ok(source.includes("const touchdownClearance=landingMarker===freeLandingMarker?1.55:2.4"));
  assert.ok(source.includes("freeSiteReady=specialDockApproach?false:prepareFreeLandingSite()"));
  assert.ok(source.includes("function isNearFreeLandingSurface(maxClearance=220)"));
  assert.ok(source.includes("targetDistance <= 220 || freeSurfaceReady"));
});

test("landed RV is captured and continuously reconstructed in the moving body's local frame", () => {
  assert.ok(source.includes("landedShipLocalPosition=root.worldToLocal(worldPosition.clone())"));
  assert.ok(source.includes("landedShipLocalQuaternion=root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(worldQuaternion).normalize()"));
  assert.ok(source.includes("landedBodyRoot.localToWorld(landedShipLocalPosition.clone())"));
  assert.ok(source.includes("landedBodyRoot.getWorldQuaternion(new THREE.Quaternion()).multiply(landedShipLocalQuaternion).normalize()"));
  const astronomy = source.indexOf('measureFrameTask(subsystemTimings, "astronomy", () => advanceAstronomy(delta));');
  const follow = source.indexOf('if(landingState==="landed"&&landedBodyRoot)syncLandedShipToBody();', astronomy);
  const movement = source.indexOf('measureFrameTask(subsystemTimings, "movement"', astronomy);
  assert.ok(astronomy >= 0 && follow > astronomy && movement > follow, "body-local parking must sync after astronomy and before actor movement");
});

test("boarding releases the landed-body anchor and launches from the RV's actual position", () => {
  assert.ok(source.includes("const launchInPlace = distanceToShip <= 36"));
  assert.ok(source.includes('landedBodyRoot=null;landedShipLocalPosition=null;landedShipLocalQuaternion=null;'));
  assert.ok(source.includes('ship.position.addScaledVector(padUp, 4)'));
});

test("existing Last Stop, Solar Commons and port docking paths remain preferred nearby", () => {
  assert.ok(source.includes('const specialDockApproach=(activeLandingBody==="last"||activeLandingBody==="solar"||activeLandingBody==="port")&&distance<=90'));
  assert.ok(source.includes("createStationLandingMarker(stationGroup,new THREE.Vector3(82,5.95,0),'KR_LAST_STOP_LANDING_MARKER')"));
});
