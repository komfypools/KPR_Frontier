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
function storageState(){
  const encoded=process.env.SPACETOOL_STORAGE_STATE_B64;
  if(!encoded)return undefined;
  const value=JSON.parse(Buffer.from(encoded,"base64").toString("utf8"));
  if(!value||!Array.isArray(value.cookies)||!Array.isArray(value.origins))throw new Error("Invalid Playwright storage state.");
  return value;
}
function finiteVector(v,n){return Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);}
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
    result.permission=await acceptCyTubeScriptPermission(page);
    await page.waitForFunction(()=>!!(window.KeplerReach&&window.KeplerReach.spatialInspection),undefined,{timeout:120000});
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
    if(result.pageErrors.length)throw new Error("Browser page errors occurred: "+result.pageErrors.join("; "));
    result.finishedAt=new Date().toISOString();
    result.capture={candidateRuntime:RELEASE,sourceCommit:process.env.GITHUB_SHA||null,browser:"Chromium headless / SwiftShader",viewport:{width:1600,height:1000},coordinateFrame:report.coordinateFrames.havenPlanet,counts:report.counts,coverage:report.coverage,inventoryReconciliation:report.inventoryReconciliation,limitations:report.limitations};
    result.spatialReport=report;
    const filename="haven-m8-geospatial-"+result.finishedAt.replace(/[:.]/g,"-")+".json";
    fs.writeFileSync(path.join(OUT,filename),JSON.stringify(result,null,2)+"\n",{flag:"wx"});
    fs.writeFileSync(path.join(OUT,"latest.json"),JSON.stringify(result,null,2)+"\n");
    await page.screenshot({path:path.join(OUT,filename.replace(/\.json$/,".png")),fullPage:false,animations:"disabled"});
    process.stdout.write(JSON.stringify({status:"PASS",filename,objects:validation.objectsChecked,counts:report.counts,planetFrame:report.coordinateFrames.havenPlanet},null,2)+"\n");
    await context.close();
  }finally{await browser.close();}
}
if(require.main===module)main().catch(error=>{console.error(error&&error.stack||String(error));process.exitCode=1;});
module.exports={validateCapture,applyMatrix,finiteVector};
