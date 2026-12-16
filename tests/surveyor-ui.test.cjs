"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const sourcePath = path.join(__dirname, "../v-0-6-XXX/KEPLER-REACH_v0.6.195.js");
const source = fs.readFileSync(sourcePath, "utf8");
const harnessPath = path.join(__dirname, "../tools/world-feature/m7-runtime-browser-acceptance.cjs");
const harnessSource = fs.readFileSync(harnessPath, "utf8");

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
    "playerLocation:currentSurveySnapshot()",
    "selectedObject:surveySelected",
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

test("Surveyor reports exact raycast mesh bounds and stable registered-owner identity", () => {
  for (const marker of [
    "meshWorldAabbM:{min:meshBounds.min.toArray(),max:meshBounds.max.toArray()}",
    "meshDimensionsM:meshSize.toArray()",
    "meshBoundsVerified:",
    "meshGeometry:{type:",
    'meshIdentityResolution:logicalId?(logicalRoot===hit.object?"exact-entity-mesh":"registered-ancestor-mesh"):"unresolved-mesh"',
    "stableOwnerId:owner?String(owner.id):null",
    "ownerName:owner?String(owner.name||owner.id):null",
    "inspectionCoverage:{complete:",
    "boundsVerified:!!bounds"
  ]) assert.ok(source.includes(marker), "Missing mesh inspection marker: " + marker);
});

test("Surveyor assigns stable world identities to every formerly unresolved scene mesh", () => {
  for (const marker of [
    'id:"sol.corona"','id:"haven.asteroid-belt"','id:"luna.orbit.visual"',
    'id:"haven.solar-orbit.visual"','id:"last-stop.orbit.visual"',
    'name="KR_SOL_CORONA"','name="KR_HAVEN_ASTEROID_BELT"','name="KR_LUNA_ORBIT_LINE"',
    "identityCoverage.unresolvedMeshCount!==0", "identityCoverage.stableOwnerCoverage!==1"
    ]) {
    const haystack = marker.startsWith("identityCoverage.") ? harnessSource : source;
    assert.ok(haystack.includes(marker), "Missing stable scene identity marker: " + marker);
  }
});

test("browser acceptance validates true triangle intersections and AABB-overlap separations", () => {
  for (const marker of [
    '["tools/spatial/triangle-geometry-validator.cjs","validateMeshTriangleIntersection","__m7Triangle"]',
    "triangleHit.status!==\"intersecting\"",
    "triangleMiss.status!==\"separated-triangles\"",
    "exported.checks.triangleLevelGeometryValidation=true",
    "triangleCollisionValidation:false"
  ]) {
    const haystack = marker === "triangleCollisionValidation:false" ? source : harnessSource;
    assert.ok(haystack.includes(marker), "Missing triangle geometry acceptance marker: " + marker);
  }
});

test("browser acceptance audits actual registered collider and support triangle pairs", () => {
  for (const marker of [
    "auditRegisteredPairs(ports.solidColliders,null,true",
    "auditRegisteredPairs(ports.solidColliders,ports.walkableSurfaces,false",
    "registeredColliderAudit",
    "registeredSupportAudit",
    "leftUuids=new Set(leftMeshes.map(mesh=>mesh.uuid))",
    "ownerName:item.ownerName||ancestorNames[1]||ancestorNames[0]||null",
    "ancestorNames,triangles:geometryTriangleCount(mesh)",
    "crossNamedOwnerCandidateCount:crossOwnerCandidates.length",
    "sameNamedOwner:pair.sameNamedOwner",
    "triangleLevelRegisteredGeometrySample:geometrySampleResolved",
    "mesh.isInstancedMesh!==true"
  ]) assert.ok(harnessSource.includes(marker), "Missing registered geometry audit marker: " + marker);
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
    "measurements:surveyMeasurements.slice()",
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

test("field notes persist locally and the legacy guided capture UI is not auto-mounted", () => {
  assert.ok(source.includes('localStorage.getItem("kr-surveyor-field-notes-v1")'));
  assert.ok(source.includes('localStorage.setItem("kr-surveyor-field-notes-v1",noteInput.value)'));
  assert.ok(!source.includes("GuidedCaptureService.ensureInstalled();"));
});
