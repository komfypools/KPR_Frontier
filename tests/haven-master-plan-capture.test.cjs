"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {validateCapture,applyMatrix,selectTransportObjects,validateTransportFeatureCoverage,obbIntersects,auditOrientedOverlaps,triangleIntersectsTriangle,auditTriangleOverlaps,radialOffsetFromSphere,summarizeRadialOffsets}=require("../tools/spacetool/haven-master-plan-capture.cjs");
const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
function report(overrides={}){
  return {
    schema:"kepler-spatial-inspection/3",
    coordinateFrames:{havenPlanet:{bodyId:"haven",coordinateFrame:"haven-planet-local",units:"m",originWorldM:[10,20,30],worldQuaternion:[0,0,0,1],worldScale:[1,1,1],worldMatrixElements:identity,worldToPlanetMatrixElements:identity}},
    objects:[{id:"haven.test.object",worldPositionM:[1,2,3],planetLocalPositionM:[1,2,3],planetLocalCoordinateFrame:"haven-planet-local",bounds:{min:[0,0,0],max:[2,2,2]},planetLocalBoundsM:{min:[0,0,0],max:[2,2,2]}}],
    ...overrides
  };
}
test("oriented bounding-box SAT distinguishes overlapping and separated rotated mesh bounds",()=>{
  const identity=[[1,0,0],[0,1,0],[0,0,1]];
  const c=Math.SQRT1_2,rotated=[[c,c,0],[-c,c,0],[0,0,1]];
  const box=(center,role,ownerId,axes=identity)=>({centerWorldM:center,axes,halfExtentsM:[1,1,1],valid:true,role,ownerId,uuid:ownerId,geometryType:"BoxGeometry"});
  const a=box([0,0,0],"spaceport","l-astrolabe");
  const overlapping=box([1.8,0,0],"bridge","haven-water-rail-bridge-80",rotated);
  const separated=box([3,0,0],"bridge","haven-water-rail-bridge-81",rotated);
  assert.equal(obbIntersects(a,overlapping),true);
  assert.equal(obbIntersects(a,separated),false);
  const audit=auditOrientedOverlaps([a,overlapping,separated]);
  assert.equal(audit.result,"POTENTIAL_OBB_OVERLAP");
  assert.equal(audit.testedPortBridgePairs,2);
  assert.equal(audit.overlappingBridgePairs.length,1);
});
test("oriented overlap audit fails closed when live mesh transforms are missing or sheared",()=>{
  const audit=auditOrientedOverlaps([{role:"spaceport",valid:false,unsupportedShear:true,uuid:"missing"}]);
  assert.equal(audit.result,"INCOMPLETE");
  assert.equal(audit.missingObjectCount,1);
  assert.equal(audit.unsupportedShearCount,1);
});



test("M8 passenger-launch capture measures render geometry against the spherical ocean without claiming physical draft",()=>{
  const captureSource=fs.readFileSync(require("node:path").join(__dirname,"../tools/spacetool/haven-master-plan-capture.cjs"),"utf8");
  assert.ok(captureSource.includes('schema:"kepler-vessel-geometry-audit/1"'));
  assert.ok(captureSource.includes("waterSurfaceRadiusM:frame.radiusM-.85"));
  assert.ok(captureSource.includes("hullWaterlineValidated:false"));
  assert.ok(captureSource.includes("loadedDraftVerified:false"));
  assert.ok(captureSource.includes("airDraftVerified:false"));
  assert.ok(captureSource.includes("const freshReport=api.spatialInspection.inspect()"));
  assert.ok(captureSource.includes('item.id==="haven-passenger-launch"&&item.objectUuid'));
  assert.ok(captureSource.includes("worldToPlanetMatrixElements"));
  assert.ok(captureSource.includes("matrixPositionMismatchCount"));
  assert.ok(captureSource.includes("renderOffsets"));
  assert.ok(captureSource.includes("hullOffsets"));
});

test("vessel render-waterline summary distinguishes above-surface and submerged geometry",()=>{
  assert.equal(radialOffsetFromSphere([0,0,12],[0,0,10],1),1);
  assert.equal(radialOffsetFromSphere([0,0,8],[0,0,10],1),1);
  assert.equal(radialOffsetFromSphere([0,0,10],[0,0,10],1),-1);
  assert.deepEqual(summarizeRadialOffsets([1.25,-2.5,.5,0]),{
    available:true,vertexCount:4,minRadialOffsetM:-2.5,maxRadialOffsetM:1.25,
    maxAboveWaterSurfaceM:1.25,maxBelowWaterSurfaceM:2.5
  });
  assert.equal(summarizeRadialOffsets([]).available,false);
});

test("triangle-level SAT detects coplanar and non-coplanar mesh intersections without accepting separated triangles",()=>{
  const a=[[0,0,0],[2,0,0],[0,2,0]];
  const coplanarOverlap=[[.5,.5,0],[1.5,.5,0],[.5,1.5,0]];
  const coplanarSeparated=[[3,3,0],[4,3,0],[3,4,0]];
  const verticalCrossing=[[1,-1,-1],[1,2,-1],[1,0,1]];
  const parallelSeparated=[[0,0,1],[2,0,1],[0,2,1]];
  assert.equal(triangleIntersectsTriangle(a,coplanarOverlap),true);
  assert.equal(triangleIntersectsTriangle(a,coplanarSeparated),false);
  assert.equal(triangleIntersectsTriangle(a,verticalCrossing),true);
  assert.equal(triangleIntersectsTriangle(a,parallelSeparated),false);
});
test("mesh-level overlap audit confirms triangle intersections and registered support-box containment",()=>{
  const identity=[[1,0,0],[0,1,0],[0,0,1]];
  const port={uuid:"port",centerWorldM:[0,0,0],axes:identity,halfExtentsM:[1,1,1]};
  const bridge={uuid:"bridge",centerWorldM:[0,0,0],axes:identity,halfExtentsM:[.2,.2,.2]};
  const obb={overlappingBridgePairs:[{portUuid:"port",bridgeUuid:"bridge",bridgeId:"haven-water-rail-bridge-76",portGeometry:"BoxGeometry",portOwnerKind:"support-surface"}]};
  const mesh={port:{triangles:[[[-1,-1,0],[1,-1,0],[0,1,0]]]},bridge:{triangles:[[[0,-.1,-.1],[0,.1,-.1],[0,0,.1]]]}};
  const audit=auditTriangleOverlaps(obb,mesh,[port,bridge]);
  assert.equal(audit.complete,true);
  assert.equal(audit.confirmedGeometryOverlapPairs,1);
  assert.equal(audit.result,"GEOMETRY_OVERLAP_CONFIRMED");
  assert.ok(audit.meshPairs[0].triangleSurfaceIntersectionCount>0);
  const contained={port:{triangles:[[[-1,-1,0],[1,-1,0],[0,1,0]]]},bridge:{triangles:[[[0,0,0],[.1,0,0],[0,.1,0]]]}};
  const containedAudit=auditTriangleOverlaps(obb,contained,[port,bridge]);
  assert.equal(containedAudit.confirmedGeometryOverlapPairs,1);
  assert.ok(containedAudit.meshPairs[0].bridgeVerticesInsidePortBox>0);
});
test("mesh-level overlap audit fails closed when candidate mesh geometry is unavailable",()=>{
  const obb={overlappingBridgePairs:[{portUuid:"port",bridgeUuid:"bridge",bridgeId:"haven-water-rail-bridge-76"}]};
  const audit=auditTriangleOverlaps(obb,{},[]);
  assert.equal(audit.complete,false);
  assert.equal(audit.result,"INCOMPLETE");
});

test("M8 transport capture includes every support surface owned by a station, bridge or train entity",()=>{
  const data=report({objects:[
    {id:"haven-station-0",kind:"railway-station"},
    {id:"support:haven-station-platform-0",kind:"support-surface",ancestorIds:["haven-station-0"]},
    {id:"haven-long-haul-passenger-a",kind:"train-carriage"},
    {id:"support:haven-long-haul-passenger-a-interior-floor",kind:"support-surface",ancestorIds:["haven-long-haul-passenger-a"]},
    {id:"haven-water-rail-bridge-0",kind:"railway-bridge"},
    {id:"support:haven-water-bridge-walkway-0--1",kind:"support-surface",ancestorIds:["haven-water-rail-bridge-0"]},
    {id:"support:haven-long-haul-gangway-0",kind:"support-surface",ancestorIds:["haven"]},
    {id:"support:unrelated-world-platform",kind:"support-surface",ancestorIds:["haven"]}
  ]});
  const selected=selectTransportObjects(data);
  const ids=new Set(selected.map(item=>item.id));
  assert.ok(ids.has("haven-station-0"));
  assert.ok(ids.has("support:haven-station-platform-0"));
  assert.ok(ids.has("support:haven-long-haul-passenger-a-interior-floor"));
  assert.ok(ids.has("support:haven-water-bridge-walkway-0--1"));
  assert.ok(ids.has("support:haven-long-haul-gangway-0"));
  assert.equal(ids.has("support:unrelated-world-platform"),false);
  const coverage=validateTransportFeatureCoverage(data,selected);
  assert.equal(coverage.pass,true);
  assert.equal(coverage.expectedTransportSupportCount,4);
  assert.equal(coverage.capturedTransportSupportCount,4);
});
test("M8 transport capture coverage rejects omitted registered boarding and egress supports",()=>{
  const data=report({objects:[
    {id:"haven-long-haul-passenger-a",kind:"train-carriage"},
    {id:"support:haven-long-haul-passenger-a-interior-floor",kind:"support-surface",ancestorIds:["haven-long-haul-passenger-a"]},
    {id:"support:haven-long-haul-passenger-a-access--1-outer",kind:"support-surface",ancestorIds:["haven-long-haul-passenger-a"]}
  ]});
  const selected=selectTransportObjects(data);
  const incomplete=selected.filter(item=>item.id!=="support:haven-long-haul-passenger-a-access--1-outer");
  const coverage=validateTransportFeatureCoverage(data,incomplete);
  assert.equal(coverage.pass,false);
  assert.deepEqual(coverage.missingIds,["support:haven-long-haul-passenger-a-access--1-outer"]);
});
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
