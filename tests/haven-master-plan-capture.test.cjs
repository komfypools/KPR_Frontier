"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {validateCapture,applyMatrix}=require("../tools/spacetool/haven-master-plan-capture.cjs");
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function report(overrides={}){
  return {
    schema:"kepler-spatial-inspection/3",
    coordinateFrames:{havenPlanet:{bodyId:"haven",coordinateFrame:"haven-planet-local",units:"m",originWorldM:[10,20,30],worldQuaternion:[0,0,0,1],worldScale:[1,1,1],worldMatrixElements:identity,worldToPlanetMatrixElements:identity}},
    objects:[{id:"haven.test.object",worldPositionM:[1,2,3],planetLocalPositionM:[1,2,3],planetLocalCoordinateFrame:"haven-planet-local",bounds:{min:[0,0,0],max:[2,2,2]},planetLocalBoundsM:{min:[0,0,0],max:[2,2,2]}}],
    ...overrides
  };
}
test("M8 capture matrix conversion uses Three.js column-major translation",()=>{
  const translated=[1,0,0,0,0,1,0,0,0,0,1,0,10,20,30,1];
  assert.deepEqual(applyMatrix(translated,[1,2,3]),[11,22,33]);
});
test("M8 capture accepts a finite planet-local report with a valid round trip",()=>{
  const result=validateCapture(report());
  assert.equal(result.pass,true,result.errors.join("; "));
  assert.equal(result.objectsChecked,1);
  assert.equal(result.missingPlanetLocal,0);
});
test("M8 capture rejects an incorrect planet-local transform round trip",()=>{
  const data=report();
  data.objects[0].planetLocalPositionM=[8,2,3];
  const result=validateCapture(data);
  assert.equal(result.pass,false);
  assert.ok(result.errors.some(x=>x.includes("round-trip exceeds 2 cm")));
});
test("M8 capture rejects missing frame and object coordinate evidence",()=>{
  const data=report();
  data.coordinateFrames.havenPlanet={available:false,reason:"missing"};
  data.objects[0].planetLocalPositionM=null;
  const result=validateCapture(data);
  assert.equal(result.pass,false);
  assert.ok(result.errors.some(x=>x.includes("Authoritative Haven planet frame")));
  assert.ok(result.errors.some(x=>x.includes("Missing planet-local positions")));
});
test("M8 capture rejects missing planet-local bounds",()=>{
  const data=report();
  data.objects[0].planetLocalBoundsM=null;
  const result=validateCapture(data);
  assert.equal(result.pass,false);
  assert.ok(result.errors.some(x=>x.includes("Missing planet-local bounds")));
});
