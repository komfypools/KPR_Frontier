"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const repoRoot = path.resolve(__dirname, "..");
const releaseDirectory = path.join(repoRoot, "v-0-6-XXX");
const expectedVersion = "0.6.195";
const expectedFilename = `KEPLER-REACH_v${expectedVersion}.js`;
const escapedVersion = expectedVersion.replaceAll(".", "[.]");
const releasePath = path.join(releaseDirectory, expectedFilename);

test("current release exists at the canonical versioned path", () => {
  assert.ok(fs.existsSync(releasePath), `Missing ${path.relative(repoRoot, releasePath)}`);
  assert.ok(fs.statSync(releasePath).isFile());
});

test("current release filename, header and runtime metadata agree", () => {
  const source = fs.readFileSync(releasePath, "utf8");
  assert.match(source, new RegExp(`KEPLER REACH ${escapedVersion}`));
  assert.ok(source.includes('version: "' + expectedVersion + '"'));
});


test("v0.6.195 preserves guided capture and instanced inventory while improving Surveyor accuracy", () => {
  const source = fs.readFileSync(releasePath, "utf8");
  assert.ok(source.includes('schema: "kepler-camera-navigation/1"'));
  assert.ok(source.includes("cameraNavigation: CameraNavigationService"));
  assert.ok(source.includes("verifyFraming({pointsM,margin})"));
  const hook = source.indexOf("CameraNavigationService.update(delta);");
  const render = source.indexOf("renderer.render(scene, camera);", hook);
  assert.ok(hook >= 0 && render > hook, "camera override must run immediately before the frame render");
  assert.ok(source.includes('schema: "kepler-live-integration/1"'));
  assert.ok(source.includes("sharedWorldSync: false"));
  assert.ok(source.includes("guidedCapture: GuidedCaptureService"));
  assert.ok(source.includes("spacetool-live-capture-bundle/1"));
  assert.ok(source.includes("APPROVE FRAMING & CAPTURE"), "legacy calibration implementation remains available by explicit API");
  assert.ok(!source.includes("GuidedCaptureService.ensureInstalled();"), "legacy capture UI must not auto-mount in the game display");
  assert.ok(source.includes("createSpatialInventoryReconciliationCounter"));
  assert.ok(source.includes("createSpatialInventoryIdentityTracker"));
  assert.ok(source.includes("getSpatialInventoryInstanceBounds"));
  assert.ok(source.includes("duplicateInstancedInstance"));
  assert.ok(source.includes("uniqueInstancedMeshParents:instanceIdentity.instancedMeshParents"));
  assert.ok(source.includes("inventoryReconciliation:{activeEntityRecords:entityReconciliation"));
  assert.ok(source.includes('accountingComplete:entityReconciliation.accountingComplete&&supplementalReconciliation.accountingComplete'));
});


test("v0.6.195 SpaceTool includes improved coordinate navigation, confidence-aware object identification and survey export", () => {
  const source = fs.readFileSync(releasePath, "utf8");
  for (const marker of [
    "SURVEYOR // LOCATION",
    "SEND / GO TO",
    "USE MY LOCATION",
    "IDENTIFY OBJECT: OFF",
    "EXPORT SURVEY JSON",
    "kepler-haven-survey-record/4",
    "MEASURE DISTANCE: OFF",
    "two-point Euclidean world-space distance",
    "const pointerX=event.clientX-rect.left,pointerY=event.clientY-rect.top",
    "normalizedScreenPoint:surveyPointer.toArray()",
    "document.exitPointerLock()",
    "document.addEventListener(\"pointerlockchange\",enforceSurveyPointerUnlock)",
    "document.removeEventListener(\"pointerlockchange\",enforceSurveyPointerUnlock)",
    "pointer lock released; click the first point",
    "measurements:surveyMeasurements.slice()",
    "latitudeInput.value.trim()?Number(latitudeInput.value):null",
    "localStorage.setItem(\"kr-surveyor-field-notes-v1\"",
    "HavenCoordinateModel.directionFromLatLon(latitude,longitude)",
    "CameraNavigationService.navigate",
    "surveyRaycaster.intersectObject(scene,true)",
    "worldAabbM",
    "bodyLocal100mCell",
    "kr-surveyor-location"
  ]) assert.ok(source.includes(marker), "Missing Surveyor feature marker: " + marker);
  assert.ok(source.includes('removeEventListener("pointerdown",surveyIdentifyPointer,true)'), "Identify listener must be removed during teardown");
  assert.ok(source.includes("it does not move your character"), "Coordinate navigation must distinguish camera navigation from player teleportation");
});

test("v0.6.195 exposes private production runtime ports without creating a parallel registry", () => {
  const source = fs.readFileSync(releasePath, "utf8");
  for (const marker of [
    'schema: "kepler-world-feature-runtime-ports/1"',
    "function createWorldFeatureRuntimePorts()",
    "solidColliders,",
    "walkableSurfaces,",
    "registerPhysicalWorldEntity,",
    "removeWorldEntity,",
    "registerWalkableSurface,",
    "evaluateActorPhysics(options = {})",
    "sampleFootSupport(position, up, options = {})",
    "solidCache = new WeakMap()",
    "solidSpatialFrame = -1"
  ]) assert.ok(source.includes(marker), "Missing M5 production runtime port: " + marker);
  assert.ok(source.includes("runtimePorts() { return createWorldFeatureRuntimePorts(); }"));
});

test("current release parses as JavaScript without executing browser code", () => {
  const source = fs.readFileSync(releasePath, "utf8");
  assert.doesNotThrow(() => new vm.Script(source, { filename: expectedFilename }));
});

test("previous releases are preserved", () => {
  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.161.js")));
  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.162.js")));
  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.174.js")));
  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.175.js")));
  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.176.js")));
  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.177.js")));
  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.178.js")));
  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.179.js")));
  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.180.js")));
  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.181.js")));
  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.192.js")));
  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.193.js")));\n  assert.ok(fs.existsSync(path.join(releaseDirectory, "KEPLER-REACH_v0.6.194.js")));
});

test("versioned JavaScript files use the canonical filename convention", () => {
  const entries = fs.readdirSync(releaseDirectory, { withFileTypes: true });
  const malformed = entries
    .filter(entry => entry.isFile() && /^KEPLER-REACH_v0[._-]6[._-]/i.test(entry.name))
    .filter(entry => !/^KEPLER-REACH_v0\.6\.\d+\.js$/.test(entry.name))
    .map(entry => entry.name)
    .filter(name => !["KEPLER-REACH_v0_6_136.js", "KEPLER-REACH_v0.6.190 (1).js"].includes(name));
  assert.deepEqual(malformed, []);
});

test("v0.6.195 spatial inspection exports stable Haven planet-local positions and frame provenance", () => {
  const source = fs.readFileSync(releasePath, "utf8");
  for (const marker of [
    'schema:"kepler-spatial-inspection/3"',
    'coordinateFrame:"haven-planet-local"',
    'transformAuthority:"planetWorld.matrixWorld"',
    "worldToPlanetMatrixElements",
    "planetLocalCoordinateFrame:havenPlanetFrame?",
    "planetLocalPositionM:toPlanetLocalPosition(worldPositionM)",
    "planetLocalBoundsM",
    "boundsMethod:"
  ]) assert.ok(source.includes(marker), "Missing planet-local survey marker: " + marker);
  assert.ok(source.includes("planetWorld.matrixWorld.clone().invert()") || source.includes("matrixWorld.clone().invert()"), "planet-local conversion must use the inverse authoritative body transform");
});
