"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {validateMeshTriangleIntersection,trianglesIntersect3D}=require("../tools/spatial/triangle-geometry-validator.cjs");

class Vector3{
  constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}
  fromBufferAttribute(attribute,index){const p=attribute.points[index];this.x=p[0];this.y=p[1];this.z=p[2];return this;}
  applyMatrix4(){return this;}
  clone(){return new Vector3(this.x,this.y,this.z);}
  toArray(){return [this.x,this.y,this.z];}
}
class Matrix4{
  clone(){return new Matrix4();}
  multiply(){return this;}
}
class Box3{
  constructor(min,max){this.min=min;this.max=max;}
  clone(){return new Box3(this.min,this.max);}
  applyMatrix4(){return this;}
  intersectsBox(other){return this.min[0]<=other.max[0]&&this.max[0]>=other.min[0]&&this.min[1]<=other.max[1]&&this.max[1]>=other.min[1]&&this.min[2]<=other.max[2]&&this.max[2]>=other.min[2];}
}
const THREE={Vector3,Box3,Matrix4};
function mesh(points,bounds){
  return {geometry:{attributes:{position:{count:points.length,points}},index:null,drawRange:{start:0,count:Infinity},boundingBox:new Box3(bounds.min,bounds.max)},matrixWorld:new Matrix4(),updateWorldMatrix(){}};
}

test("triangle validator rejects missing Three.js and malformed mesh inputs",()=>{
  assert.throws(()=>validateMeshTriangleIntersection(null,{},{}),/Three.js namespace/);
  assert.throws(()=>validateMeshTriangleIntersection(THREE,{},{}),/position attributes/);
});

test("triangle validator explicitly rejects unsupported instance, skinning, and active morph transforms",()=>{
  const base=mesh([[0,0,0],[1,0,0],[0,1,0]],{min:[0,0,0],max:[1,1,0]});
  const other=mesh([[0,0,1],[1,0,1],[0,1,1]],{min:[0,0,1],max:[1,1,1]});
  assert.throws(()=>validateMeshTriangleIntersection(THREE,{...base,isSkinnedMesh:true},other),/SkinnedMesh/);
  assert.throws(()=>validateMeshTriangleIntersection(THREE,{...base,morphTargetInfluences:[0,1]},other),/active morph targets/);
});

test("triangle validator expands InstancedMesh using per-instance world transforms",()=>{
  const base=mesh([[0,0,0],[2,0,0],[0,2,0]],{min:[0,0,0],max:[2,2,0]});
  const other=mesh([[.5,.5,-1],[.5,.5,1],[1.5,.5,0]],{min:[.5,.5,-1],max:[1.5,.5,1]});
  const instanced={...base,isInstancedMesh:true,count:3,getMatrixAt(index,target){return target;}};
  const result=validateMeshTriangleIntersection(THREE,instanced,other);
  assert.equal(result.status,"intersecting");
  assert.equal(result.instanceCountA,3);
  assert.equal(result.instanceCountB,1);
  assert.equal(result.instanceA,0);
  assert.equal(result.instancePairTests,1);
});

test("triangle validator uses world AABB as broad phase before exact triangle work",()=>{
  const a=mesh([[0,0,0],[1,0,0],[0,1,0]],{min:[0,0,0],max:[1,1,0]});
  const b=mesh([[5,5,5],[6,5,5],[5,6,5]],{min:[5,5,5],max:[6,6,5]});
  const result=validateMeshTriangleIntersection(THREE,a,b);
  assert.equal(result.status,"separated-aabb");
  assert.equal(result.trianglePairsTested,0);
});

test("triangle validator detects a non-coplanar triangle crossing after overlapping broad phase",()=>{
  const a=mesh([[0,0,0],[2,0,0],[0,2,0]],{min:[0,0,0],max:[2,2,0]});
  const b=mesh([[.5,.5,-1],[.5,.5,1],[1.5,.5,0]],{min:[.5,.5,-1],max:[1.5,.5,1]});
  const result=validateMeshTriangleIntersection(THREE,a,b);
  assert.equal(result.status,"intersecting");
  assert.equal(result.boundsOverlap,true);
  assert.equal(result.trianglePairsTested,1);
});

test("triangle math detects coplanar overlap and rejects AABB-overlapping disjoint triangles",()=>{
  const a=[[0,0,0],[2,0,0],[0,2,0]];
  const overlapping=[[.25,.25,0],[1,.25,0],[.25,1,0]];
  const separated=[[2,2,0],[1,2,0],[2,1,0]];
  assert.equal(trianglesIntersect3D(a,overlapping),true);
  assert.equal(trianglesIntersect3D(a,separated),false);
});

test("triangle math rejects separated planes and degenerate triangles",()=>{
  assert.equal(trianglesIntersect3D([[0,0,0],[1,0,0],[0,1,0]],[[0,0,2],[1,0,2],[0,1,2]]),false);
  assert.equal(trianglesIntersect3D([[0,0,0],[1,0,0],[2,0,0]],[[0,0,0],[0,1,0],[0,0,1]]),false);
});

test("triangle validator reports bounded work as inconclusive rather than a false negative",()=>{
  const a=mesh([[0,0,0],[1,0,0],[0,1,0],[0,0,1],[1,0,1],[0,1,1]],{min:[0,0,0],max:[1,1,1]});
  const b=mesh([[3,0,0],[4,0,0],[3,1,0],[3,0,1],[4,0,1],[3,1,1]],{min:[0,0,0],max:[4,1,1]});
  const result=validateMeshTriangleIntersection(THREE,a,b,{maxTrianglePairTests:1});
  assert.equal(result.status,"inconclusive-limit");
  assert.equal(result.trianglePairsTested,1);
});
