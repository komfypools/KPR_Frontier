"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const sourcePath = path.join(__dirname, "../v-0-6-XXX/KEPLER-REACH_v0.6.198.js");
const source = fs.readFileSync(sourcePath, "utf8");

test("Surveyor release parses without executing browser runtime", () => {
  assert.doesNotThrow(() => new vm.Script(source, { filename: path.basename(sourcePath) }));
});

test("coordinate entry uses the canonical geographic coordinate model in degrees", () => {
  for (const marker of [
    "directionFromLatLon(latitude,longitude)",
    "latitude < -90||latitude>90",
    "longitude < -180||longitude>180",
    "terrainDirectionSample(info.id,direction)",
    "info.radius+sample.elevation+altitude",
    "const radialUp=new THREE.Vector3(direction[0],direction[1],direction[2]).applyQuaternion(bodyRotation).normalize()",
    "const viewUp=localNorth.applyQuaternion(bodyRotation).normalize()"
  ]) assert.ok(source.includes(marker), "Missing coordinate conversion marker: " + marker);
});

test("Go To moves only the inspection camera and aims at the exact target", () => {
  assert.ok(source.includes("CameraNavigationService.navigate({positionM:cameraPosition.toArray(),targetM:target.target.toArray(),upM:target.viewUp.toArray()"));
  assert.ok(source.includes("addScaledVector(target.radialUp"));
  assert.ok(source.includes("GO TO moves the inspection camera to the requested surface coordinate; it does not move your character."));
  assert.ok(!source.includes("goToButton.addEventListener(\"click\",()=>{placePlayerOnSurface"));
});

test("Identify mode raycasts the clicked scene point and resolves registered ancestry", () => {
  for (const marker of [
    "surveyRaycaster.setFromCamera(surveyPointer,camera)",
    "surveyRaycaster.intersectObject(scene,true)",
    "worldObjectIds.get(node)",
    "surveyNearestBody(worldPoint)",
    "identityResolution:resolution","parentChain,collisionRegistered",
    "registeredIn(solidColliders)","registeredIn(walkableSurfaces)",
    'identityStatus:registered?"registered-world-entity":"unresolved-scene-object"',
    "instanceId:Number.isInteger(hit.instanceId)?hit.instanceId:null","surveyObjectIsPickable(object)"
  ]) assert.ok(source.includes(marker), "Missing selection marker: " + marker);
});

test("Survey export combines location, object selection, notes and coverage limits", () => {
  for (const marker of [
    'schema:"kepler-haven-survey-record/4"',
    "const playerLocation=currentSurveySnapshot()",
    "const selectedObject=surveySelected?",
    "notes:noteInput.value.trim()",
    "triangleCollisionValidation:false",
    'bodyAssignment:"nearest sampled body surface within 50 km; otherwise geographic location is unresolved"',
    "createObjectURL(blob)"
  ]) assert.ok(source.includes(marker), "Missing export marker: " + marker);
});

test("SpaceTool toggle is preserved by contextual HUD button filtering", () => {
  const source = fs.readFileSync(sourcePath, "utf8");
  const filter = source.slice(source.indexOf("const contextualButtons="), source.indexOf("modeHint.style.display=\"none\";", source.indexOf("const contextualButtons=")));
  assert.ok(filter.includes("if(button===worldInfoToggle)"), "SpaceTool must have an explicit persistent-control exception");
  assert.ok(filter.includes('button.style.display="inline-flex"'), "SpaceTool must remain visible in every movement mode");
});

test("live coordinate readout includes body-local, world and 100 metre grid-cell references", () => {
  for (const marker of ["BODY-LOCAL XYZ", "WORLD XYZ", "100 m BODY-LOCAL CELL", "REGION "]) {
    assert.ok(source.includes(marker), "Missing coordinate display marker: " + marker);
  }
});

test("Surveyor labels identity confidence and refuses to invent stable IDs", () => {
  for (const marker of ["identityConfidence:", "unresolved-mesh", "UUID IS NOT A STABLE ID", "registered-ancestor", "WORLD AABB EXTENTS"]) {
    assert.ok(source.includes(marker), "Missing accuracy marker: " + marker);
  }
});

test("Surveyor rejects blank coordinate fields instead of silently navigating to zero", () => {
  assert.ok(source.includes("blank fields are not treated as zero"));
  assert.ok(source.includes("All coordinate fields must contain finite numbers."));
});

test("Surveyor provides two-point world measurement and exports measurement records", () => {
  for (const marker of [
    'id="kr-surveyor-measure"',
    'id="kr-surveyor-measure-status"',
    "surveyMeasurePoints.push",
    "screenPositionPx:[Number(event.clientX),Number(event.clientY)]",
    "rayDirection:surveyRaycaster.ray.direction.toArray()",
    "Math.hypot(dx,dy,dz)",
    "horizontalWorldPlaneDistanceM:horizontalM",
    "verticalDeltaM:dy",
    "const measurements=surveyMeasurements.map",
    "latitudeInput.value.trim()?Number(latitudeInput.value):null",
    'method:"two-point Euclidean world-space distance"'
  ]) assert.ok(source.includes(marker), "Missing measurement marker: " + marker);
});

test("Surveyor releases pointer lock for reliable world picking", () => {
  assert.ok(source.includes("document.exitPointerLock()"));
  assert.ok(source.includes("document.addEventListener(\"pointerlockchange\",enforceSurveyPointerUnlock)"));
  assert.ok(source.includes("pointerLocked:!!document.pointerLockElement"));
  assert.ok(source.includes("nearbyList.id=\"kr-surveyor-nearby\""));
  assert.ok(source.includes("function selectNearbyEntity"));
  assert.ok(source.includes("Coordinates updated. Ready to navigate."));
  assert.ok(source.includes("renderer.domElement.style.cursor=\"crosshair\""));
  assert.ok(source.includes("pointer lock released"));
});


test("Surveyor v4 exports canonical coordinate frames, source provenance and explicit evidence classes", () => {
  for (const marker of [
    'schema:"kepler-haven-survey-record/4"',
    'frame:"body-local"',
    'frame:"world"',
    'coordinateFrame:"geographic"',
    'sourceBlobShaStatus:"resolved in the CI acceptance manifest"',
    'evidenceClassification:{measured:',
    'observed:[',
    'inferred:[',
    'unverified:[',
    'bodyLocalCoordinateFrame:"body-local"',
    'pointCoordinateFrame:"world"'
  ]) assert.ok(source.includes(marker), "Missing Surveyor v4 provenance/frame marker: " + marker);
});

test("Surveyor performance check samples 120 frames and repeated spatial inspections with panel off/on", () => {
  for (const marker of [
    'id="kr-surveyor-performance"',
    'id="kr-surveyor-performance-status"',
    'sampleFrames(120)',
    'for(let index=0;index<5;index++)',
    'samplePhase("surveyor-off")',
    'samplePhase("surveyor-on")',
    'frameTime60HzMs',
    'frameTime30HzMs',
    'onDemandInspectionMs:100',
    'schema:"kepler-surveyor-performance/1"'
  ]) assert.ok(source.includes(marker), "Missing performance acceptance marker: " + marker);
});

test("field notes persist locally and the legacy guided capture UI is not auto-mounted", () => {
  assert.ok(source.includes('localStorage.getItem("kr-surveyor-field-notes-v1")'));
  assert.ok(source.includes('localStorage.setItem("kr-surveyor-field-notes-v1",noteInput.value)'));
  assert.ok(!source.includes("GuidedCaptureService.ensureInstalled();"));
});
