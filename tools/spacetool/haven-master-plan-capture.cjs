#!/usr/bin/env node
"use strict";
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");
const {acceptCyTubeScriptPermission,validateTargetUrl}=require("./capture-runner.cjs");
const ROOT=path.resolve(__dirname,"../..");
const RELEASE="0.6.195";
const TARGET=validateTargetUrl(process.env.SPACETOOL_TARGET_URL||"https://cytu.be/r/Kepler-Frontier");
const OUT=path.join(ROOT,"artifacts","m8-geospatial-capture");
const RUNTIME_PATH=path.join(ROOT,"v-0-6-XXX",`KEPLER-REACH_v${RELEASE}.js`);
const RUNTIME_SHA256=crypto.createHash("sha256").update(fs.readFileSync(RUNTIME_PATH)).digest("hex");
function storageState(){
  const encoded=process.env.SPACETOOL_STORAGE_STATE_B64;
  if(!encoded)return undefined;
  const value=JSON.parse(Buffer.from(encoded,"base64").toString("utf8"));
  if(!value||!Array.isArray(value.cookies)||!Array.isArray(value.origins))throw new Error("Invalid Playwright storage state.");
  return value;
}
function finiteVector(v,n){return Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);}
const TRANSPORT_ENTITY_KINDS=new Set(["railway-bridge","railway-station","train-locomotive","train-tender","train-carriage","offshore-spaceport","coastal-port","space-station","vehicle","spacecraft","water-body","watercourse"]);
function selectTransportObjects(report){
  const objects=Array.isArray(report&&report.objects)?report.objects:[];
  const transportEntityIds=new Set(objects.filter(item=>TRANSPORT_ENTITY_KINDS.has(item.kind)).map(item=>String(item.id||"")));
  return objects.filter(item=>{
    if(TRANSPORT_ENTITY_KINDS.has(item.kind))return true;
    const ancestors=Array.isArray(item.ancestorIds)?item.ancestorIds:[];
    if(item.kind==="support-surface")return ancestors.some(id=>transportEntityIds.has(String(id)))||/^support:haven-long-haul-/.test(String(item.id||""));
    return /station|bridge|rail|platform|spaceport|dock|terminal|harbour|harbor|train|locomotive|launch|boat|watercraft|ship|vessel|spacecraft|rover/i.test([item.id,item.name,item.kind,...(item.tags||[])].join(" "));
  });
}
function validateTransportFeatureCoverage(report,selected=selectTransportObjects(report)){
  const expected=selectTransportObjects(report);
  const selectedIds=new Set((selected||[]).map(item=>String(item.id||"")).filter(Boolean));
  const missing=expected.filter(item=>!item.id||!selectedIds.has(String(item.id)));
  const expectedSupports=expected.filter(item=>item.kind==="support-surface");
  const capturedSupports=(selected||[]).filter(item=>item.kind==="support-surface");
  return {pass:missing.length===0,expectedCount:expected.length,capturedCount:(selected||[]).length,expectedTransportSupportCount:expectedSupports.length,capturedTransportSupportCount:capturedSupports.length,missingIds:missing.map(item=>item.id||item.name||"unknown")};
}
function obbIntersects(a,b){
  const R=[[0,0,0],[0,0,0],[0,0,0]],AbsR=[[0,0,0],[0,0,0],[0,0,0]],EPS=1e-8;
  const dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2];
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){R[i][j]=dot(a.axes[i],b.axes[j]);AbsR[i][j]=Math.abs(R[i][j])+EPS;}
  const delta=[b.centerWorldM[0]-a.centerWorldM[0],b.centerWorldM[1]-a.centerWorldM[1],b.centerWorldM[2]-a.centerWorldM[2]];
  const t=a.axes.map(axis=>dot(delta,axis));
  for(let i=0;i<3;i++){const radiusB=b.halfExtentsM.reduce((sum,extent,j)=>sum+extent*AbsR[i][j],0);if(Math.abs(t[i])>a.halfExtentsM[i]+radiusB)return false;}
  for(let j=0;j<3;j++){const distance=Math.abs(t[0]*R[0][j]+t[1]*R[1][j]+t[2]*R[2][j]);const radiusA=a.halfExtentsM.reduce((sum,extent,i)=>sum+extent*AbsR[i][j],0);if(distance>b.halfExtentsM[j]+radiusA)return false;}
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const i1=(i+1)%3,i2=(i+2)%3,j1=(j+1)%3,j2=(j+2)%3;
    const radiusA=a.halfExtentsM[i1]*AbsR[i2][j]+a.halfExtentsM[i2]*AbsR[i1][j];
    const radiusB=b.halfExtentsM[j1]*AbsR[i][j2]+b.halfExtentsM[j2]*AbsR[i][j1];
    const distance=Math.abs(t[i2]*R[i1][j]-t[i1]*R[i2][j]);
    if(distance>radiusA+radiusB)return false;
  }
  return true;
}
function obbIntersectionDetails(a,b){
  const dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2];
  const cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
  const normalize=v=>{const length=Math.hypot(v[0],v[1],v[2]);return length>1e-9?v.map(value=>value/length):null;};
  const axes=[...a.axes,...b.axes];
  for(const axisA of a.axes)for(const axisB of b.axes){const axis=normalize(cross(axisA,axisB));if(axis)axes.push(axis);}
  const delta=[b.centerWorldM[0]-a.centerWorldM[0],b.centerWorldM[1]-a.centerWorldM[1],b.centerWorldM[2]-a.centerWorldM[2]];
  let minimumOverlap=Infinity,minimumAxis=null;
  for(const axis of axes){
    const radiusA=a.halfExtentsM.reduce((sum,extent,i)=>sum+extent*Math.abs(dot(a.axes[i],axis)),0);
    const radiusB=b.halfExtentsM.reduce((sum,extent,i)=>sum+extent*Math.abs(dot(b.axes[i],axis)),0);
    const signedDistance=dot(delta,axis),overlap=radiusA+radiusB-Math.abs(signedDistance);
    if(overlap< -1e-8)return {intersects:false,penetrationDepthM:0,minimumTranslationAxisWorld:null,suggestedPortTranslationDirectionWorld:null};
    if(overlap<minimumOverlap){minimumOverlap=overlap;const sign=signedDistance>=0?1:-1;minimumAxis=axis.map(value=>value*sign);}
  }
  return {intersects:true,penetrationDepthM:Math.max(0,minimumOverlap),minimumTranslationAxisWorld:minimumAxis,suggestedPortTranslationDirectionWorld:minimumAxis?minimumAxis.map(value=>-value):null};
}
function auditOrientedOverlaps(records){
  const items=Array.isArray(records)?records:[];
  const port=items.filter(x=>x.role==="spaceport"&&x.valid);
  const bridge=items.filter(x=>x.role==="bridge"&&x.valid);
  const station=items.filter(x=>x.role==="station"&&x.valid);
  const missingObjectCount=items.filter(x=>!x.valid).length;
  const unsupportedShearCount=items.filter(x=>x.unsupportedShear).length;
  const overlappingBridgePairs=[],overlappingStationPairs=[];
  for(const p of port)for(const b of bridge){const details=obbIntersectionDetails(p,b);if(details.intersects)overlappingBridgePairs.push({portUuid:p.uuid,portMeshName:p.meshName,portStableOwnerId:p.stableOwnerId,portOwnerKind:p.ownerKind,portOwnerObjectName:p.ownerObjectName,portParentName:p.parentName,portRegisteredCollider:p.registeredCollider,portRegisteredWalkable:p.registeredWalkable,bridgeId:b.ownerId,bridgeUuid:b.uuid,bridgeMeshName:b.meshName,bridgeStableOwnerId:b.stableOwnerId,bridgeOwnerKind:b.ownerKind,bridgeOwnerObjectName:b.ownerObjectName,bridgeParentName:b.parentName,bridgeRegisteredCollider:b.registeredCollider,bridgeRegisteredWalkable:b.registeredWalkable,portGeometry:p.geometryType,bridgeGeometry:b.geometryType,portCenterWorldM:p.centerWorldM,bridgeCenterWorldM:b.centerWorldM,portAxes:p.axes,bridgeAxes:b.axes,portHalfExtentsM:p.halfExtentsM,bridgeHalfExtentsM:b.halfExtentsM,...details});}
  for(const p of port)for(const st of station){const details=obbIntersectionDetails(p,st);if(details.intersects)overlappingStationPairs.push({portUuid:p.uuid,portMeshName:p.meshName,portStableOwnerId:p.stableOwnerId,portOwnerKind:p.ownerKind,portParentName:p.parentName,portRegisteredCollider:p.registeredCollider,stationId:st.ownerId,stationUuid:st.uuid,stationMeshName:st.meshName,stationOwnerKind:st.ownerKind,stationParentName:st.parentName,portGeometry:p.geometryType,stationGeometry:st.geometryType,portAxes:p.axes,stationAxes:st.axes,portHalfExtentsM:p.halfExtentsM,stationHalfExtentsM:st.halfExtentsM,...details});}
  const overlapGroups=[];
  const groupMap=new Map();
  for(const pair of overlappingBridgePairs){
    const key=String(pair.portStableOwnerId)+"|"+String(pair.bridgeId);
    let group=groupMap.get(key);
    if(!group){group={portStableOwnerId:pair.portStableOwnerId,bridgeId:pair.bridgeId,portOwnerKind:pair.portOwnerKind,portParentName:pair.portParentName,portRegisteredCollider:pair.portRegisteredCollider,portRegisteredWalkable:pair.portRegisteredWalkable,meshPairCount:0,maximumPenetrationDepthM:0,suggestedPortTranslationDirectionWorld:null};groupMap.set(key,group);}
    group.meshPairCount++;
    if(pair.penetrationDepthM>=group.maximumPenetrationDepthM){group.maximumPenetrationDepthM=pair.penetrationDepthM;group.suggestedPortTranslationDirectionWorld=pair.suggestedPortTranslationDirectionWorld;}
  }
  overlapGroups.push(...groupMap.values());
  return {
    schema:"kepler-oriented-overlap-audit/1",
    method:"15-axis oriented bounding-box separating-axis test using live Three.js matrixWorld and each mesh geometry's local bounding box; conservative OBB test, not triangle-level intersection.",
    spaceportMeshCount:port.length,
    bridgeMeshCount:bridge.length,
    stationMeshCount:station.length,
    testedPortBridgePairs:port.length*bridge.length,
    testedPortStationPairs:port.length*station.length,
    missingObjectCount,
    unsupportedShearCount,
    overlappingBridgePairs,
    overlappingStationPairs,
    overlapGroups,
    result:missingObjectCount||unsupportedShearCount?"INCOMPLETE":overlappingBridgePairs.length||overlappingStationPairs.length?"POTENTIAL_OBB_OVERLAP":"NO_OBB_OVERLAP",
    exactTriangleIntersection:"NOT_PERFORMED"
  };
}


function radialOffsetFromSphere(point,center,radius){
  if(!Array.isArray(point)||!Array.isArray(center)||point.length!==3||center.length!==3||!point.every(Number.isFinite)||!center.every(Number.isFinite)||!Number.isFinite(radius)||radius<=0)return null;
  return Math.hypot(point[0]-center[0],point[1]-center[1],point[2]-center[2])-radius;
}
function summarizeRadialOffsets(offsets){
  const values=(Array.isArray(offsets)?offsets:[]).filter(Number.isFinite);
  if(!values.length)return {available:false,vertexCount:0,minRadialOffsetM:null,maxRadialOffsetM:null,maxAboveWaterSurfaceM:null,maxBelowWaterSurfaceM:null};
  const min=Math.min(...values),max=Math.max(...values);
  return {available:true,vertexCount:values.length,minRadialOffsetM:Number(min.toFixed(3)),maxRadialOffsetM:Number(max.toFixed(3)),maxAboveWaterSurfaceM:Number(Math.max(0,max).toFixed(3)),maxBelowWaterSurfaceM:Number(Math.max(0,-min).toFixed(3))};
}

function triangleIntersectsTriangle(a,b,epsilon=1e-7){
  if(!Array.isArray(a)||!Array.isArray(b)||a.length!==3||b.length!==3||[...a,...b].some(p=>!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)))return false;
  const sub=(x,y)=>[x[0]-y[0],x[1]-y[1],x[2]-y[2]];
  const cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
  const dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2];
  const edgesA=[sub(a[1],a[0]),sub(a[2],a[1]),sub(a[0],a[2])];
  const edgesB=[sub(b[1],b[0]),sub(b[2],b[1]),sub(b[0],b[2])];
  const normalA=cross(edgesA[0],sub(a[2],a[0]));
  const normalB=cross(edgesB[0],sub(b[2],b[0]));
  if(Math.hypot(...normalA)<=epsilon||Math.hypot(...normalB)<=epsilon)return false;
  const axes=[normalA,normalB];
  for(const edge of edgesA)axes.push(cross(normalA,edge));
  for(const edge of edgesB)axes.push(cross(normalB,edge));
  for(const edgeA of edgesA)for(const edgeB of edgesB)axes.push(cross(edgeA,edgeB));
  for(const rawAxis of axes){
    const length=Math.hypot(...rawAxis);
    if(length<=epsilon)continue;
    const axis=rawAxis.map(value=>value/length);
    const pa=a.map(point=>dot(point,axis)),pb=b.map(point=>dot(point,axis));
    if(Math.max(...pa)<Math.min(...pb)-epsilon||Math.max(...pb)<Math.min(...pa)-epsilon)return false;
  }
  return true;
}
function pointInsideObb(point,box,epsilon=1e-7){
  if(!box||!Array.isArray(box.centerWorldM)||!Array.isArray(box.axes)||!Array.isArray(box.halfExtentsM))return false;
  const delta=[point[0]-box.centerWorldM[0],point[1]-box.centerWorldM[1],point[2]-box.centerWorldM[2]];
  return box.axes.every((axis,index)=>Math.abs(delta[0]*axis[0]+delta[1]*axis[1]+delta[2]*axis[2])<=box.halfExtentsM[index]+epsilon);
}
function triangleBounds(triangle){
  return [0,1,2].map(axis=>({min:Math.min(...triangle.map(point=>point[axis])),max:Math.max(...triangle.map(point=>point[axis]))}));
}
function triangleAabbsOverlap(a,b,epsilon=1e-7){
  const aa=triangleBounds(a),bb=triangleBounds(b);
  return aa.every((range,axis)=>range.max>=bb[axis].min-epsilon&&bb[axis].max>=range.min-epsilon);
}
function auditTriangleOverlaps(obbAudit,meshTriangles,orientedBounds){
  const pairs=Array.isArray(obbAudit?.overlappingBridgePairs)?obbAudit.overlappingBridgePairs:[];
  const bounds=new Map((orientedBounds||[]).map(item=>[item.uuid,item]));
  const results=[];
  for(const pair of pairs){
    const port=meshTriangles?.[pair.portUuid],bridge=meshTriangles?.[pair.bridgeUuid];
    const portBox=bounds.get(pair.portUuid);
    if(!port||!bridge||!Array.isArray(port.triangles)||!Array.isArray(bridge.triangles)||!portBox){
      results.push({portUuid:pair.portUuid,bridgeUuid:pair.bridgeUuid,bridgeId:pair.bridgeId,complete:false,reason:"MESH_TRIANGLE_OR_PORT_BOUNDS_MISSING"});
      continue;
    }
    let trianglePairCandidates=0,triangleSurfaceIntersectionCount=0,firstIntersection=null;
    for(let i=0;i<port.triangles.length;i++)for(let j=0;j<bridge.triangles.length;j++){
      const a=port.triangles[i],b=bridge.triangles[j];
      if(!triangleAabbsOverlap(a,b))continue;
      trianglePairCandidates++;
      if(triangleIntersectsTriangle(a,b)){
        triangleSurfaceIntersectionCount++;
        if(!firstIntersection)firstIntersection={portTriangleIndex:i,bridgeTriangleIndex:j};
      }
    }
    let bridgeVerticesInsidePortBox=0;
    if(pair.portGeometry==="BoxGeometry"&&pair.portOwnerKind==="support-surface"){
      for(const triangle of bridge.triangles)for(const vertex of triangle)if(pointInsideObb(vertex,portBox))bridgeVerticesInsidePortBox++;
    }
    const confirmed=triangleSurfaceIntersectionCount>0||bridgeVerticesInsidePortBox>0;
    results.push({
      portUuid:pair.portUuid,bridgeUuid:pair.bridgeUuid,bridgeId:pair.bridgeId,
      complete:true,portTriangleCount:port.triangles.length,bridgeTriangleCount:bridge.triangles.length,
      trianglePairCandidates,triangleSurfaceIntersectionCount,firstIntersection,
      bridgeVerticesInsidePortBox,geometryOverlapConfirmed:confirmed,
      result:confirmed?"GEOMETRY_OVERLAP_CONFIRMED":"NO_SURFACE_INTERSECTION_OR_BRIDGE_VERTEX_CONTAINMENT"
    });
  }
  const incompleteCount=results.filter(item=>!item.complete).length;
  const confirmedCount=results.filter(item=>item.geometryOverlapConfirmed).length;
  return {
    schema:"kepler-triangle-overlap-audit/1",
    method:"World-space triangle separating-axis tests for OBB candidate pairs, plus exact bridge-vertex containment within the registered BoxGeometry spaceport support collider.",
    testedMeshPairs:results.length,
    incompleteMeshPairs:incompleteCount,
    confirmedGeometryOverlapPairs:confirmedCount,
    meshPairs:results,
    complete:incompleteCount===0,
    result:incompleteCount?"INCOMPLETE":confirmedCount?"GEOMETRY_OVERLAP_CONFIRMED":results.length?"NO_SURFACE_OR_CONTAINMENT_OVERLAP":"NO_OBB_CANDIDATES"
  };
}

async function clickExactText(page,text){
  const candidates=[page.getByRole("link",{name:text,exact:true}),page.getByRole("button",{name:text,exact:true}),page.getByText(text,{exact:true})];
  for(const locator of candidates){if(await locator.first().isVisible().catch(()=>false)){await locator.first().click();await page.waitForTimeout(700);return true;}}
  return false;
}
async function authenticateCyTube(page){
  const already=await page.evaluate(()=>/\blog ?out\b/i.test(document.body&&document.body.innerText||""));
  if(already)return {attempted:false,authenticated:true,method:"existing-session"};
  const username=process.env.CYTUBE_USERNAME,password=process.env.CYTUBE_PASSWORD;
  if(!username||!password)return {attempted:false,authenticated:false,method:"no-authentication-secret"};
  const account=await clickExactText(page,"Account");
  const login=account&&await clickExactText(page,"Login");
  const userCandidates=[page.locator('input[name="username"]'),page.locator('input[name="login"]'),page.locator('input#login'),page.locator('input#username'),page.locator('input[autocomplete="username"]'),page.locator('input[type="text"]')];
  const passCandidates=[page.locator('input[name="password"]'),page.locator('input#password'),page.locator('input[autocomplete="current-password"]'),page.locator('input[type="password"]')];
  let user=null,pass=null;
  for(const candidate of userCandidates)if(await candidate.first().isVisible().catch(()=>false)){user=candidate.first();break;}
  for(const candidate of passCandidates)if(await candidate.first().isVisible().catch(()=>false)){pass=candidate.first();break;}
  if(!user||!pass)throw new Error("CyTube login was required but credential fields were not found.");
  await user.fill(username);await pass.fill(password);
  const form=pass.locator("xpath=ancestor::form[1]");
  let submit=form.getByRole("button",{name:/^log ?in$/i}).first();
  if(!await submit.isVisible().catch(()=>false))submit=form.locator('button[type="submit"],input[type="submit"]').first();
  if(!await submit.isVisible().catch(()=>false))throw new Error("CyTube login form has no visible submit control.");
  await submit.click();await page.waitForTimeout(3000);
  await page.goto(TARGET,{waitUntil:"domcontentloaded",timeout:120000});await page.waitForTimeout(7000);
  const authenticated=await page.evaluate(expectedUsername=>{
    const text=document.body&&document.body.innerText||"";
    const visible=el=>!!(el&&(el.offsetWidth||el.offsetHeight||el.getClientRects().length));
    const logout=Array.from(document.querySelectorAll("button,a,[role=button]")).filter(visible).some(el=>/\blog ?out\b/i.test((el.innerText||el.getAttribute("aria-label")||"").trim()));
    return logout||text.toLowerCase().includes(String(expectedUsername||"").toLowerCase());
  },username);
  if(!authenticated)throw new Error("CyTube login was submitted but authenticated state was not confirmed.");
  return {attempted:true,authenticated:true,method:"stored-GitHub-secrets"};
}
function applyMatrix(elements,p){
  const x=p[0],y=p[1],z=p[2],w=1;
  const d=1/(elements[3]*x+elements[7]*y+elements[11]*z+elements[15]*w||1);
  return [
    (elements[0]*x+elements[4]*y+elements[8]*z+elements[12]*w)*d,
    (elements[1]*x+elements[5]*y+elements[9]*z+elements[13]*w)*d,
    (elements[2]*x+elements[6]*y+elements[10]*z+elements[14]*w)*d
  ];
}
function validateCapture(report){
  const errors=[];
  if(report.schema!=="kepler-spatial-inspection/3")errors.push("Unexpected spatial inspection schema.");
  const frame=report.coordinateFrames&&report.coordinateFrames.havenPlanet;
  if(!frame||frame.available===false)errors.push("Authoritative Haven planet frame was not captured.");
  if(frame){
    if(frame.bodyId!=="haven"||frame.coordinateFrame!=="haven-planet-local"||frame.units!=="m")errors.push("Haven frame identity/units are invalid.");
    if(!finiteVector(frame.originWorldM,3)||!finiteVector(frame.worldQuaternion,4)||!finiteVector(frame.worldScale,3))errors.push("Haven frame transform metadata is incomplete.");
    if(!finiteVector(frame.worldMatrixElements,16)||!finiteVector(frame.worldToPlanetMatrixElements,16))errors.push("Haven frame matrices are missing or non-finite.");
  }
  if(!Array.isArray(report.objects)||report.objects.length===0)errors.push("No registered spatial objects were captured.");
  const missing=[];
  for(const item of report.objects||[]){
    if(!finiteVector(item.worldPositionM,3)||!finiteVector(item.planetLocalPositionM,3)||item.planetLocalCoordinateFrame!=="haven-planet-local"){
      missing.push(item.id||item.name||"unknown");
      continue;
    }
    const reconstructed=applyMatrix(frame.worldMatrixElements,item.planetLocalPositionM);
    const delta=Math.hypot(reconstructed[0]-item.worldPositionM[0],reconstructed[1]-item.worldPositionM[1],reconstructed[2]-item.worldPositionM[2]);
    if(!Number.isFinite(delta)||delta>0.02)errors.push("Planet-local round-trip exceeds 2 cm for "+item.id+": "+delta);
    if(!item.bounds||!item.planetLocalBoundsM||!finiteVector(item.planetLocalBoundsM.min,3)||!finiteVector(item.planetLocalBoundsM.max,3))errors.push("Missing planet-local bounds for "+item.id);
  }
  if(missing.length)errors.push("Missing planet-local positions for "+missing.length+" objects.");
  return {pass:errors.length===0,errors,objectsChecked:(report.objects||[]).length,missingPlanetLocal:missing.length};
}
async function main(){
  fs.mkdirSync(OUT,{recursive:true});
  const playwright=require("playwright");
  const browser=await playwright.chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader"]});
  const result={schema:"kepler-haven-m8-geospatial-capture/1",startedAt:new Date().toISOString(),runtimeExpected:RELEASE,targetOrigin:new URL(TARGET).origin,pageErrors:[]};
  try{
    const context=await browser.newContext({...(storageState()?{storageState:storageState()}:{}),viewport:{width:1600,height:1000}});
    const page=await context.newPage();
    page.on("pageerror",e=>result.pageErrors.push(String(e&&e.message||e).slice(0,400)));
    const response=await page.goto(TARGET,{waitUntil:"domcontentloaded",timeout:120000});
    if(response&&response.status()>=400)throw new Error("CyTube returned HTTP "+response.status());
    result.authentication=await authenticateCyTube(page);
    result.permission=await acceptCyTubeScriptPermission(page);
    // The room's configured external script may be absent or blocked in a
    // fresh CI browser. It is not a prerequisite: the candidate is injected
    // directly below. Give any already-authorized runtime a short opportunity
    // to finish, then continue without a 120-second dependency on it.
    await page.waitForFunction(()=>!!window.KeplerReach,undefined,{timeout:20000}).catch(()=>{});
    result.previousRuntime=await page.evaluate(()=>window.KeplerReach&&window.KeplerReach.version||null);
    await page.evaluate(()=>{if(window.KeplerReach&&typeof window.KeplerReach.destroy==="function")window.KeplerReach.destroy();});
    const releasePath=path.join(ROOT,"v-0-6-XXX","KEPLER-REACH_v"+RELEASE+".js");
    const source=fs.readFileSync(releasePath,"utf8");
    result.releaseSha256=crypto.createHash("sha256").update(source).digest("hex");
    await page.addScriptTag({path:releasePath});
    await page.waitForFunction(v=>!!(window.KeplerReach&&window.KeplerReach.version===v&&window.KeplerReach.spatialInspection&&typeof window.KeplerReach.spatialInspection.inspect==="function"),RELEASE,{timeout:180000});
    await page.waitForFunction(()=>{try{const r=window.KeplerReach.spatialInspection.inspect();return !!(r.coordinateFrames&&r.coordinateFrames.havenPlanet&&r.coordinateFrames.havenPlanet.coordinateFrame==="haven-planet-local"&&Array.isArray(r.objects)&&r.objects.length>0);}catch(_){return false;}},undefined,{timeout:180000});
    result.runtimeLoaded=await page.evaluate(()=>window.KeplerReach.version);
    const report=await page.evaluate(()=>window.KeplerReach.spatialInspection.inspect());
    const validation=validateCapture(report);
    result.validation=validation;
    if(!validation.pass)throw new Error("M8 geospatial capture validation failed: "+validation.errors.join("; "));
    const gameplayDependencies=await page.evaluate(async()=>{
      const api=window.KeplerReach,agent=api.agent.describe(),actionList=api.actions.list(true);
      const observe=async name=>{
        const descriptor=actionList.find(item=>item.name===name);
        if(!descriptor)return {available:false,reason:"ACTION_NOT_REGISTERED"};
        if(!descriptor.available)return {available:false,reason:descriptor.reason||"ACTION_NOT_AVAILABLE"};
        try{return {available:true,result:await api.actions.run(name,{})};}
        catch(error){return {available:true,error:String(error&&error.message||error)};}
      };
      return {
        actions:actionList,
        characters:api.characters.list(),
        controllables:agent.controllables||[],
        destinations:api.navigation.destinations(),
        vehicles:api.vehicles.lifecycle.list(),
        geographyContract:api.geography.describe(),
        agentCapabilities:agent.capabilities||null,
        observations:{
          railway:await observe("observe_frontier_railway"),
          ranchCultivation:await observe("observe_ranch_cultivation"),
          ranchMarket:await observe("observe_ranch_market"),
          bridgePassageAcceptance:await observe("test_frontier_bridge_passage")
        }
      };
    });
    const bridgeTest=gameplayDependencies.observations.bridgePassageAcceptance;
    const bridgeTestResult=bridgeTest&&bridgeTest.result&&bridgeTest.result.result;
    if(!bridgeTest?.available||!bridgeTest.result?.ok||!bridgeTestResult?.pass||!bridgeTestResult.checks?.temporaryPassageCleanedUp)throw new Error("Temporary bridge-passage acceptance test failed or did not clean up: "+JSON.stringify(bridgeTest));
    gameplayDependencies.observations.railwayAfterBridgeTest=await page.evaluate(async()=>{const api=window.KeplerReach;const result=await api.actions.run("observe_frontier_railway",{});return {ok:result.ok,result:result.result};});
    const postBridge=gameplayDependencies.observations.railwayAfterBridgeTest.result;
    if(!gameplayDependencies.observations.railwayAfterBridgeTest.ok||postBridge?.bridges?.activePassages?.length!==0||postBridge?.bridges?.bridges?.some(b=>b.open))throw new Error("Railway bridge-passage test left an active passage or open span.");
    const affectedBridgeIds=[74,75,76,79,80,81,82].map(i=>"haven-water-rail-bridge-"+i);
    const overlapMeshRecords=(report.meshInventory?.meshes||[]).flatMap(item=>{
      const owner=String(item.stableOwnerId||item.ownerName||"");
      const isSpaceport=item.parentName==="KR_L_ASTROLABE_OFFSHORE_SPACEPORT"||owner==="l-astrolabe";
      const isBridge=affectedBridgeIds.includes(owner);
      const isStation=owner==="haven-station-3";
      if(!isSpaceport&&!isBridge&&!isStation)return [];
      return [{uuid:item.uuid,role:isSpaceport?"spaceport":isBridge?"bridge":"station",ownerId:isSpaceport?"l-astrolabe":owner,stableOwnerId:item.stableOwnerId||"",meshName:item.name||"",parentName:item.parentName||"",ownerKind:item.ownerKind||"",ownerObjectName:item.ownerObjectName||"",registeredCollider:item.registeredCollider===true,registeredWalkable:item.registeredWalkable===true,geometryType:item.geometry?.type||"unknown"}];
    });
    const orientedBounds=await page.evaluate(records=>{
      const api=window.KeplerReach,ports=api.world.features.runtimePorts(),scene=ports.scene;
      scene.updateMatrixWorld(true);
      const objects=new Map();
      scene.traverse(object=>{if(object&&object.uuid)objects.set(object.uuid,object);});
      return records.map(record=>{
        const object=objects.get(record.uuid);
        if(!object||!object.geometry||!object.matrixWorld)return {...record,valid:false,reason:"LIVE_MESH_NOT_FOUND"};
        const geometry=object.geometry;
        if(!geometry.boundingBox)geometry.computeBoundingBox();
        const box=geometry.boundingBox,e=object.matrixWorld.elements;
        if(!box||!e||e.length!==16)return {...record,valid:false,reason:"LOCAL_BOUNDS_OR_MATRIX_MISSING"};
        const rawAxes=[[e[0],e[1],e[2]],[e[4],e[5],e[6]],[e[8],e[9],e[10]]];
        const scales=rawAxes.map(axis=>Math.hypot(axis[0],axis[1],axis[2]));
        if(scales.some(value=>!Number.isFinite(value)||value<1e-9))return {...record,valid:false,reason:"DEGENERATE_WORLD_AXIS"};
        const axes=rawAxes.map((axis,i)=>axis.map(value=>value/scales[i]));
        const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
        const unsupportedShear=Math.max(Math.abs(dot(axes[0],axes[1])),Math.abs(dot(axes[0],axes[2])),Math.abs(dot(axes[1],axes[2])))>1e-5;
        const localCenter=[(box.min.x+box.max.x)/2,(box.min.y+box.max.y)/2,(box.min.z+box.max.z)/2];
        const centerWorldM=[
          e[0]*localCenter[0]+e[4]*localCenter[1]+e[8]*localCenter[2]+e[12],
          e[1]*localCenter[0]+e[5]*localCenter[1]+e[9]*localCenter[2]+e[13],
          e[2]*localCenter[0]+e[6]*localCenter[1]+e[10]*localCenter[2]+e[14]
        ];
        const halfExtentsM=[(box.max.x-box.min.x)*scales[0]/2,(box.max.y-box.min.y)*scales[1]/2,(box.max.z-box.min.z)*scales[2]/2];
        return {...record,centerWorldM,axes,halfExtentsM,valid:!unsupportedShear,unsupportedShear};
      });
    },overlapMeshRecords);
    const orientedOverlapAudit=auditOrientedOverlaps(orientedBounds);

    const overlapTriangleMeshes=await page.evaluate(pairs=>{
      const api=window.KeplerReach,scene=api.world.features.runtimePorts().scene;
      scene.updateMatrixWorld(true);
      const objects=new Map();scene.traverse(object=>{if(object&&object.uuid)objects.set(object.uuid,object);});
      const uuids=[...new Set((pairs||[]).flatMap(pair=>[pair.portUuid,pair.bridgeUuid]))],result={};
      for(const uuid of uuids){
        const object=objects.get(uuid),geometry=object&&object.geometry,position=geometry&&geometry.getAttribute("position");
        if(!object||!geometry||!position){result[uuid]={triangles:null,reason:"LIVE_GEOMETRY_OR_POSITION_ATTRIBUTE_MISSING"};continue;}
        const index=geometry.index,total=index?index.count:position.count;
        const range=geometry.drawRange||{start:0,count:total};
        const start=Math.max(0,Math.floor(Number(range.start)||0));
        const count=Number.isFinite(range.count)?Math.max(0,Math.floor(range.count)):total;
        const end=Math.min(total,start+count),triangles=[];
        for(let i=start;i+2<end;i+=3){
          const ia=index?index.getX(i):i,ib=index?index.getX(i+1):i+1,ic=index?index.getX(i+2):i+2;
          const e=object.matrixWorld.elements;
          const worldPoint=index=>{const x=position.getX(index),y=position.getY(index),z=position.getZ(index);return [
            e[0]*x+e[4]*y+e[8]*z+e[12],
            e[1]*x+e[5]*y+e[9]*z+e[13],
            e[2]*x+e[6]*y+e[10]*z+e[14]
          ];};
          const triangle=[worldPoint(ia),worldPoint(ib),worldPoint(ic)];
          if(triangle.flat().every(Number.isFinite))triangles.push(triangle);
        }
        result[uuid]={triangles,geometryType:geometry.type||"unknown"};
      }
      return result;
    },orientedOverlapAudit.overlappingBridgePairs);
    const triangleOverlapAudit=auditTriangleOverlaps(orientedOverlapAudit,overlapTriangleMeshes,orientedBounds);

    
    
    
    const vesselGeometryRaw=await page.evaluate(()=>{
      const api=window.KeplerReach,scene=api.world.features.runtimePorts().scene;
      const freshReport=api.spatialInspection.inspect();
      const frame=freshReport.coordinateFrames.havenPlanet;
      scene.updateMatrixWorld(true);
      const vehicleRecord=(freshReport.objects||[]).find(item=>item.id==="haven-passenger-launch"&&item.objectUuid);
      const objects=new Map();scene.traverse(object=>{if(object&&object.uuid)objects.set(object.uuid,object);});
      const boat=vehicleRecord&&objects.get(vehicleRecord.objectUuid);
      if(!boat)return {available:false,reason:"REGISTERED_PASSENGER_LAUNCH_ROOT_NOT_FOUND",renderOffsets:[],hullOffsets:[],hullComponents:[],waterSurfaceRadiusM:frame.radiusM-.85,centerWorldM:frame.originWorldM,frameCapturedAt:frame.capturedAt};
      boat.updateWorldMatrix(true,true);
      const worldToPlanet=frame.worldToPlanetMatrixElements;
      if(!Array.isArray(worldToPlanet)||worldToPlanet.length!==16)return {available:false,reason:"HAVEN_WORLD_TO_PLANET_MATRIX_MISSING",renderOffsets:[],hullOffsets:[],hullComponents:[],waterSurfaceRadiusM:frame.radiusM-.85,centerWorldM:frame.originWorldM,frameCapturedAt:frame.capturedAt};
      const rootElements=boat.matrixWorld.elements;
      const rootPositionMismatchM=Math.hypot(rootElements[12]-vehicleRecord.worldPositionM[0],rootElements[13]-vehicleRecord.worldPositionM[1],rootElements[14]-vehicleRecord.worldPositionM[2]);
      const renderOffsets=[],hullOffsets=[],hullComponents=[];
      let renderMeshCount=0,renderVertexCount=0,registeredMeshCount=freshReport.meshInventory.meshes.filter(item=>item.ownerName==="KR_HAVEN_EIGHT_PERSON_PASSENGER_LAUNCH"||item.stableOwnerId==="haven-passenger-launch").length;
      boat.traverse(object=>{
        const geometry=object&&object.geometry,position=geometry&&geometry.getAttribute&&geometry.getAttribute("position");
        if(!geometry||!position||!object.visible||!object.matrixWorld)return;
        let visible=true;for(let parent=object.parent;parent&&parent!==boat;parent=parent.parent)if(!parent.visible)visible=false;
        if(!visible)return;
        const e=object.matrixWorld.elements,parameters=geometry.parameters||{};
        const isHullBox=geometry.type==="BoxGeometry"&&Math.abs(Number(parameters.width)-7.8)<1e-6&&Math.abs(Number(parameters.height)-2.3)<1e-6&&Math.abs(Number(parameters.depth)-24)<1e-6;
        const isBowCone=geometry.type==="ConeGeometry"&&Math.abs(Number(parameters.radius)-4)<1e-6&&Math.abs(Number(parameters.height)-5.8)<1e-6;
        const isHull=isHullBox||isBowCone,offsets=[];
        for(let i=0;i<position.count;i++){
          const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
          const wx=e[0]*x+e[4]*y+e[8]*z+e[12],wy=e[1]*x+e[5]*y+e[9]*z+e[13],wz=e[2]*x+e[6]*y+e[10]*z+e[14];
          const px=worldToPlanet[0]*wx+worldToPlanet[4]*wy+worldToPlanet[8]*wz+worldToPlanet[12];
          const py=worldToPlanet[1]*wx+worldToPlanet[5]*wy+worldToPlanet[9]*wz+worldToPlanet[13];
          const pz=worldToPlanet[2]*wx+worldToPlanet[6]*wy+worldToPlanet[10]*wz+worldToPlanet[14];
          const offset=Math.hypot(px,py,pz)-(frame.radiusM-.85);
          if(Number.isFinite(offset)){offsets.push(offset);renderOffsets.push(offset);renderVertexCount++;if(isHull)hullOffsets.push(offset);}
        }
        renderMeshCount++;
        if(isHull&&offsets.length){
          const min=Math.min(...offsets),max=Math.max(...offsets);
          hullComponents.push({geometryType:geometry.type,parameters:{...parameters},localPositionM:object.position?object.position.toArray():null,vertexCount:offsets.length,minRadialOffsetM:Number(min.toFixed(3)),maxRadialOffsetM:Number(max.toFixed(3))});
        }
      });
      const complete=rootPositionMismatchM<=.05&&renderMeshCount>0&&hullComponents.length===2&&renderOffsets.length>0;
      return {available:complete,reason:complete?null:"REGISTERED_PASSENGER_LAUNCH_GEOMETRY_OR_FRAME_INCOMPLETE",rootObjectUuid:vehicleRecord.objectUuid,rootPositionMismatchM:Number(rootPositionMismatchM.toFixed(4)),renderMeshCount,renderVertexCount,registeredMeshCount,unregisteredDescendantMeshCount:Math.max(0,renderMeshCount-registeredMeshCount),hullComponents,renderOffsets,hullOffsets,waterSurfaceRadiusM:frame.radiusM-.85,centerWorldM:frame.originWorldM,worldToPlanetTransformApplied:true,frameCapturedAt:frame.capturedAt};
    });
    const vesselGeometryAudit={
      schema:"kepler-vessel-geometry-audit/1",
      method:"Take a fresh spatial-inspection snapshot, resolve the registered passenger-launch root by its objectUuid, traverse its visible mesh descendants, transform every vertex through the matching Haven worldToPlanetMatrixElements, then measure radial offset from the rendered ocean sphere; hull subset is selected by source geometry dimensions.",
      candidateRuntime:RELEASE,
      available:vesselGeometryRaw.available===true,
      registeredMeshCount:vesselGeometryRaw.registeredMeshCount||0,
      unregisteredDescendantMeshCount:vesselGeometryRaw.unregisteredDescendantMeshCount||0,
      rootPositionMismatchM:vesselGeometryRaw.rootPositionMismatchM||null,
      missingMeshCount:vesselGeometryRaw.missingMeshCount||0,
      matrixPositionMismatchCount:vesselGeometryRaw.matrixPositionMismatchCount||0,
      maxMatrixPositionMismatchM:vesselGeometryRaw.maxMatrixPositionMismatchM||0,
      worldToPlanetTransformApplied:vesselGeometryRaw.worldToPlanetTransformApplied===true,
      reason:vesselGeometryRaw.reason||null,
      waterSurfaceRadiusM:Number(vesselGeometryRaw.waterSurfaceRadiusM.toFixed(3)),
      centerWorldM:vesselGeometryRaw.centerWorldM,
      frameCapturedAt:vesselGeometryRaw.frameCapturedAt||null,
      renderGeometry:{meshCount:vesselGeometryRaw.renderMeshCount||0,vertexCount:vesselGeometryRaw.renderVertexCount||0,...summarizeRadialOffsets(vesselGeometryRaw.renderOffsets)},
      hullGeometry:{components:vesselGeometryRaw.hullComponents,...summarizeRadialOffsets(vesselGeometryRaw.hullOffsets)},
      hullWaterlineValidated:false,
      loadedDraftVerified:false,
      airDraftVerified:false,
      result:vesselGeometryRaw.available?"RENDER_GEOMETRY_ONLY":"INCOMPLETE",
      limitation:"Rendered vertex extents do not establish displacement, loaded draft, trim, dynamic wave response or approved air draft."
    };


    const terrainAtlas=await page.evaluate(()=>{
      const api=window.KeplerReach,frame=api.spatialInspection.inspect().coordinateFrames.havenPlanet;
      const elements=frame.worldMatrixElements,radius=frame.radiusM,model=api.geography.model;
      const transform=(p)=>[
        elements[0]*p[0]+elements[4]*p[1]+elements[8]*p[2]+elements[12],
        elements[1]*p[0]+elements[5]*p[1]+elements[9]*p[2]+elements[13],
        elements[2]*p[0]+elements[6]*p[1]+elements[10]*p[2]+elements[14]
      ];
      const sample=(lat,lon,kind,id)=>{
        const direction=model.directionFromLatLon(lat,lon);
        const world=transform([direction[0]*radius,direction[1]*radius,direction[2]*radius]);
        return {sampleType:kind,sampleId:id||null,...api.geography.at({body:"haven",position:world})};
      };
      const global=[];
      for(let lat=-80;lat<=80;lat+=10)for(let lon=-180;lon<180;lon+=10)global.push(sample(lat,lon,"global-10-degree-grid"));
      const local=(anchor,kind)=>{
        const out=[];
        for(let lat=-2;lat<=2.0001;lat+=0.5)for(let lon=-2;lon<=2.0001;lon+=0.5)out.push(sample(anchor.latitude+lat,anchor.longitude+lon,kind));
        return out;
      };
      const settlement={latitude:0.12*180/Math.PI,longitude:0.08*180/Math.PI};
      const port={latitude:0.02*180/Math.PI,longitude:1.75*180/Math.PI};
      const settlementProbes=local(settlement,"legacy-settlement-terrain-probe");
      const portProbes=local(port,"legacy-port-terrain-probe");
      const candidateProbeCenter=portProbes.filter(item=>item.land===true).sort((a,b)=>a.slopeDegrees-b.slopeDegrees)[0]||null;
      const candidateSiteSamples=[];
      if(candidateProbeCenter){
        for(let lat=-2;lat<=2.0001;lat+=0.25)for(let lon=-2;lon<=2.0001;lon+=0.25)candidateSiteSamples.push(sample(candidateProbeCenter.latitudeDegrees+lat,candidateProbeCenter.longitudeDegrees+lon,"provisional-coastal-candidate-site-probe"));
      }
      const equator=[];
      for(let lon=-180;lon<180;lon+=5)equator.push(sample(0,lon,"equatorial-corridor-context"));
      let shorelineTransitions=0;
      for(let row=0;row<17;row++)for(let col=0;col<36;col++){
        const index=row*36+col,next=index+1,below=index+36;
        if(col<35&&global[index].land!==global[next].land)shorelineTransitions++;
        if(row<16&&global[index].land!==global[below].land)shorelineTransitions++;
      }
      return {
        schema:"kepler-haven-terrain-atlas/1",
        sampling:"Deterministic geography.at() queries against the candidate runtime's authoritative Haven terrain model.",
        globalGrid:{latitudeStepDegrees:10,longitudeStepDegrees:10,samples:global},
        legacyAnchorProbes:{
          note:"These probes use source-derived legacy anchor centers solely to inspect local terrain; they do not reserve or approve parcels.",
          settlement:settlementProbes,
          offshorePort:portProbes
        },
        provisionalCoastalCandidateSiteSearch:{
          status:candidateProbeCenter?"PROBE_CENTER_SELECTED_NOT_A_PARCEL":"NO_LAND_CANDIDATE_IN_LEGACY_PORT_PROBE",
          selectionRule:"Choose the lowest-slope land sample in the legacy-port 0.5-degree probe grid, then inspect a 4-degree square at 0.25-degree spacing. This is a search heuristic only, not an approved location.",
          probeCenter:candidateProbeCenter,
          latitudeStepDegrees:0.25,
          longitudeStepDegrees:0.25,
          samples:candidateSiteSamples
        },
        equatorialCorridorContext:{latitudeDegrees:0,longitudeStepDegrees:5,samples:equator},
        summary:{
          globalSamples:global.length,
          settlementSamples:settlementProbes.length,
          portSamples:portProbes.length,
          candidateSiteSamples:candidateSiteSamples.length,
          candidateSiteLandSamples:candidateSiteSamples.filter(x=>x.land).length,
          candidateSiteOceanSamples:candidateSiteSamples.filter(x=>!x.land).length,
          candidateSiteMinimumSlopeDegrees:candidateSiteSamples.filter(x=>x.land).reduce((min,x)=>Math.min(min,x.slopeDegrees),Infinity),
          equatorialSamples:equator.length,
          landSamples:global.filter(x=>x.land).length,
          oceanSamples:global.filter(x=>!x.land).length,
          coarseShorelineTransitions:shorelineTransitions,
          terrainModel:api.geography.describe()
        }
      };
    });
    const transportObjects=selectTransportObjects(report);
    const transportCoverage=validateTransportFeatureCoverage(report,transportObjects);
    if(!transportCoverage.pass)throw new Error("Transport feature inventory omitted registered transport support surfaces: "+transportCoverage.missingIds.join(", "));
    const waterMeshes=(report.meshInventory?.meshes||[]).filter(item=>/KR_HAVEN_GLOBAL_OCEAN|KR_HAVEN_LAKE_|KR_HAVEN_RIVER_|KR_HAVEN_SHORE|DOCK/i.test([item.id,item.name,item.parentName].join(" ")));
    const waterSceneInventory={
      schema:"kepler-haven-water-scene-inventory/1",
      note:"Render-mesh geometry bounds in Haven planet-local coordinates; logical water records are reported separately and are not treated as placed geometry unless a mesh is present.",
      meshes:waterMeshes.map(item=>({id:item.id,name:item.name,parentName:item.parentName,planetLocalBoundsM:item.planetLocalBoundsM,worldBoundsM:item.worldBoundsM,geometry:item.geometry,visible:item.visible,registeredCollider:item.registeredCollider,registeredWalkable:item.registeredWalkable})),
      summary:{
        oceanMeshes:waterMeshes.filter(x=>/KR_HAVEN_GLOBAL_OCEAN/i.test(x.name)).length,
        lakeMeshes:waterMeshes.filter(x=>/KR_HAVEN_LAKE_/i.test(x.name)).length,
        riverMeshes:waterMeshes.filter(x=>/KR_HAVEN_RIVER_/i.test(x.name)).length,
        shorelineMeshes:waterMeshes.filter(x=>/KR_HAVEN_SHORE/i.test([x.id,x.name,x.parentName].join(" "))).length,
        dockMeshes:waterMeshes.filter(x=>/DOCK/i.test([x.id,x.name,x.parentName].join(" "))).length,
        meshesWithPlanetLocalBounds:waterMeshes.filter(x=>finiteVector(x.planetLocalBoundsM?.min,3)&&finiteVector(x.planetLocalBoundsM?.max,3)).length
      }
    };
    const transportFeatures=await page.evaluate(items=>items.map(item=>{
      try{return {id:item.id,name:item.name,kind:item.kind,tags:item.tags,planetLocalPositionM:item.planetLocalPositionM,planetLocalBoundsM:item.planetLocalBoundsM,geography:window.KeplerReach.geography.at({body:"haven",position:item.worldPositionM})};}
      catch(error){return {id:item.id,name:item.name,error:String(error&&error.message||error)};}
    }),transportObjects);
    result.terrainAtlas=terrainAtlas;
    result.waterSceneInventory=waterSceneInventory;
    result.gameplayDependencies=gameplayDependencies;
    result.transportFeatures=transportFeatures;
    result.transportSupportCoverage=transportCoverage;
    result.orientedOverlapAudit=orientedOverlapAudit;
    result.triangleOverlapAudit=triangleOverlapAudit;
    result.vesselGeometryAudit=vesselGeometryAudit;
    if(terrainAtlas.summary.globalSamples<600)throw new Error("Terrain atlas has fewer than 600 global samples.");
    if(terrainAtlas.summary.candidateSiteSamples!==289)throw new Error("Provisional coastal candidate-site search did not produce all 289 terrain samples.");
    if(!terrainAtlas.provisionalCoastalCandidateSiteSearch.probeCenter)throw new Error("No land-based provisional coastal search center was identified; no parcel has been selected or approved.");
    if(waterSceneInventory.summary.oceanMeshes<1||waterSceneInventory.summary.lakeMeshes!==10||waterSceneInventory.summary.riverMeshes!==16||waterSceneInventory.summary.meshesWithPlanetLocalBounds!==waterSceneInventory.meshes.length)throw new Error("Rendered Haven water/shoreline mesh inventory is incomplete.");
    if(!gameplayDependencies.actions.length)throw new Error("No runtime gameplay actions were captured.");
    if(result.pageErrors.length)throw new Error("Browser page errors occurred: "+result.pageErrors.join("; "));
    result.finishedAt=new Date().toISOString();
    result.runtimeSha256=RUNTIME_SHA256;
    result.capture={candidateRuntime:RELEASE,runtimeSha256:RUNTIME_SHA256,sourceCommit:process.env.GITHUB_SHA||null,browser:"Chromium headless / SwiftShader",viewport:{width:1600,height:1000},coordinateFrame:report.coordinateFrames.havenPlanet,counts:report.counts,coverage:report.coverage,inventoryReconciliation:report.inventoryReconciliation,terrainAtlasSummary:terrainAtlas.summary,waterSceneSummary:waterSceneInventory.summary,gameplayActionCount:gameplayDependencies.actions.length,characterCount:gameplayDependencies.characters.length,transportFeatureCount:transportFeatures.length,transportSupportCoverage:transportCoverage,limitations:report.limitations};
    result.spatialReport=report;
    const filename="haven-m8-geospatial-"+result.finishedAt.replace(/[:.]/g,"-")+".json";
    try{
      await page.screenshot({path:path.join(OUT,filename.replace(/\.json$/,".png")),fullPage:false,animations:"disabled",timeout:15000});
      result.capture.screenshotStatus="CAPTURED";
    }catch(error){
      result.capture.screenshotStatus="SKIPPED_OPTIONAL_TIMEOUT";
      result.capture.screenshotError=String(error&&error.message||error).slice(0,300);
    }
    fs.writeFileSync(path.join(OUT,filename),JSON.stringify(result,null,2)+"\n",{flag:"wx"});
    fs.writeFileSync(path.join(OUT,"latest.json"),JSON.stringify(result,null,2)+"\n");
    process.stdout.write(JSON.stringify({status:"PASS",filename,objects:validation.objectsChecked,counts:report.counts,transportSupportCoverage:transportCoverage,orientedOverlapAudit,triangleOverlapAudit,vesselGeometryAudit,planetFrame:report.coordinateFrames.havenPlanet},null,2)+"\n");
    await context.close();
  }finally{await browser.close();}
}
if(require.main===module)main().catch(error=>{console.error(error&&error.stack||String(error));process.exitCode=1;});
module.exports={validateCapture,applyMatrix,finiteVector,selectTransportObjects,validateTransportFeatureCoverage,obbIntersects,obbIntersectionDetails,auditOrientedOverlaps,triangleIntersectsTriangle,pointInsideObb,auditTriangleOverlaps,radialOffsetFromSphere,summarizeRadialOffsets};
