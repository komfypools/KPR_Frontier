"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { validateMeshTriangleIntersection } = require("../tools/spatial/triangle-geometry-validator.cjs");

class Vector3 {
  constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}
  fromBufferAttribute(attribute,index){const p=attribute.points[index];this.x=p[0];this.y=p[1];this.z=p[2];return this;}
  applyMatrix4(){return this;}
  clone(){return new Vector3(this.x,this.y,this.z);}
}
class Box3 {
  constructor(min,max){this.min=min;this.max=max;}
  clone(){return new Box3(this.min,this.max);}
  applyMatrix4(){return this;}
  intersectsBox(other){return this.min[0]<=other.max[0]&&this.max[0]>=other.min[0]&&this.min[1]<=other.max[1]&&this.max[1]>=other.min[1]&&this.min[2]<=other.max[2]&&this.max[2]>=other.min[2];}
}
class Triangle {
  constructor(a,b,c){this.a=a;this.b=b;this.c=c;}
  intersectsTriangle(other){return this.a.x===1&&other.a.x===2;}
}
const THREE={Vector3,Box3,Triangle};
function mesh(points,bounds){
  return {geometry:{attributes:{position:{count:points.length,points}},index:null,drawRange:{start:0,count:Infinity},boundingBox:new Box3(bounds.min,bounds.max)},matrixWorld:{},updateWorldMatrix(){}};
}

test("triangle validator rejects missing Three.js and malformed mesh inputs",()=>{
  assert.throws(()=>validateMeshTriangleIntersection(null,{},{}),/Three.js namespace/);
  assert.throws(()=>validateMeshTriangleIntersection(THREE,{},{}),/position attributes/);
});

test("triangle validator uses world AABB as broad phase before exact triangle work",()=>{
  const a=mesh([[0,0,0],[1,0,0],[0,1,0]],{min:[0,0,0],max:[1,1,0]});
  const b=mesh([[5,5,5],[6,5,5],[5,6,5]],{min:[5,5,5],max:[6,6,5]});
  const result=validateMeshTriangleIntersection(THREE,a,b);
  assert.equal(result.status,"separated-aabb");
  assert.equal(result.trianglePairsTested,0);
});

test("triangle validator tests transformed triangle pairs after overlapping broad phase",()=>{
  const a=mesh([[1,0,0],[0,1,0],[0,0,1]],{min:[0,0,0],max:[1,1,1]});
  const b=mesh([[2,0,0],[0,2,0],[0,0,2]],{min:[0,0,0],max:[2,2,2]});
  const result=validateMeshTriangleIntersection(THREE,a,b);
  assert.equal(result.status,"intersecting");
  assert.equal(result.boundsOverlap,true);
  assert.equal(result.trianglePairsTested,1);
});

test("triangle validator reports bounded work as inconclusive rather than a false negative",()=>{
  const a=mesh([[0,0,0],[1,0,0],[0,1,0],[0,0,1],[1,0,1],[0,1,1]],{min:[0,0,0],max:[1,1,1]});
  const b=mesh([[3,0,0],[4,0,0],[3,1,0],[3,0,1],[4,0,1],[3,1,1]],{min:[0,0,0],max:[4,1,1]});
  const result=validateMeshTriangleIntersection(THREE,a,b,{maxTrianglePairTests:1});
  assert.equal(result.status,"inconclusive-limit");
  assert.equal(result.trianglePairsTested,1);
});
