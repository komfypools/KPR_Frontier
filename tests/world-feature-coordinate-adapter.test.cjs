"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeBodyId, wrapLongitude, directionFromLatLon, latLonFromDirection,
  geographicToBodyLocal, bodyLocalToGeographic, createEnuOrigin,
  enuToBodyLocal, bodyLocalToEnu, createSurveyOriginStore, resolveFeatureSurveyOrigin, matrix4, composeMatrix4, transformPoint,
  invertMatrix4, bodyLocalToWorld, worldToBodyLocal, enuRotationToBodyLocalQuaternion,
  bodyLocalRotationToEnuQuaternion, composeFeatureTransformChain
} = require("../tools/world-feature/coordinate-adapter.cjs");

function close(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) <= tolerance, actual + " differs from " + expected);
}
function identityTransform(positionM=[0,0,0]) {
  return { positionM, rotationQuaternion: [0,0,0,1], scale: [1,1,1] };
}

test("body aliases and longitude normalization are canonical and deterministic", () => {
  assert.equal(normalizeBodyId("moon"), "luna");
  assert.equal(normalizeBodyId("planet"), "haven");
  assert.equal(wrapLongitude(180), -180);
  assert.equal(wrapLongitude(540), -180);
  assert.equal(wrapLongitude(-181), 179);
  assert.equal(wrapLongitude(-0), 0);
});
test("body axes preserve +Y north, +X prime meridian and +Z east", () => {
  assert.deepEqual(directionFromLatLon(0,0).map(n=>Math.round(n)), [1,0,0]);
  assert.deepEqual(directionFromLatLon(90,45).map(n=>Math.round(n)), [0,1,0]);
  const east = directionFromLatLon(0,90);
  close(east[0],0); close(east[1],0); close(east[2],1);
  const north = directionFromLatLon(90,0);
  close(north[1],1);
});
test("latitude validation and zero-direction inverse validation reject invalid inputs", () => {
  assert.throws(() => directionFromLatLon(91,0), /latitudeDegrees/);
  assert.throws(() => latLonFromDirection([0,0,0]), /non-zero/);
});
test("geographic body-local placement includes terrain-relative altitude", () => {
  const result = geographicToBodyLocal({ bodyId: "planet", latitudeDegrees: 0, longitudeDegrees: 90, altitudeM: 12, bodyRadiusM: 1000, terrainElevationM: 30 });
  assert.equal(result.bodyId, "haven");
  assert.equal(result.frame, "body-local");
  close(result.positionM[0],0);
  close(result.positionM[1],0);
  close(result.positionM[2],1042);
});
test("body-local to geographic conversion round-trips through authoritative terrain sample", () => {
  const position = geographicToBodyLocal({ bodyId: "luna", latitudeDegrees: 32, longitudeDegrees: -125, altitudeM: 8, bodyRadiusM: 500, terrainElevationM: 17 });
  const result = bodyLocalToGeographic({
    bodyId: "moon", positionM: position.positionM, bodyRadiusM: 500,
    sampleTerrain({ direction }) { return { elevationM: 17 + direction[0] * 0.000001 }; }
  });
  assert.equal(result.bodyId, "luna");
  close(result.latitudeDegrees,32);
  close(result.longitudeDegrees,-125);
  close(result.altitudeM,8,1e-5);
});
test("ENU origin is immutable, versioned and uses deterministic pole meridian", () => {
  const origin = createEnuOrigin({
    originId: "haven-survey-origin-001", bodyId: "planet", version: 1,
    latitudeDegrees: 90, longitudeDegrees: 180, altitudeM: 0,
    bodyLocalOriginM: [0, 1000, 0]
  });
  assert.equal(origin.bodyId, "haven");
  assert.equal(origin.version, 1);
  assert.equal(origin.longitudeDegrees, -180);
  assert.equal(Object.isFrozen(origin), true);
  assert.equal(Object.isFrozen(origin.basisBodyLocal.east), true);
  assert.equal(origin.basisHandedness, "left-handed-relative-to-current-body-local-axes");
  assert.throws(() => createEnuOrigin({ bodyId:"haven", originId:"", version:1, latitudeDegrees:0, longitudeDegrees:0, altitudeM:0, bodyLocalOriginM:[1,0,0] }), /originId/);
});
test("ENU basis is orthonormal and explicitly records its handedness", () => {
  const origin = createEnuOrigin({
    originId:"haven-enu-02", bodyId:"haven", version:1,
    latitudeDegrees:0, longitudeDegrees:0, altitudeM:0, bodyLocalOriginM:[1000,0,0]
  });
  const { east, north, up } = origin.basisBodyLocal;
  close(Math.hypot(...east),1); close(Math.hypot(...north),1); close(Math.hypot(...up),1);
  close(east.reduce((s,v,i)=>s*v*north[i],0),0);
  close(north.reduce((s,v,i)=>s*v*up[i],0),0);
  close(east.reduce((s,v,i)=>s*v*up[i],0),0);
  const determinant = east[0]*(north[1]*up[2]-north[2]*up[1])-east[1]*(north[0]*up[2]-north[2]*up[0])+east[2]*(north[0]*up[1]-north[1]*up[0]);
  close(determinant,-1);
});
test("ENU and body-local positions round-trip at equatorial and polar origins", () => {
  for (const origin of [
    createEnuOrigin({ originId:"eq", bodyId:"haven", version:1, latitudeDegrees:0, longitudeDegrees:0, altitudeM:0, bodyLocalOriginM:[1000,0,0] }),
    createEnuOrigin({ originId:"pole", bodyId:"luna", version:2, latitudeDegrees:90, longitudeDegrees:0, altitudeM:0, bodyLocalOriginM:[0,1000,0] })
  ]) {
    const enu = [12.5,-3.25,7];
    const bodyLocal = enuToBodyLocal(origin,enu);
    const recovered = bodyLocalToEnu(origin,bodyLocal);
    recovered.forEach((v,i)=>close(v,enu[i]));
  }
});
test("terrain normal is used as ENU up and east is re-orthogonalized", () => {
  const origin = createEnuOrigin({
    originId:"slope", bodyId:"haven", version:3,
    latitudeDegrees:15, longitudeDegrees:25, altitudeM:0,
    bodyLocalOriginM:directionFromLatLon(15,25).map(value=>value*1000), terrainNormalM:[0.8,0.3,0.5]
  });
  const { east, north, up } = origin.basisBodyLocal;
  close(east.reduce((s,v,i)=>s*v*up[i],0),0);
  close(north.reduce((s,v,i)=>s*v*up[i],0),0);
});
test("TRS matrix transforms points and inverse recovers the original", () => {
  const transform = { positionM:[10,-4,2], rotationQuaternion:[0,0,Math.SQRT1_2,Math.SQRT1_2], scale:[2,2,2] };
  const matrix = matrix4(transform);
  const point = [1,2,3];
  const world = transformPoint(matrix,point);
  const local = transformPoint(invertMatrix4(matrix),world);
  local.forEach((v,i)=>close(v,point[i]));
});
test("nested parent transforms compose with rotation and translation", () => {
  const parent = matrix4({ positionM:[10,0,0], rotationQuaternion:[0,0,Math.SQRT1_2,Math.SQRT1_2], scale:[1,1,1] });
  const child = matrix4(identityTransform([2,0,0]));
  const composed = composeMatrix4(parent,child);
  const result = transformPoint(composed,[0,0,0]);
  close(result[0],10); close(result[1],2); close(result[2],0);
});
test("feature transform chain resolves logical parents independent of insertion order", () => {
  const root = { id:"haven.body", parentId:null, transform:identityTransform([10,0,0]) };
  const district = { id:"haven.district", parentId:"haven.body", transform:{ positionM:[0,5,0], rotationQuaternion:[0,0,Math.SQRT1_2,Math.SQRT1_2], scale:[1,1,1] } };
  const building = { id:"haven.building", parentId:"haven.district", transform:identityTransform([2,0,0]) };
  const a = new Map([[root.id,root],[district.id,district],[building.id,building]]);
  const b = new Map([[building.id,building],[district.id,district],[root.id,root]]);
  const pa = transformPoint(composeFeatureTransformChain("haven.building",a),[0,0,0]);
  const pb = transformPoint(composeFeatureTransformChain("haven.building",b),[0,0,0]);
  pa.forEach((v,i)=>close(v,pb[i]));
  close(pa[0],10); close(pa[1],7);
});
test("transform chain rejects missing parents and cycles", () => {
  const missing = new Map([["a",{ id:"a", parentId:"missing", transform:identityTransform() }]]);
  assert.throws(() => composeFeatureTransformChain("a",missing), /Missing logical feature/);
  const cycle = new Map([
    ["a",{ id:"a", parentId:"b", transform:identityTransform() }],
    ["b",{ id:"b", parentId:"a", transform:identityTransform() }]
  ]);
  assert.throws(() => composeFeatureTransformChain("a",cycle), /cycle/);
});
test("singular transform matrices are rejected", () => {
  const singular = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1];
  assert.throws(() => invertMatrix4(singular), /singular/);
});

test("survey-origin store persists immutable sequential versions", () => {
  const values = new Map();
  const storage = { persistent:true, getItem(key) { return values.get(key) || null; }, setItem(key,value) { values.set(key,value); } };
  const firstStore = createSurveyOriginStore({ storage });
  const first = firstStore.create({
    originId:"haven-core-survey", bodyId:"haven", version:1,
    latitudeDegrees:0, longitudeDegrees:0, altitudeM:0, bodyLocalOriginM:[1000,0,0]
  });
  assert.equal(firstStore.get("haven-core-survey").version,1);
  assert.throws(() => firstStore.create({
    originId:"haven-core-survey", bodyId:"haven", version:3,
    latitudeDegrees:0, longitudeDegrees:0, altitudeM:0, bodyLocalOriginM:[1000,0,0]
  }), /expected version 2/);
  const second = firstStore.create({
    originId:"haven-core-survey", bodyId:"haven", version:2,
    latitudeDegrees:0, longitudeDegrees:0, altitudeM:2, bodyLocalOriginM:[1002,0,0]
  });
  assert.equal(second.version,2);
  assert.equal(firstStore.get("haven-core-survey",1).version,1);
  const reloaded = createSurveyOriginStore({ storage });
  assert.equal(reloaded.list().length,2);
  assert.equal(reloaded.get("haven-core-survey").version,2);
  assert.throws(() => reloaded.create({
    originId:"haven-core-survey", bodyId:"haven", version:2,
    latitudeDegrees:0, longitudeDegrees:0, altitudeM:9, bodyLocalOriginM:[1009,0,0]
  }), /immutable/);
});
test("survey-origin store fails closed on corrupt persisted content", () => {
  const storage = { persistent:true, getItem() { return "{bad"; }, setItem() {} };
  assert.throws(() => createSurveyOriginStore({ storage }), /malformed JSON/);
});
test("survey origins reject inconsistent coordinates and inward terrain normals", () => {
  assert.throws(() => createEnuOrigin({
    originId:"bad-direction", bodyId:"haven", version:1,
    latitudeDegrees:0, longitudeDegrees:0, altitudeM:0, bodyLocalOriginM:[0,1000,0]
  }), /agree with/);
  assert.throws(() => createEnuOrigin({
    originId:"bad-normal", bodyId:"haven", version:1,
    latitudeDegrees:0, longitudeDegrees:0, altitudeM:0, bodyLocalOriginM:[1000,0,0], terrainNormalM:[-1,0,0]
  }), /point outward/);
});

function rotationMatrix(quaternion) {
  const m = matrix4({ positionM:[0,0,0], rotationQuaternion:quaternion, scale:[1,1,1] });
  return [[m[0],m[4],m[8]],[m[1],m[5],m[9]],[m[2],m[6],m[10]]];
}
function matrixClose(a,b,tolerance=1e-8) {
  for(let row=0;row<3;row++)for(let col=0;col<3;col++)close(a[row][col],b[row][col],tolerance);
}
test("ENU/body-local quaternion conversion round-trips through the left-handed basis", () => {
  const origins = [
    createEnuOrigin({ originId:"orientation-eq", bodyId:"haven", version:1, latitudeDegrees:0, longitudeDegrees:0, altitudeM:0, bodyLocalOriginM:[1000,0,0] }),
    createEnuOrigin({ originId:"orientation-pole", bodyId:"luna", version:1, latitudeDegrees:90, longitudeDegrees:0, altitudeM:0, bodyLocalOriginM:[0,1000,0] })
  ];
  const q = [0.1825741858,0.3651483717,0.5477225575,0.7302967433];
  const expected = rotationMatrix(q);
  for(const origin of origins) {
    const bodyQ = enuRotationToBodyLocalQuaternion(origin,q);
    const recovered = bodyLocalRotationToEnuQuaternion(origin,bodyQ);
    matrixClose(rotationMatrix(recovered),expected);
    const bodyRotation = rotationMatrix(bodyQ);
    const determinant = bodyRotation[0][0]*(bodyRotation[1][1]*bodyRotation[2][2]-bodyRotation[1][2]*bodyRotation[2][1])
      -bodyRotation[0][1]*(bodyRotation[1][0]*bodyRotation[2][2]-bodyRotation[1][2]*bodyRotation[2][0])
      +bodyRotation[0][2]*(bodyRotation[1][0]*bodyRotation[2][1]-bodyRotation[1][1]*bodyRotation[2][0]);
    close(determinant,1);
  }
});
test("body-local and world position adapters round-trip through body-root transforms", () => {
  const root = { positionM:[120,-50,8], rotationQuaternion:[0,0,Math.SQRT1_2,Math.SQRT1_2], scale:[2,2,2] };
  const local = [3,-4,5];
  const world = bodyLocalToWorld(root,local);
  const recovered = worldToBodyLocal(root,world);
  recovered.forEach((value,index)=>close(value,local[index]));
});
test("affine composition preserves non-uniform parent scale with rotated child", () => {
  const parent = matrix4({ positionM:[0,0,0], rotationQuaternion:[0,0,0,1], scale:[2,3,4] });
  const child = matrix4({ positionM:[0,0,0], rotationQuaternion:[0,0,Math.SQRT1_2,Math.SQRT1_2], scale:[1,1,1] });
  const combined = composeMatrix4(parent,child);
  const result = transformPoint(combined,[1,0,0]);
  close(result[0],0); close(result[1],3); close(result[2],0);
});

test("transform composition requires explicit resolution for local-ENU and absolute frames", () => {
  const root = { id:"haven.body", bodyId:"haven", parentId:null, transform:{ frame:"body-local", positionM:[0,0,0], rotationQuaternion:[0,0,0,1], scale:[1,1,1] } };
  const child = { id:"haven.building", bodyId:"haven", parentId:"haven.body", surveyOrigin:{originId:"haven-origin-01",version:1}, transform:{ frame:"local-enu", positionM:[1,2,3], rotationQuaternion:[0,0,0,1], scale:[1,1,1] } };
  const features = new Map([[root.id,root],[child.id,child]]);
  assert.throws(() => composeFeatureTransformChain(child.id,features), /requires an explicit frame resolver/);
  let resolved = false;
  const matrix = composeFeatureTransformChain(child.id,features,{ resolveTransform(feature,parent) {
    resolved = feature.id===child.id && parent.id===root.id && feature.surveyOrigin.originId==="haven-origin-01" && feature.surveyOrigin.version===1;
    return { positionM:[4,5,6], rotationQuaternion:[0,0,0,1], scale:[1,1,1] };
  }});
  assert.equal(resolved,true);
  const point = transformPoint(matrix,[0,0,0]);
  point.forEach((value,index)=>close(value,[4,5,6][index]));
});
test("transform composition rejects cross-body logical chains", () => {
  const root = { id:"haven.body", bodyId:"haven", parentId:null, transform:identityTransform() };
  const child = { id:"luna.child", bodyId:"luna", parentId:"haven.body", transform:identityTransform() };
  assert.throws(() => composeFeatureTransformChain(child.id,new Map([[root.id,root],[child.id,child]])), /crosses body IDs/);
});
test("survey-origin store rejects non-sequential persisted history and body changes", () => {
  const storage = { persistent:true, value:null, getItem() { return this.value; }, setItem(key,value) { this.value=value; } };
  const store = createSurveyOriginStore({ storage });
  store.create({ originId:"origin-a", bodyId:"haven", version:1, latitudeDegrees:0, longitudeDegrees:0, altitudeM:0, bodyLocalOriginM:[1000,0,0] });
  const payload = JSON.parse(storage.value);
  payload.records.push({ ...payload.records[0], version:3 });
  storage.value = JSON.stringify(payload);
  assert.throws(() => createSurveyOriginStore({ storage }), /must be sequential/);
});

test("local-ENU feature origin references resolve by immutable ID/version and body", () => {
  const values = new Map();
  const storage = { persistent:true, getItem(key){return values.get(key)||null;}, setItem(key,value){values.set(key,value);} };
  const store = createSurveyOriginStore({ storage });
  store.create({ originId:"haven-origin-ref", bodyId:"haven", version:1, latitudeDegrees:0, longitudeDegrees:0, altitudeM:0, bodyLocalOriginM:[1000,0,0] });
  const feature = { bodyId:"haven", coordinateFrame:"local-enu", surveyOrigin:{originId:"haven-origin-ref",version:1} };
  assert.equal(resolveFeatureSurveyOrigin(feature,store).originId,"haven-origin-ref");
  assert.throws(() => resolveFeatureSurveyOrigin({ ...feature, bodyId:"luna" },store), /same canonical body/);
  assert.throws(() => resolveFeatureSurveyOrigin({ ...feature, surveyOrigin:{originId:"missing",version:1} },store), /does not exist/);
});

test("survey-origin store rejects volatile storage", () => {
  const volatile = { getItem(){return null;}, setItem(){} };
  assert.throws(() => createSurveyOriginStore({ storage:volatile }), /persistent=true/);
});
