"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const packageJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf8"));
const runtimeVersion = process.env.KEPLER_RELEASE_UNDER_TEST || packageJson.version;
const sourcePath = path.resolve(__dirname, "../v-0-6-XXX/KEPLER-REACH_v" + runtimeVersion + ".js");
const source = fs.readFileSync(sourcePath, "utf8");

test("current release exposes the existing One World registry as the identity authority", () => {
  assert.match(source, /register:\s*registerWorldEntity/);
  assert.match(source, /get:\s*getWorldEntity/);
  assert.match(source, /remove:\s*removeWorldEntity/);
  assert.match(source, /setTransform:\s*setWorldEntityTransform/);
  assert.match(source, /const id = String\(profile\.id \|\| object\.name \|\| object\.uuid \|\| ""\)/);
  assert.match(source, /already owned by a different object/);
});
test("current release preserves explicit logical parentage and separately tracks render parentage", () => {
  assert.ok(source.includes("e.parentId = profile.parentId !== undefined ? profile.parentId : (e.parentId || null);"));
  assert.ok(source.includes("if(profile.parentId!==undefined){e.logicalParentId=profile.parentId;e.logicalParentExplicit=true;}"));
  assert.ok(source.includes("const parent=o.parent && worldObjectIds.get(o.parent); e.renderParentId=parent||null; if(e.logicalParentExplicit)e.parentId=e.logicalParentId; else if(parent)e.parentId=parent;"));
  assert.ok(source.includes("logicalParentId:e.logicalParentExplicit?e.logicalParentId:null,renderParentId:e.renderParentId||null"));
  assert.ok(source.includes("e.metadata = { ...(e.metadata || {}), ...profile.metadata }"));
});
test("current release exposes canonical geographic axes and coordinate model", () => {
  assert.match(source, /\+Y north pole/);
  assert.match(source, /\+X at 0° latitude\/0° longitude/);
  assert.match(source, /increasing east longitude toward \+Z/);
  assert.match(source, /const HavenCoordinateModel = \(\(\) =>/);
  assert.match(source, /longitudeDegrees: Math\.abs\(Math\.abs\(y \/ r\) - 1\) < 1e-12 \? 0 : wrapLongitude/);
});
test("current terrain API accepts Luna aliases but internal terrain body ID remains moon", () => {
  assert.match(source, /if \(id === "moon" \|\| id === "luna"\) return \{id:"moon"/);
  assert.match(source, /geography: \{/);
  assert.match(source, /model: HavenCoordinateModel/);
});
test("terrain sampling uses the declared east-positive body-local tangent frame", () => {
  assert.ok(source.includes("function bodyLocalTangentFrame(direction)"));
  assert.ok(source.includes("radial.clone().cross(new THREE.Vector3(0, 1, 0))"));
  assert.ok(source.includes("const north = east.clone().cross(radial).normalize()"));
  assert.ok(source.includes("tangentFrame(direction) {"));
  const radial = [1,0,0];
  const up = [0,1,0];
  const cross = (a,b) => [
    a[1]*b[2]-a[2]*b[1],
    a[2]*b[0]-a[0]*b[2],
    a[0]*b[1]-a[1]*b[0]
  ];
  const east = cross(radial, up);
  const north = cross(east, radial);
  assert.deepEqual(east, [0,0,1], "prime-meridian East must point toward +Z");
  assert.deepEqual(north, [0,1,0], "prime-meridian North must point toward +Y");
  assert.deepEqual(cross(east, north), [-1,0,0], "the local frame retains the body's coordinate handedness");
});
test("current generic transform setter explicitly excludes instanced entities", () => {
  assert.match(source, /e\.instanceId!==null/);
  assert.match(source, /function setWorldEntityTransform\(id,patch=\{\}\)/);
});

test("browser identity adapter delegates durable reservations to the authoritative One World registry", () => {
  assert.ok(source.includes("function createBrowserWorldFeatureIdentityAdapter(options = {})"));
  assert.ok(source.includes("window.crypto.subtle.digest(\"SHA-256\""));
  assert.ok(source.includes("storage.setItem(storageKey, JSON.stringify({ schema, records }))"));
  assert.ok(source.includes("registerWorldEntity(input.object"));
  assert.ok(source.includes("getWorldEntity(reservation.id)"));
  assert.ok(source.includes("identity: Object.freeze({ create: createBrowserWorldFeatureIdentityAdapter })"));
});

test("current release exposes durable browser survey origins and integrated local-ENU identity registration", () => {
  assert.ok(source.includes("function createBrowserSurveyOriginStore(options = {})"));
  assert.ok(source.includes("kepler-survey-origin-store/1"));
  assert.ok(source.includes("Survey origins are immutable; append a new version."));
  assert.ok(source.includes("toBodyLocal,toEnu"));
  assert.ok(source.includes("createIdentityAdapter(options = {})"));
  assert.ok(source.includes("surveyOriginStore: originStore"));
  assert.ok(source.includes("const d=input.definition,definition=d"));
  assert.ok(source.includes('if(d.coordinateFrame==="local-enu")'));
  assert.ok(source.includes("Survey origin and feature must belong to the same canonical body."));
  assert.ok(source.includes("Referenced survey origin does not exist:"));
  assert.ok(source.includes("coordinates: Object.freeze({"));
});

test("current release exposes the integrated browser body-frame and affine transform adapter", () => {
  assert.ok(source.includes("function createBrowserWorldCoordinateAdapter(options = {})"));
  assert.ok(source.includes("createAdapter: createBrowserWorldCoordinateAdapter"));
  assert.ok(source.includes("composeFeatureTransformChain"));
  assert.ok(source.includes("geographicToBodyLocal"));
  assert.ok(source.includes("bodyLocalToGeographic"));
  assert.ok(source.includes("bodyLocalToWorld"));
  assert.ok(source.includes("worldToBodyLocal"));
});


test("Current development candidate filename, header and runtime metadata agree on v0.6.198", () => {
  const candidatePath = path.resolve(__dirname, "../v-0-6-XXX/KEPLER-REACH_v0.6.198.js");
  const candidateSource = fs.readFileSync(candidatePath, "utf8");
  assert.match(candidateSource, /KEPLER REACH 0\.6\.198/);
  assert.ok(candidateSource.includes('version: "0.6.198"'));
});

test("radial planetary gravity remains active below the reference sphere", () => {
  const candidatePath = path.resolve(__dirname, "../v-0-6-XXX/KEPLER-REACH_v0.6.198.js");
  const candidateSource = fs.readFileSync(candidatePath, "utf8");
  assert.ok(candidateSource.includes("const distance=Math.max(.001,local.length()),altitude=distance-field.radius;"));
  assert.ok(candidateSource.includes("if(altitude > field.influenceRadius)continue;"));
  assert.ok(!candidateSource.includes("if(altitude < -2 || altitude > field.influenceRadius)continue;"));
});

test("actor body context is explicit across gravity and support queries", () => {
  const candidatePath = path.resolve(__dirname, "../v-0-6-XXX/KEPLER-REACH_v0.6.198.js");
  const candidateSource = fs.readFileSync(candidatePath, "utf8");
  assert.ok(candidateSource.includes("function resolveActorBodyContext(options={})"));
  assert.ok(candidateSource.includes("queryGravityField(pos,bodyId)"));
  assert.ok(candidateSource.includes("sampleFootSupport(pos,gravityUp,{bodyId,"));
  assert.ok(candidateSource.includes("function sampleSurface(worldPosition,bodyContext)"));
  assert.ok(candidateSource.includes("const terrain = sampleSurface(worldPosition,bodyContext||activeSurfaceBody);"));
  assert.ok(candidateSource.includes("function registerWalkableSurface(mesh, id, bodyContext)"));
  assert.ok(candidateSource.includes("actor.userData.krBodyId=bodyId"));
  assert.ok(candidateSource.includes('bodyId:"luna"'));
  assert.ok(candidateSource.includes("const eligibleSupports=walkableSurfaces.filter"));
  assert.ok(candidateSource.includes("intersectObjects(eligibleSupports, false)"));
  assert.ok(candidateSource.includes("stepArcM=Math.min(5,radius*THREE.MathUtils.degToRad(4));"));
  assert.ok(candidateSource.includes("[mxz-qz,0,0,1],[qz-mnz,0,0,-1]"));
  assert.ok(!candidateSource.includes("[mxz-qz,0,0,1],[qz-mxz,0,0,-1]"));
});
