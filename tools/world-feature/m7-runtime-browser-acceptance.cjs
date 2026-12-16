#!/usr/bin/env node
"use strict";
const fs=require("node:fs"),path=require("node:path");
const {acceptCyTubeScriptPermission,validateTargetUrl}=require("../spacetool/capture-runner.cjs");
const ROOT=path.resolve(__dirname,"../.."),RELEASE="0.6.195";
const TARGET=validateTargetUrl(process.env.SPACETOOL_TARGET_URL||"https://cytu.be/r/Kepler-Frontier");
const OUT=path.join(ROOT,"artifacts","m7-runtime-acceptance");
function storageState(){const b=process.env.SPACETOOL_STORAGE_STATE_B64;if(!b)return undefined;const s=JSON.parse(Buffer.from(b,"base64").toString("utf8"));if(!Array.isArray(s.cookies)||!Array.isArray(s.origins))throw Error("Invalid Playwright storage state.");return s;}
async function clickText(page,text){for(const l of [page.getByRole("link",{name:text,exact:true}),page.getByRole("button",{name:text,exact:true}),page.getByText(text,{exact:true})])if(await l.first().isVisible().catch(()=>false)){await l.first().click();await page.waitForTimeout(500);return true;}return false;}
async function login(page){
 if(await page.evaluate(()=>/\blog ?out\b/i.test(document.body?.innerText||"")))return {authenticated:true,method:"existing-session"};
 const u=process.env.CYTUBE_USERNAME,p=process.env.CYTUBE_PASSWORD;if(!u||!p)return {authenticated:false,method:"no-secrets"};
 const account=await clickText(page,"Account");if(account)await clickText(page,"Login");
 const us=[page.locator('input[name="username"]'),page.locator('input#username'),page.locator('input#login'),page.locator('input[autocomplete="username"]'),page.locator('input[type="text"]')];
 const ps=[page.locator('input[name="password"]'),page.locator('input#password'),page.locator('input[autocomplete="current-password"]'),page.locator('input[type="password"]')];
 let user=null,pass=null;for(const x of us)if(await x.first().isVisible().catch(()=>false)){user=x.first();break;}for(const x of ps)if(await x.first().isVisible().catch(()=>false)){pass=x.first();break;}
 if(!user||!pass)throw Error("CyTube login fields not found.");await user.fill(u);await pass.fill(p);
 const form=pass.locator("xpath=ancestor::form[1]");let submit=form.getByRole("button",{name:/^log ?in$/i}).first();if(!await submit.isVisible().catch(()=>false))submit=form.locator('button[type="submit"],input[type="submit"]').first();if(!await submit.isVisible().catch(()=>false))throw Error("CyTube login submit missing.");
 await submit.click();await page.waitForTimeout(2500);await page.goto(TARGET,{waitUntil:"domcontentloaded",timeout:120000});await page.waitForTimeout(5000);
 if(!await page.evaluate(name=>{const t=document.body?.innerText||"";return /\blog ?out\b/i.test(t)||t.toLowerCase().includes(name.toLowerCase());},u))throw Error("CyTube login not confirmed.");
 return {authenticated:true,method:"stored-GitHub-secrets"};
}
async function main(){
 fs.mkdirSync(OUT,{recursive:true});const pw=require("playwright"),browser=await pw.chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader"]});
 const result={schema:"kepler-m7-runtime-browser-acceptance/1",startedAt:new Date().toISOString(),runtimeExpected:RELEASE,pageErrors:[]};
 try{
  const context=await browser.newContext({...(storageState()?{storageState:storageState()}:{}),viewport:{width:1600,height:1000}}),page=await context.newPage();
  page.on("pageerror",e=>result.pageErrors.push(String(e?.message||e).slice(0,500)));
  const response=await page.goto(TARGET,{waitUntil:"domcontentloaded",timeout:120000});if(response&&response.status()>=400)throw Error("CyTube HTTP "+response.status());
  result.authentication=await login(page);result.permission=await acceptCyTubeScriptPermission(page);
  await page.waitForFunction(()=>!!window.KeplerReach,undefined,{timeout:15000}).catch(()=>{});
  await page.evaluate(()=>{if(window.KeplerReach?.destroy)window.KeplerReach.destroy();});
  const release=path.join(ROOT,"v-0-6-XXX","KEPLER-REACH_v"+RELEASE+".js");await page.addScriptTag({path:release});
  await page.waitForFunction(v=>window.KeplerReach?.version===v&&window.KeplerReach?.world?.features?.runtimePorts&&window.KeplerReach?.spatialInspection,RELEASE,{timeout:180000});
  await page.waitForFunction(()=>{try{const api=window.KeplerReach,session=api.live?.session?.snapshot?.();if(!session?.ready||session.runtimeRelease!==api.version)return false;const ports=api.world.features.runtimePorts(),diagnostics=ports.diagnostics();if(!diagnostics.sceneReady||!ports.scene||typeof ports.scene.add!=="function")return false;const report=api.spatialInspection.inspect();return !!report.coordinateFrames?.havenPlanet?.worldMatrixElements;}catch(_){return false;}},undefined,{timeout:180000});
  const modules=[
   ["tools/world-feature/runtime-bridge.cjs","createWorldFeatureRuntimeBridge","__m7Bridge"],
   ["tools/world-feature/runtime-resource-adapters.cjs","createWorldFeatureRuntimeResources, createAtomicWorldFeatureSwap","__m7Resources"],
   ["tools/world-feature/lifecycle-adapter.cjs","createWorldFeatureLifecycle","__m7Lifecycle"],
   ["tools/spatial/triangle-geometry-validator.cjs","validateMeshTriangleIntersection","__m7Triangle"]
  ];
  for(const [file,names,key] of modules){let s=fs.readFileSync(path.join(ROOT,file),"utf8");s=s.replace(/module\.exports\s*=\s*\{[^}]+\};/,"window."+key+" = { "+names+" };");if(!s.includes("window."+key))throw Error("Cannot expose "+file);await page.addScriptTag({content:s});}
  const acceptance=await page.evaluate(async()=>{
   const api=window.KeplerReach,ports=api.world.features.runtimePorts(),THREE=ports.THREE;
   function triangleMesh(points,name){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute("position",new THREE.Float32BufferAttribute(points,3));
    geometry.computeBoundingBox();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
    mesh.name=name;ports.scene.add(mesh);mesh.updateWorldMatrix(true,false);return mesh;
   }
   const crossingA=triangleMesh([0,0,0,2,0,0,0,2,0],"M7 Triangle Probe A");
   const crossingB=triangleMesh([.5,.5,-1,.5,.5,1,1.5,.5,0],"M7 Triangle Probe B");
   const separatedA=triangleMesh([0,0,0,2,0,0,0,2,0],"M7 Coplanar Separation A");
   const separatedB=triangleMesh([2,2,0,1,2,0,2,1,0],"M7 Coplanar Separation B");
   const triangleHit=window.__m7Triangle.validateMeshTriangleIntersection(THREE,crossingA,crossingB);
   const triangleMiss=window.__m7Triangle.validateMeshTriangleIntersection(THREE,separatedA,separatedB);
   for(const mesh of [crossingA,crossingB,separatedA,separatedB]){ports.scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();}
   if(triangleHit.status!=="intersecting"||triangleMiss.status!=="separated-triangles"||!triangleMiss.boundsOverlap||triangleHit.trianglePairsTested<1||triangleMiss.trianglePairsTested<1)
    throw Error("Triangle-level geometry validator failed live Three.js intersection/separation probes: "+JSON.stringify({triangleHit,triangleMiss}));
   function collectRegisteredMeshes(roots){
    const found=[],seen=new Set();
    for(const root of roots||[]){
     const visit=object=>{
      if(object?.isMesh!==true||!object.geometry?.attributes?.position||seen.has(object.uuid))return;
      seen.add(object.uuid);found.push(object);
     };
     if(typeof root?.traverse==="function")root.traverse(visit);else visit(root);
    }
    return found;
   }
   function geometryTriangleCount(mesh){
    const geometry=mesh.geometry,available=geometry.index?geometry.index.count:geometry.attributes.position.count;
    const start=Math.max(0,geometry.drawRange?.start||0),count=Number.isFinite(geometry.drawRange?.count)?Math.min(available-start,geometry.drawRange.count):available-start;
    return Math.floor(Math.max(0,count)/3);
   }
   const worldBoundsCache=new WeakMap();
   function worldBounds(mesh){
    if(worldBoundsCache.has(mesh))return worldBoundsCache.get(mesh);
    mesh.updateWorldMatrix(true,false);
    const geometry=mesh.geometry;if(!geometry.boundingBox)geometry.computeBoundingBox();
    let result;
    if(mesh.isInstancedMesh!==true)result=geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
    else{
     result=new THREE.Box3().makeEmpty();const instanceMatrix=new THREE.Matrix4();
     for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,instanceMatrix);
      result.union(geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld.clone().multiply(instanceMatrix)));
     }
    }
    worldBoundsCache.set(mesh,result);return result;
   }
   function auditRegisteredPairs(left,right,sameRegistry,label){
    const candidates=[],leftMeshes=collectRegisteredMeshes(left),leftUuids=new Set(leftMeshes.map(mesh=>mesh.uuid));
    const rightMeshes=sameRegistry?leftMeshes:collectRegisteredMeshes(right).filter(mesh=>!leftUuids.has(mesh.uuid));
    let broadphasePairs=0,unsupportedPairs=0;
    for(let i=0;i<leftMeshes.length;i++)for(let j=sameRegistry?i+1:0;j<rightMeshes.length;j++){
     const a=leftMeshes[i],b=rightMeshes[j];if(a===b)continue;
     const trianglesA=geometryTriangleCount(a),trianglesB=geometryTriangleCount(b);
     if(!trianglesA||!trianglesB)continue;
     const boundsA=worldBounds(a),boundsB=worldBounds(b);if(!boundsA.intersectsBox(boundsB))continue;
     broadphasePairs++;
     const unsupported=a.isSkinnedMesh===true||b.isSkinnedMesh===true||
      (Array.isArray(a.morphTargetInfluences)&&a.morphTargetInfluences.some(v=>Number.isFinite(v)&&Math.abs(v)>1e-9))||
      (Array.isArray(b.morphTargetInfluences)&&b.morphTargetInfluences.some(v=>Number.isFinite(v)&&Math.abs(v)>1e-9));
     if(unsupported){unsupportedPairs++;continue;}
     const instancesA=a.isInstancedMesh===true?a.count:1,instancesB=b.isInstancedMesh===true?b.count:1;
     const estimatedWork=trianglesA*trianglesB*Math.max(1,instancesA)*Math.max(1,instancesB);
     if(trianglesA>256||trianglesB>256||estimatedWork>50000)continue;
     const ownerA=namedOwner(a),ownerB=namedOwner(b);
     candidates.push({a,b,trianglesA,trianglesB,estimatedWork,ownerA,ownerB,sameNamedOwner:!!ownerA&&ownerA===ownerB});
    }
    function namedOwner(mesh){for(let node=mesh;node;node=node.parent)if(String(node.name||"").trim())return String(node.name).trim();return null;}
    candidates.sort((a,b)=>a.estimatedWork-b.estimatedWork||String(a.a.uuid).localeCompare(String(b.a.uuid))||String(a.b.uuid).localeCompare(String(b.b.uuid)));
    const sameOwnerCandidates=candidates.filter(pair=>pair.sameNamedOwner),crossOwnerCandidates=candidates.filter(pair=>!pair.sameNamedOwner);
    const selected=[...crossOwnerCandidates.slice(0,4),...sameOwnerCandidates.slice(0,4)];
    if(selected.length<8){
     const used=new Set(selected);for(const pair of candidates){if(selected.length>=8)break;if(!used.has(pair)){selected.push(pair);used.add(pair);}}
    }
    const sample=selected.map(pair=>{
     const result=window.__m7Triangle.validateMeshTriangleIntersection(THREE,pair.a,pair.b,{maxTrianglePairTests:50000});
     const identity=mesh=>{
      const item=inventoryByUuid.get(mesh.uuid)||{},ancestorNames=[];
      for(let node=mesh;node&&ancestorNames.length<8;node=node.parent)if(String(node.name||"").trim())ancestorNames.push(String(node.name).trim());
      return{uuid:mesh.uuid,stableOwnerId:ownerByUuid.get(mesh.uuid)||null,ownerName:item.ownerName||ancestorNames[1]||ancestorNames[0]||null,meshName:item.name||mesh.name||null,parentName:item.parentName||mesh.parent?.name||null,ancestorNames,triangles:geometryTriangleCount(mesh)};
     };
     return{a:identity(pair.a),b:identity(pair.b),sameNamedOwner:pair.sameNamedOwner,ownerA:pair.ownerA,ownerB:pair.ownerB,estimatedWork:pair.estimatedWork,result};
    });
    return{label,leftMeshCount:leftMeshes.length,rightMeshCount:rightMeshes.length,broadphasePairs,eligiblePairCount:candidates.length,sameNamedOwnerCandidateCount:sameOwnerCandidates.length,crossNamedOwnerCandidateCount:crossOwnerCandidates.length,unsupportedPairs,sampledPairCount:sample.length,sample};
   }
   const liveInventory=api.spatialInspection.inspect().meshInventory?.meshes||[];
   const inventoryByUuid=new Map(liveInventory.map(item=>[item.uuid,item]));
   const ownerByUuid=new Map(liveInventory.map(item=>[item.uuid,item.stableOwnerId]));
   const registeredColliderAudit=auditRegisteredPairs(ports.solidColliders,null,true,"registered-collider/collider");
   const registeredSupportAudit=auditRegisteredPairs(ports.solidColliders,ports.walkableSurfaces,false,"registered-collider/walkable-support");
   const geometrySamples=[...registeredColliderAudit.sample,...registeredSupportAudit.sample];
   const geometrySampleResolved=geometrySamples.length>0&&geometrySamples.every(item=>!["inconclusive-limit"].includes(item.result.status));
   if(!geometrySampleResolved)throw Error("Registered Haven geometry sample was empty or inconclusive: "+JSON.stringify({registeredColliderAudit,registeredSupportAudit}));
   const bridge=window.__m7Bridge.createWorldFeatureRuntimeBridge({THREE,scene:ports.scene,registerPhysicalWorldEntity:ports.registerPhysicalWorldEntity,removeWorldEntity:ports.removeWorldEntity,registerWalkableSurface:ports.registerWalkableSurface,solidColliders:ports.solidColliders,walkableSurfaces:ports.walkableSurfaces,invalidateCollision:ports.invalidateCollision,actions:ports.actions});
   const storageKey="kepler-m7-acceptance-"+crypto.randomUUID(),browserIdentity=api.world.identity.create({storage:localStorage,storageKey});
   const identity={
    world:{get:id=>api.world.get(id),remove:id=>api.world.remove(id)},
    registerFeature:async input=>browserIdentity.register({spec:{bodyId:input.definition.bodyId,kind:input.definition.kind,authoredKey:input.authoredKey,template:input.template||"m7-runtime",parentId:input.definition.parentId},object:input.object,definition:input.definition,name:input.definition.name}),
    lookup:id=>browserIdentity.lookup(id),getReservation:id=>browserIdentity.getReservation(id),markRetired:id=>browserIdentity.retire(id),
    rollbackRegistration:async id=>{if(browserIdentity.lookup(id))throw Error("Cannot roll back an identity while its One World entity exists.");const raw=JSON.parse(localStorage.getItem(storageKey)||'{"schema":"kepler-world-identity-reservations/1","records":[]}');raw.records=raw.records.filter(x=>x.id!==String(id));localStorage.setItem(storageKey,JSON.stringify(raw));return true;}
   };
   const rootSpec={bodyId:"haven",kind:"body",authoredKey:"m7-runtime-root",template:"m7-runtime",parentId:null},rootId=await browserIdentity.deterministicId(rootSpec);
   const makeDefinition=(id,name,kind,parentId,pos,bounds)=>({schema:"kepler-world-feature/1",id,name,kind,version:1,parentId,bodyId:"haven",coordinateFrame:"body-local",units:"m",transform:{frame:"body-local",positionM:pos,rotationQuaternion:[0,0,0,1],scale:[1,1,1]},bounds:{frame:"body-local",aabb:bounds},physical:{collision:[],support:[],navigation:[],interactions:[]},lifecycle:{state:"defined",removalPolicy:"reject-if-children"}});
   const rootDef=makeDefinition(rootId,"M7 Acceptance Root","body",null,[0,0,0],{min:[-1,-1,-1],max:[1,1,1]});
   const worldEntitiesBefore = api.world.size;
   const frame=api.spatialInspection.inspect().coordinateFrames.havenPlanet,rootObject=new THREE.Group();rootObject.name="M7 Acceptance Root";rootObject.matrixAutoUpdate=false;rootObject.matrix.fromArray(frame.worldMatrixElements);rootObject.matrixWorldNeedsUpdate=true;ports.scene.add(rootObject);
   await browserIdentity.register({spec:rootSpec,object:rootObject,definition:rootDef,name:rootDef.name});
   const authoredKey="m7-disposable-platform",template="m7-runtime",spec={bodyId:"haven",kind:"platform",authoredKey,template,parentId:rootId},featureId=await browserIdentity.deterministicId(spec);
   const definition=makeDefinition(featureId,"M7 Disposable Platform","platform",rootId,[12,0,-8],{min:[-2,0,-2],max:[2,3,2]});
   const featureObject=new THREE.Group();featureObject.name=definition.name;featureObject.position.set(12,0,-8);rootObject.add(featureObject);
   const resources=window.__m7Resources.createWorldFeatureRuntimeResources({
    THREE,scene:ports.scene,world:bridge.world,physics:bridge.physics,colliders:bridge.colliders,navigation:bridge.navigation,interactions:bridge.interactions,
    createRenderObject(){const m=new THREE.Mesh(new THREE.BoxGeometry(4,.5,4),new THREE.MeshStandardMaterial({color:0x9a7748,roughness:.8}));m.name="M7 Platform Render";m.position.y=1.5;return m;},
    createCollider(){const m=new THREE.Mesh(new THREE.BoxGeometry(4,3,4),new THREE.MeshBasicMaterial({transparent:true,opacity:0}));m.name="M7 Platform Collider";m.position.y=1.5;return m;},
    createSupportSurface(){const m=new THREE.Mesh(new THREE.BoxGeometry(4,.1,4),new THREE.MeshBasicMaterial({transparent:true,opacity:0}));m.name="M7 Platform Support";return m;}
   });
   const lifecycle=window.__m7Lifecycle.createWorldFeatureLifecycle({identity,resources,swapResources:window.__m7Resources.createAtomicWorldFeatureSwap()});
   const baseline={colliders:ports.solidColliders.length,supports:ports.walkableSurfaces.length,worldEntities:worldEntitiesBefore};
   let active=false;
   try{
    const first=await lifecycle.construct({definition,object:featureObject,authoredKey,template,metadata:{actionSpec:{name:"m7.runtime.activate.r1",description:"Temporary M7 acceptance interaction",run:()=>({ok:true})}}});active=true;
    const survey=api.spatialInspection.inspect(),identified=survey.objects.find(x=>x.id===featureId),diag=bridge.diagnostics();
    const ownedMeshes=survey.meshInventory?.meshes?.filter(mesh=>mesh.stableOwnerId===featureId)||[];
    if(!survey.meshInventory?.available||!survey.meshInventory.inspectionCoverage?.complete)throw Error("Mesh-level inspection inventory is unavailable or incomplete: "+JSON.stringify(survey.meshInventory?.inspectionCoverage));
    const identityCoverage=survey.meshInventory.inspectionCoverage;
    if(identityCoverage.unresolvedMeshCount!==0||identityCoverage.stableOwnerCoverage!==1)throw Error("Surveyor scene identity milestone failed: "+JSON.stringify(identityCoverage));
    if(!ownedMeshes.length||ownedMeshes.some(mesh=>!mesh.boundsVerified||!mesh.worldBoundsM||!mesh.geometry?.triangles))throw Error("Disposable feature meshes lack stable owner identity, verified world bounds, or triangle metadata: "+JSON.stringify(ownedMeshes));
    const meshInspection={meshCount:ownedMeshes.length,meshes:ownedMeshes.map(mesh=>({name:mesh.name,stableOwnerId:mesh.stableOwnerId,identityResolution:mesh.identityResolution,worldBoundsM:mesh.worldBoundsM,geometry:mesh.geometry}))};
    if(first.state!=="active"||!api.world.get(featureId))throw Error("Feature not registered in One World.");
    if(!identified)throw Error("Surveyor failed to identify disposable feature.");
    if(!identified.planetLocalPositionM||Math.hypot(identified.planetLocalPositionM[0]-12,identified.planetLocalPositionM[1],identified.planetLocalPositionM[2]+8)>.05)throw Error("Surveyor body-local position mismatch: "+JSON.stringify(identified.planetLocalPositionM));
    if(diag.colliders.length!==1||diag.supports.length!==1||diag.navigation.length!==1||diag.interactions.length!==1)throw Error("Runtime resource registration incomplete: "+JSON.stringify(diag));
    if(ports.solidColliders.length!==baseline.colliders+1||ports.walkableSurfaces.length!==baseline.supports+1)throw Error("Authoritative collision/support registries not updated.");
    if(!api.actions.list(true).some(x=>x.name==="m7.runtime.activate.r1"))throw Error("Feature interaction action not registered.");
    const replace=await lifecycle.replace(featureId,{definition,object:featureObject,metadata:{actionSpec:{name:"m7.runtime.activate.r2",description:"Temporary M7 replacement interaction",run:()=>({ok:true})}}});
    const afterReplace=bridge.diagnostics();
    if(replace.state!=="active"||replace.revision!==2)throw Error("Feature replacement did not advance revision.");
    if(afterReplace.colliders.length!==1||afterReplace.supports.length!==1||afterReplace.navigation.length!==1||afterReplace.interactions.length!==1)throw Error("Replacement leaked runtime resources.");
    const surveyAfterReplace=api.spatialInspection.inspect();if(!surveyAfterReplace.objects.some(x=>x.id===featureId))throw Error("Surveyor lost feature after replacement.");
    const exported={schema:"kepler-m7-surveyor-export/1",exportedAt:new Date().toISOString(),runtime:api.version,feature:{id:featureId,name:definition.name,kind:definition.kind,bodyId:"haven",parentId:rootId,expectedPlanetLocalPositionM:[12,0,-8]},surveyorObject:identified,surveyorCoverage:survey.coverage,checks:{stableIdentity:true,oneWorldRegistration:true,surveyorIdentification:true,planetLocalPositionVerified:true,colliderRegistered:true,supportRegistered:true,navigationRegistered:true,interactionRegistered:true,deterministicReplacement:true,replacementNoResourceLeak:true,triangleLevelRegisteredGeometrySample:geometrySampleResolved},registeredGeometryAudit:{colliderCollider:registeredColliderAudit,colliderWalkableSupport:registeredSupportAudit,interpretation:"Sampled triangle-surface intersection outcomes only; intersections are observations, not automatically defects, and do not establish volume penetration."}};
    const retired=await lifecycle.retire(featureId);active=false;
    const afterRetire=bridge.diagnostics();
    const postRetirementMeshes=api.spatialInspection.inspect().meshInventory.meshes.filter(mesh=>mesh.stableOwnerId===featureId);
    if(postRetirementMeshes.length)throw Error("Retired feature meshes remain in scene inventory: "+JSON.stringify(postRetirementMeshes.map(mesh=>mesh.name)));
    if(retired.state!=="retired"||api.world.get(featureId))throw Error("Feature did not retire from One World.");
    if(browserIdentity.getReservation(featureId)?.status!=="retired")throw Error("Feature ID was not tombstoned.");
    if(afterRetire.colliders.length||afterRetire.supports.length||afterRetire.navigation.length||afterRetire.interactions.length)throw Error("Runtime bridge registry leaked resources.");
    if(ports.solidColliders.length!==baseline.colliders||ports.walkableSurfaces.length!==baseline.supports)throw Error("Collision/support arrays leaked resources.");
    if(api.actions.list(true).some(x=>/^m7\.runtime\.activate\./.test(x.name)))throw Error("Temporary feature action survived retirement.");
    if(!api.world.get(rootId))throw Error("Parent root was removed before its explicit retirement.");
    await browserIdentity.retire(rootId);
    if(api.world.get(rootId))throw Error("Disposable parent root remained after explicit retirement.");
    ports.scene.remove(rootObject);localStorage.removeItem(storageKey);
    if(api.world.size!==baseline.worldEntities)throw Error("One World entity count did not return to its pre-fixture baseline: "+JSON.stringify({before:baseline.worldEntities,after:api.world.size}));
    exported.checks.completeCleanup=true;exported.cleanup={worldEntitiesBefore:baseline.worldEntities,worldEntitiesAfter:api.world.size,collidersBefore:baseline.colliders,collidersAfter:ports.solidColliders.length,supportsBefore:baseline.supports,supportsAfter:ports.walkableSurfaces.length,bridgeDiagnostics:afterRetire};
    exported.checks.meshLevelInspection=true;exported.meshInspection=meshInspection;exported.checks.meshInventoryCleanup=true;
    exported.checks.triangleLevelGeometryValidation=true;exported.triangleGeometryValidation={intersectingPair:triangleHit,nonIntersectingAabbOverlapPair:triangleMiss,method:"world-transformed BufferGeometry triangles; segment/triangle plane intersection with coplanar 2D separating-axis test; mesh AABB broad phase"};
    return exported;
   }catch(error){
    try{if(active)await lifecycle.retire(featureId);}catch(e){error.cleanupError=String(e.message||e);}
    try{if(api.world.get(rootId))await browserIdentity.retire(rootId);}catch(e){error.rootCleanupError=String(e.message||e);}
    try{if(rootObject.parent)rootObject.parent.remove(rootObject);}catch(_){}
    try{localStorage.removeItem(storageKey);}catch(_){}
    throw error;
   }
  });
  result.runtimeLoaded=RELEASE;result.acceptance=acceptance;if(result.pageErrors.length)throw Error("Browser page errors: "+result.pageErrors.join("; "));
  result.finishedAt=new Date().toISOString();const file=path.join(OUT,"m7-runtime-acceptance-"+result.finishedAt.replace(/[:.]/g,"-")+".json");
  fs.writeFileSync(file,JSON.stringify(result,null,2)+"\n",{flag:"wx"});fs.writeFileSync(path.join(OUT,"latest.json"),JSON.stringify(result,null,2)+"\n");
  await page.screenshot({path:path.join(OUT,"m7-runtime-acceptance.png"),fullPage:false,animations:"disabled"});
  process.stdout.write(JSON.stringify({status:"PASS",file,checks:acceptance.checks,cleanup:acceptance.cleanup},null,2)+"\n");await context.close();
 }finally{await browser.close();}
}
if(require.main===module)main().catch(e=>{console.error(e&&e.stack||String(e));process.exitCode=1;});
