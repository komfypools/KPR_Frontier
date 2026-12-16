"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));
const sourcePath = path.join(__dirname, "../v-0-6-XXX/KEPLER-REACH_v" + packageJson.version + ".js");
const source = fs.readFileSync(sourcePath, "utf8");
const helperStart = source.indexOf("function createSpatialInventoryReconciliationCounter()");
const helperEnd = source.indexOf("function inspectHavenSpatialScene", helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, "spatial inventory helpers must remain adjacent to the inspector");

class Matrix4 {
  constructor() {
    this.elements = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
  }
  multiplyMatrices(a, b) {
    this.elements[12] = a.elements[12] + b.elements[12];
    this.elements[13] = a.elements[13] + b.elements[13];
    this.elements[14] = a.elements[14] + b.elements[14];
    return this;
  }
}
class Vector3 {
  constructor(x=0,y=0,z=0) { this.x=x; this.y=y; this.z=z; }
  setFromMatrixPosition(matrix) {
    this.x=matrix.elements[12]; this.y=matrix.elements[13]; this.z=matrix.elements[14];
    return this;
  }
  toArray() { return [this.x,this.y,this.z]; }
}
class Box3 {
  constructor(min=new Vector3(),max=new Vector3()) { this.min=min; this.max=max; }
  copy(box) {
    this.min=new Vector3(box.min.x,box.min.y,box.min.z);
    this.max=new Vector3(box.max.x,box.max.y,box.max.z);
    return this;
  }
  applyMatrix4(matrix) {
    for (const axis of ["x","y","z"]) {
      const offset=matrix.elements[axis==="x"?12:axis==="y"?13:14];
      this.min[axis]+=offset; this.max[axis]+=offset;
    }
    return this;
  }
  isEmpty() { return this.min.x>this.max.x||this.min.y>this.max.y||this.min.z>this.max.z; }
}
const helpers = vm.runInNewContext(
  source.slice(helperStart, helperEnd) +
  "\n({createSpatialInventoryReconciliationCounter,createSpatialInventoryIdentityTracker,getSpatialInventoryInstanceBounds})",
  { THREE: { Matrix4, Vector3, Box3 } }
);

test("spatial inventory reconciliation accounts for all ordinary and instance outcomes", () => {
  const counter = helpers.createSpatialInventoryReconciliationCounter();
  for (const outcome of [
    "included","missingObject","nonObject3D","duplicateObjectReference",
    "duplicateInstancedInstance","invalidInstance","invalidBounds","inspectionError"
  ]) counter.record(outcome);
  assert.deepEqual(JSON.parse(JSON.stringify(counter.snapshot())), {
    candidates: 8, included: 1, missingObject: 1, nonObject3D: 1,
    duplicateObjectReference: 1, duplicateInstancedInstance: 1,
    invalidInstance: 1, invalidBounds: 1, inspectionError: 1,
    accountedRecords: 8, accountingComplete: true
  });
  assert.throws(() => counter.record("unclassified"), /Unknown spatial inventory outcome/);
});

test("520 physical instances sharing one InstancedMesh remain 520 unique inventory identities", () => {
  const tracker = helpers.createSpatialInventoryIdentityTracker();
  const parent = {};
  for (let id=0; id<520; id++) assert.equal(tracker.claimInstance(parent,id), true);
  for (let id=0; id<520; id++) assert.equal(tracker.claimInstance(parent,id), false);
  assert.equal(tracker.isInstancedParent(parent), true);
  assert.deepEqual(JSON.parse(JSON.stringify(tracker.snapshot())), { instancedMeshParents: 1 });
});

test("ordinary Object3D identity deduplication remains independent of instance identity", () => {
  const tracker = helpers.createSpatialInventoryIdentityTracker();
  const sharedParent = {}, ordinary = {};
  assert.equal(tracker.claimInstance(sharedParent,0), true);
  assert.equal(tracker.claimObject(sharedParent), true);
  assert.equal(tracker.claimObject(sharedParent), false);
  assert.equal(tracker.claimObject(ordinary), true);
  assert.equal(tracker.claimObject(ordinary), false);
});

test("instance bounds combine the parent world matrix with the per-instance matrix", () => {
  const geometry = { boundingBox: new Box3(new Vector3(-1,-1,-1),new Vector3(1,1,1)) };
  const parentMatrix = new Matrix4(); parentMatrix.elements[12]=10;
  const object = {
    isInstancedMesh: true, count: 2, geometry, matrixWorld: parentMatrix,
    getMatrixAt(id,out) { out.elements[12]=id===0?2:5; }
  };
  const result = helpers.getSpatialInventoryInstanceBounds(object,0);
  assert.deepEqual(result.worldPositionM,[12,0,0]);
  assert.deepEqual(result.box.min.toArray(),[11,-1,-1]);
  assert.deepEqual(result.box.max.toArray(),[13,1,1]);
  assert.equal(helpers.getSpatialInventoryInstanceBounds(object,2),null);
});

test("inspector expands instances and keeps collision coverage explicitly unproven", () => {
  assert.ok(source.includes('entity.representation==="instanced-mesh-instance"'));
  assert.ok(source.includes("entity.instanceId>=object.count"));
  assert.ok(source.includes("new THREE.Matrix4().multiplyMatrices(object.matrixWorld, instanceMatrix)"));
  assert.ok(source.includes("collisionRegistrationScope:isInstance?"));
  assert.ok(source.includes("instancedMeshInstancesIncluded"));
  assert.ok(source.includes("shared InstancedMesh registration does not establish per-instance collision coverage"));
  assert.ok(source.includes('for(const entity of activeEntities)add(entity,entity.object,"entity")'));
  assert.ok(source.includes('for(const object of solidColliders)add(null,object,"supplemental")'));
  assert.ok(source.includes('for(const object of walkableSurfaces)add(null,object,"supplemental")'));
  assert.ok(source.includes("entriesFromActiveEntityObjects:entityReconciliation.included"));
  assert.ok(source.includes("entriesFromSupplementalPhysicalObjects:supplementalReconciliation.included"));
  assert.ok(source.includes("totalInspectedEntries:entries.length"));
});
