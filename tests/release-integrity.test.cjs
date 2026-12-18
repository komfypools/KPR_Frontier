"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const repoRoot = path.resolve(__dirname, "..");
const releaseDirectory = path.join(repoRoot, "v-0-6-XXX");
const packageJson = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));
const expectedVersion = packageJson.version;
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


test("v0.6.203 preserves guided capture and instanced inventory while improving Surveyor accuracy", () => {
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


test("v0.6.203 SpaceTool includes improved coordinate navigation, confidence-aware object identification and survey export", () => {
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
    "const measurements=surveyMeasurements.map",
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

test("current release parses as JavaScript without executing browser code", () => {
  const source = fs.readFileSync(releasePath, "utf8");
  assert.doesNotThrow(() => new vm.Script(source, { filename: expectedFilename }));
});

test("v0.6.203 supports free-site Haven/Luna landings and body-local RV parking", () => {
  const source = fs.readFileSync(releasePath, "utf8");
  for (const marker of [
    "function prepareFreeLandingSite()",
    'body:"haven",root:planetWorld,radius:CONFIG.planetRadius,profile:terrainProfile',
    'body:"moon",root:moonWorld,radius:CONFIG.moonRadius,profile:moonTerrainProfile',
    "function captureLandedBodyFrame(rootOverride=null)",
    "function syncLandedShipToBody()",
    "captureLandedBodyFrame(stationGroup);",
    'if(landedBodyRoot)syncLandedShipToBody();'
  ]) assert.ok(source.includes(marker), "Missing planetary landing marker: " + marker);
  assert.ok(source.includes("freeSiteReady=specialDockApproach?false:prepareFreeLandingSite()"));
  assert.ok(source.includes("const launchInPlace = distanceToShip <= 36"));
  assert.ok(source.includes("ship.position.copy(stationGroup.localToWorld(new THREE.Vector3(82,7.3,0)))"), "Preserve Last Stop home-dock spawn");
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

 
test("v0.6.203 does not spawn the unmigrated Haven frontier buildings, railway or Long Haul train", () => {
  const source = fs.readFileSync(releasePath, "utf8");
  assert.ok(source.includes("const ENABLE_LEGACY_HAVEN_FRONTIER = false;"));
  assert.match(source, /if \(ENABLE_LEGACY_HAVEN_FRONTIER\) \{\s*havenEquatorialFrontier = installHavenEquatorialFrontier/);
  assert.ok(source.includes('loco.name = "KR_LONG_HAUL_IRON_HORSE"'), "legacy generator remains available for reference but is not installed");
});

test("M4 development candidate 0.6.197 exists and contains cancellable time polling and owned mobile listeners", () => {
  const candidate = path.join(releaseDirectory, "KEPLER-REACH_v0.6.197.js");
  assert.ok(fs.existsSync(candidate), "Missing M4 development candidate 0.6.197");
  const source = fs.readFileSync(candidate, "utf8");
  assert.match(source, /KEPLER REACH 0\.6\.197/);
  assert.ok(source.includes('version: "0.6.197"'));
  assert.ok(source.includes("HavenTimeAuthorityClient.stop();"));
  assert.ok(source.includes("const syncGeneration = generation;"));
  assert.ok(source.includes("if (running && startGeneration === generation) scheduleNext();"));
  assert.ok(source.includes('window.removeEventListener("orientationchange", handleMobileOrientationChange)'));
  assert.ok(source.includes('window.removeEventListener("resize", handleMobileControlResize)'));
  assert.ok(source.includes("createBrowserWorldFeatureLifecycleAdapter"));
  assert.ok(source.includes("markReserved"));
  assert.ok(source.includes("createLifecycleAdapter(options"));
  assert.ok(source.includes("Each reparent operation must return a rollback function."));
  assert.ok(source.includes("function updateDefinition(id,definition)"));
  assert.ok(source.includes("registerWorldCollider"));
  assert.ok(source.includes("registerWorldNavigationObstacle"));
  assert.ok(source.includes("registerWorldInteractionVolume"));
  assert.ok(source.includes("render: Object.freeze({"));
  assert.ok(source.includes("persistence:existing&&existing.persistence||\"session\""));
  assert.ok(source.includes("roles: Object.freeze({"));
  assert.ok(source.includes("identity.updateDefinition(item.id,definition)"));
  assert.ok(source.includes("function reparent(id,newParentId)"));
  assert.ok(source.includes("render: Object.freeze({"));
  assert.ok(source.includes("identity.reparent(child.id,options.newParentId)"));


});

test("v0.6.198 architecture acceptance candidate enforces declared physical roles and durable lifecycle journals", () => {
  const candidate = path.join(releaseDirectory, "KEPLER-REACH_v0.6.198.js");
  assert.ok(fs.existsSync(candidate), "Missing v0.6.198 architecture acceptance candidate");
  const source = fs.readFileSync(candidate, "utf8");
  assert.ok(source.includes("KEPLER REACH 0.6.198"));
  assert.ok(source.includes('version: "0.6.198"'));
  assert.ok(source.includes("A durable lifecycle journal with write/get/remove is required."));
  assert.ok(source.includes("WorldFeature declares required physical."));
  assert.ok(source.includes("Required lifecycle stage "));
  assert.ok(source.includes('interactionVolumes=all.filter(e=>e.tags.includes("interactable")||e.tags.includes("interaction"))'));
  assert.ok(source.includes('REGISTERED_NAVIGATION_OBSTACLE'));
  assert.ok(source.includes('checkObstacles(from,to){return havenRouteObstacleCheck(from,to);}'));
  assert.ok(source.includes('const ROLE_STAGE=Object.freeze({physical:"collision",support:"support",navigation:"navigation",interactions:"interactions"})'));
  assert.ok(source.includes('Object.prototype.hasOwnProperty.call(item.handles,n)||requiredRoleComponents(definition,n).length>0'));
  assert.doesNotThrow(() => new vm.Script(source, { filename: "KEPLER-REACH_v0.6.198.js" }));
});
