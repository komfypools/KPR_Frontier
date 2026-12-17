#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { acceptCyTubeScriptPermission, validateTargetUrl } = require("../spacetool/capture-runner.cjs");
const { deterministicFeatureId } = require("./identity-adapter.cjs");
const { validateCatalog: validateNodeFeatureCatalog } = require("./semantic-validator.cjs");
const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "artifacts", "m3-browser-acceptance");
const PACKAGE = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const RELEASE = process.env.KEPLER_RELEASE_UNDER_TEST || PACKAGE.version;
const RELEASE_FILE = "KEPLER-REACH_v" + RELEASE + ".js";
const RELEASE_PATH = path.join(ROOT, "v-0-6-XXX", RELEASE_FILE);
if (!fs.existsSync(RELEASE_PATH)) throw new Error("Current package release file is missing: " + RELEASE_PATH);
const TARGET = validateTargetUrl(process.env.M3_TARGET_URL || "https://cytu.be/r/Kepler-Frontier");
function storageState() {
  const encoded = process.env.M3_STORAGE_STATE_B64;
  if (!encoded) return undefined;
  const state = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  if (!state || !Array.isArray(state.cookies) || !Array.isArray(state.origins)) throw new Error("Invalid Playwright storage state.");
  return state;
}
async function authenticateCyTube(page) {
  const username=process.env.CYTUBE_USERNAME,password=process.env.CYTUBE_PASSWORD;
  if(!username||!password)throw new Error("Authenticated live CyTube acceptance requires CYTUBE_USERNAME and CYTUBE_PASSWORD secrets.");
  const already=await page.locator("#logout").isVisible().catch(()=>false);
  if(already)return {attempted:false,authenticated:true,method:"existing authenticated browser session"};
  const clickExact=async text=>{
    const candidates=[page.getByRole("link",{name:text,exact:true}),page.getByRole("button",{name:text,exact:true}),page.getByText(text,{exact:true})];
    for(const locator of candidates){if(await locator.first().isVisible().catch(()=>false)){await locator.first().click();await page.waitForTimeout(500);return true;}}
    return false;
  };
  await clickExact("Account");
  await clickExact("Login");
  const visible=locator=>locator.first().isVisible().catch(()=>false);
  const userCandidates=[page.locator('input[name="username"]'),page.locator('input[name="login"]'),page.locator("input#login"),page.locator("input#username"),page.locator('input[autocomplete="username"]'),page.locator('input[type="text"]')];
  const passCandidates=[page.locator('input[name="password"]'),page.locator("#password"),page.locator('input[autocomplete="current-password"]'),page.locator('input[type="password"]')];
  let user=null,pass=null;
  for(const candidate of userCandidates){if(await visible(candidate)){user=candidate.first();break;}}
  for(const candidate of passCandidates){if(await visible(candidate)){pass=candidate.first();break;}}
  if(!user||!pass)throw new Error("CyTube login form did not expose the expected username and password fields.");
  await user.fill(username);await pass.fill(password);
  const form=pass.locator("xpath=ancestor::form[1]");
  let submit=form.getByRole("button",{name:/^log ?in$/i}).first();
  if(!(await submit.isVisible().catch(()=>false)))submit=form.locator('button[type="submit"],input[type="submit"]').first();
  if(!(await submit.isVisible().catch(()=>false)))submit=page.getByRole("button",{name:/^log ?in$/i}).first();
  if(!(await submit.isVisible().catch(()=>false)))throw new Error("CyTube login submit control was not found.");
  await submit.click();await page.waitForTimeout(2500);
  await page.goto(TARGET,{waitUntil:"domcontentloaded",timeout:120000});await page.waitForTimeout(5000);
  const authenticated=await page.locator("#logout").isVisible().catch(()=>false);
  if(!authenticated)throw new Error("CyTube did not confirm the authenticated session after login.");
  return {attempted:true,authenticated:true,method:"GitHub Actions credential login"};
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { chromium } = require("playwright");
  const sourcePath=process.env.KEPLER_SOURCE_PATH||("v-0-6-XXX/"+RELEASE_FILE);
  const sourceCommit=process.env.KEPLER_SOURCE_COMMIT||null;
  const sourceBlobSha=process.env.KEPLER_SOURCE_BLOB_SHA||null;
  const source={repository:"https://github.com/komfypools/KPR_Frontier",release:RELEASE,path:sourcePath,commitSha:sourceCommit,blobSha:sourceBlobSha,
    sourceUrl:sourceCommit?"https://github.com/komfypools/KPR_Frontier/blob/"+sourceCommit+"/"+sourcePath:"https://github.com/komfypools/KPR_Frontier/blob/main/"+sourcePath};
  const report = { schema: "kepler-m3-browser-runtime-acceptance/1", startedAt: new Date().toISOString(), expectedRelease: RELEASE, source, targetOrigin: new URL(TARGET).origin, checks: {}, pageErrors: [], cleanup: { attempted: false, removed: [], remaining: [] } };
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader"] });
  let page;
  let fixtureIds = [];
  try {
    const context = await browser.newContext({ ...(storageState() ? { storageState: storageState() } : {}), viewport: { width: 1440, height: 1000 } });
    page = await context.newPage();
    report.consoleErrors = [];
    page.on("pageerror", error => report.pageErrors.push(String(error && error.message || error).slice(0, 500)));
    page.on("console", message => {
      if (message.type() === "error" && report.consoleErrors.length < 40) report.consoleErrors.push(message.text().slice(0, 500));
    });
    const response = await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 120000 });
    if (response && response.status() >= 400) throw new Error("CyTube returned HTTP " + response.status());
    report.authentication = await authenticateCyTube(page);
    report.permission = await acceptCyTubeScriptPermission(page);
    await page.waitForFunction(() => !!window.KeplerReach, undefined, { timeout: 120000 }).catch(() => {});
    const loadedVersion = await page.evaluate(() => window.KeplerReach && window.KeplerReach.version || null);
    const acceptanceApiReady = await page.evaluate(() => !!(window.KeplerReach && window.KeplerReach.world &&
      typeof window.KeplerReach.world.acceptanceCheck === "function" && window.KeplerReach.geography &&
      typeof window.KeplerReach.geography.tangentFrame === "function" && window.KeplerReach.world.identity &&
      typeof window.KeplerReach.world.identity.create === "function"));
    report.runtimeInjection = { required: true, replacedVersion: loadedVersion, source: "checked-out canonical " + RELEASE_FILE };
    await page.evaluate(() => { if (window.KeplerReach && typeof window.KeplerReach.destroy === "function") window.KeplerReach.destroy(); });
    await page.evaluate(() => {
      const records = [];
      const nativeAdd = window.addEventListener;
      const nativeRemove = window.removeEventListener;
      window.addEventListener = function(type, listener, options) {
        if (type === "resize" || type === "orientationchange") records.push({ type, listener, name: listener && listener.name || "", removed: false });
        return nativeAdd.call(this, type, listener, options);
      };
      window.removeEventListener = function(type, listener, options) {
        const record = records.findLast(item => item.type === type && item.listener === listener && !item.removed);
        if (record) record.removed = true;
        return nativeRemove.call(this, type, listener, options);
      };
      window.__KR_M4_TEARDOWN_PROBE__ = {
        records,
        restore() { window.addEventListener = nativeAdd; window.removeEventListener = nativeRemove; }
      };
      const nativeRaf = window.requestAnimationFrame.bind(window);
      const rafProbe = { scheduled: 0, callbacks: 0, lastTimestamp: null };
      window.requestAnimationFrame = callback => {
        rafProbe.scheduled++;
        return nativeRaf(timestamp => {
          rafProbe.callbacks++;
          rafProbe.lastTimestamp = timestamp;
          callback(timestamp);
        });
      };
      window.__KR_BROWSER_RAF_PROBE__ = rafProbe;
    });
    await page.addScriptTag({ path: RELEASE_PATH });

    await page.waitForFunction(expected => {
      const api = window.KeplerReach;
      return !!(api && api.version === expected && api.world &&
        typeof api.world.register === "function" && typeof api.world.get === "function" &&
        typeof api.world.remove === "function" && api.geography && api.geography.model &&
        typeof api.geography.model.directionFromLatLon === "function" && api.world.identity &&
        typeof api.world.identity.create === "function");
    }, RELEASE, { timeout: 180000 });

    await page.waitForFunction(() => {
      const live=window.KeplerReach&&window.KeplerReach.live&&window.KeplerReach.live.session;
      return !!(live&&typeof live.snapshot==="function"&&live.snapshot().ready);
    }, undefined, { timeout: 120000 }).catch(() => {});
    report.checks.runtimeReady = await page.evaluate(() => {
      const live=window.KeplerReach&&window.KeplerReach.live&&window.KeplerReach.live.session;
      const liveSession=live&&typeof live.snapshot==="function"?live.snapshot():null;
      return {
        pass: !!(liveSession&&liveSession.ready),
        version: window.KeplerReach.version,
        worldSizeBefore: window.KeplerReach.world.size,
        publicRemove: typeof window.KeplerReach.world.remove,
        liveSession
      };
    });
    if (!report.checks.runtimeReady.pass) throw new Error("Runtime API exists but the live game session is not ready.");

    report.checks.threeObjectTransformHierarchy = await page.evaluate(() => window.KeplerReach.world.acceptanceCheck());
    if (!report.checks.threeObjectTransformHierarchy.pass) throw new Error("Disposable Three.js nested transform acceptance failed.");

    report.checks.geographicAxes = await page.evaluate(() => {
      const model = window.KeplerReach.geography.model;
      const east = model.directionFromLatLon(0, 90);
      const origin = model.directionFromLatLon(0, 0);
      const roundTrip = model.latLonFromDirection(model.directionFromLatLon(37.25, -122.5));
      const close = (a, b) => Math.abs(a - b) < 1e-9;
      return { pass: close(east[0], 0) && close(east[1], 0) && close(east[2], 1) &&
        close(origin[0], 1) && close(origin[1], 0) && close(origin[2], 0) &&
        close(roundTrip.latitudeDegrees, 37.25) && close(roundTrip.longitudeDegrees, -122.5),
        eastAtPrimeMeridian: east, primeMeridian: origin, roundTrip };
    });
    if (!report.checks.geographicAxes.pass) throw new Error("Live geographic model failed axis or round-trip assertions.");

    report.checks.geographicTangentFrame = await page.evaluate(() => {
      const frame = window.KeplerReach.geography.tangentFrame([1, 0, 0]);
      const close = (a, b) => Math.abs(a - b) < 1e-9;
      const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
      return {
        pass: close(frame.east[0], 0) && close(frame.east[1], 0) && close(frame.east[2], 1) &&
          close(frame.north[0], 0) && close(frame.north[1], 1) && close(frame.north[2], 0) &&
          close(frame.up[0], 1) && close(frame.up[1], 0) && close(frame.up[2], 0) &&
          close(dot(frame.east, frame.north), 0) && close(dot(frame.east, frame.up), 0) &&
          close(dot(frame.north, frame.up), 0) &&
          [ [0,0,0], [NaN,0,1], [Infinity,0,0] ].every(value => {
            try { window.KeplerReach.geography.tangentFrame(value); return false; }
            catch (_) { return true; }
          }),
        invalidDirectionsRejected: true,
        primeMeridianFrame: frame
      };
    });
    if (!report.checks.geographicTangentFrame.pass) throw new Error("Body-local tangent frame does not agree with east-positive geographic coordinates.");

    report.checks.geographicBoundaries = await page.evaluate(() => {
      const model = window.KeplerReach.geography.model;
      const northPole = model.directionFromLatLon(90, 123);
      const southPole = model.directionFromLatLon(-90, -45);
      const wrapped = model.directionFromLatLon(0, 540);
      let rejectedLatitude = false;
      try { model.directionFromLatLon(90.001, 0); } catch (_) { rejectedLatitude = true; }
      const close = (a, b) => Math.abs(a - b) < 1e-9;
      return {
        pass: close(northPole[0], 0) && close(northPole[1], 1) && close(northPole[2], 0) &&
          close(southPole[0], 0) && close(southPole[1], -1) && close(southPole[2], 0) &&
          close(wrapped[0], -1) && close(wrapped[1], 0) && close(wrapped[2], 0) && rejectedLatitude,
        northPole, southPole, longitude540: wrapped, rejectedLatitude
      };
    });
    if (!report.checks.geographicBoundaries.pass) throw new Error("Geographic pole, longitude-wrap, or latitude-range assertion failed.");

    report.checks.browserSurveyOriginPersistence = await page.evaluate(async () => {
      const api = window.KeplerReach;
      if (!api.world.coordinates || typeof api.world.coordinates.createSurveyOriginStore !== "function" ||
          typeof api.world.coordinates.createIdentityAdapter !== "function") {
        return { pass:false, reason:"Browser coordinate adapter API is unavailable." };
      }
      const token = "m3-survey-origin-" + Date.now().toString(36);
      const originKey = "__" + token + "-origins";
      const identityKey = "__" + token + "-identities";
      const store = api.world.coordinates.createSurveyOriginStore({ storageKey:originKey });
      const originInput = { originId:token, bodyId:"haven", version:1, latitudeDegrees:0,
        longitudeDegrees:0, altitudeM:12, bodyLocalOriginM:[1000,0,0] };
      const origin = store.create(originInput);
      const enu = [12.5,-7.25,3.5];
      const bodyLocal = store.toBodyLocal(origin,enu);
      const roundTrip = store.toEnu(origin,bodyLocal);
      let immutableRejected=false, wrongBodyRejected=false, skippedVersionRejected=false;
      try { store.create({...originInput,altitudeM:13}); } catch(error) { immutableRejected=/immutable/.test(error.message); }
      try { store.create({...originInput,originId:token+"-luna",bodyId:"luna",bodyLocalOriginM:[1000,0,0]}); 
        const luna=store.get(token+"-luna",1); wrongBodyRejected=!!luna&&luna.bodyId==="luna"; } catch(_) {}
      try { store.create({...originInput,version:3}); } catch(error) { skippedVersionRejected=/sequentially/.test(error.message); }
      const persisted=JSON.parse(localStorage.getItem(originKey));
      const adapter=api.world.coordinates.createIdentityAdapter({storageKey:identityKey,originStorageKey:originKey,surveyOriginStore:store});
      const rootSpec={bodyId:"haven",kind:"body",authoredKey:token+"-root",template:"world-root",parentId:null};
      const rootId=await adapter.deterministicId(rootSpec);
      const childSpec={bodyId:"haven",kind:"district",authoredKey:token+"-enu-child",template:"district-v1",parentId:rootId};
      const childId=await adapter.deterministicId(childSpec);
      const makeFeature=(id,kind,parentId,frame,extra={})=>({
        schema:"kepler-world-feature/1",id,name:id,kind,version:1,parentId,bodyId:"haven",
        coordinateFrame:frame,units:"m",
        transform:{frame,positionM:[0,0,0],rotationQuaternion:[0,0,0,1],scale:[1,1,1]},
        bounds:{frame,aabb:{min:[-1,-1,-1],max:[1,1,1]}},
        physical:{collision:[],support:[],navigation:[],interactions:[]},
        lifecycle:{state:"active",removalPolicy:"reject-if-children"},...extra
      });
      const root=await adapter.register({spec:rootSpec,object:{name:token+" root"},definition:makeFeature(rootId,"body",null,"body-local")});
      const wrongSpec={bodyId:"haven",kind:"district",authoredKey:token+"-wrong-origin",template:"district-v1",parentId:rootId};
      const wrongId=await adapter.deterministicId(wrongSpec);
      let crossBodyOriginRejected=false;
      try {
        await adapter.register({spec:wrongSpec,object:{name:token+" wrong-origin"},
          definition:makeFeature(wrongId,"district",rootId,"local-enu",{surveyOrigin:{originId:token+"-luna",version:1}})});
      } catch(error) { crossBodyOriginRejected=/same canonical body/.test(error.message); }
      const childDefinition=makeFeature(childId,"district",rootId,"local-enu",{surveyOrigin:{originId:token,version:1}});
      const child=await adapter.register({spec:childSpec,object:{name:token+" child"},definition:childDefinition});
      const childOrigin=store.get(token,1);
      const registered=child.entity.id===childId && child.reservation.status==="registered" &&
        child.entity.parentId===rootId && childOrigin.bodyId==="haven";
      adapter.remove(childId); adapter.remove(rootId);
      localStorage.removeItem(identityKey);
      const close=(a,b)=>Math.abs(a-b)<1e-8;
      const pass=bodyLocal.every(Number.isFinite)&&roundTrip.every((value,index)=>close(value,enu[index]))&&
        immutableRejected&&wrongBodyRejected&&crossBodyOriginRejected&&skippedVersionRejected&&persisted.records.length===2&&registered;
      return {pass,originId:origin.originId,bodyId:origin.bodyId,roundTrip,expectedEnu:enu,
        immutableRejected,wrongBodyRejected,crossBodyOriginRejected,skippedVersionRejected,persistedCount:persisted.records.length,
        localEnuRegistration:registered,originStorageKey:originKey,identityStorageKey:identityKey};
    });
    if (!report.checks.browserSurveyOriginPersistence.pass) throw new Error("Browser survey-origin persistence, ENU conversion, or local-ENU registration failed.");

    report.checks.physicalActorAndMovingSupport = await page.evaluate(() => {
      const api=window.KeplerReach;
      if(!api.creatures||typeof api.creatures.movingSupportAcceptanceCheck!=="function"||
          typeof api.creatures.planetarySurfaceSupportAcceptanceCheck!=="function"||
          typeof api.creatures.planetaryWalkOrientationAcceptanceCheck!=="function")
        return {pass:false,reason:"Shared actor/support acceptance diagnostics are unavailable."};
      const token="m5-actor-support-"+Date.now().toString(36);
      const moving=api.creatures.movingSupportAcceptanceCheck({id:token+"-moving",bodyId:"haven"});
      const planetary=api.creatures.planetarySurfaceSupportAcceptanceCheck({id:token+"-haven-surface",bodyId:"haven"});
      const orientation=api.creatures.planetaryWalkOrientationAcceptanceCheck({id:token+"-haven-orientation",bodyId:"haven"});
      const lunaSurface=api.creatures.planetarySurfaceSupportAcceptanceCheck({id:token+"-luna-surface",bodyId:"luna"});
      const lunaOrientation=api.creatures.planetaryWalkOrientationAcceptanceCheck({id:token+"-luna-orientation",bodyId:"luna"});
      return {pass:moving.pass===true&&planetary.pass===true&&orientation.pass===true&&lunaSurface.pass===true&&lunaOrientation.pass===true,
        movingSupport:moving,planetarySurface:planetary,planetaryWalkOrientation:orientation,
        lunaSurface,lunaOrientation};
    });
    if(!report.checks.physicalActorAndMovingSupport.pass)
      throw new Error("Physical actor traversal, planetary support, or moving-support acceptance failed.");

    report.checks.transactionalWorldFeatureLifecycle = await page.evaluate(async () => {
      const api=window.KeplerReach;
      if(!api.world.features||typeof api.world.features.createLifecycleAdapter!=="function")return {pass:false,reason:"Browser transactional lifecycle adapter is unavailable."};
      const token="m4-browser-lifecycle-"+Date.now().toString(36);
      const originKey="__"+token+"-origins",identityKey="__"+token+"-identities";
      const originStore=api.worldFeature.createSurveyOriginStore({storageKey:originKey});
      const identity=api.world.identity.create({storageKey:identityKey,surveyOriginStore:originStore});
      const spec={bodyId:"haven",kind:"body",authoredKey:token+"-root",template:"world-root",parentId:null};
      const id=await identity.deterministicId(spec);
      const makeDefinition=(name,featureId=id,roleSuffix="")=>({
        schema:"kepler-world-feature/1",id:featureId,name,kind:"body",version:1,parentId:null,bodyId:"haven",
        coordinateFrame:"body-local",units:"m",
        transform:{frame:"body-local",positionM:[0,0,0],rotationQuaternion:[0,0,0,1],scale:[1,1,1]},
        bounds:{frame:"body-local",aabb:{min:[-1,-1,-1],max:[1,1,1]}},
        physical:{
          collision:[{id:featureId+"-collision"+roleSuffix,role:"solid",ownerId:featureId,required:true}],
          support:[{id:featureId+"-support"+roleSuffix,role:"walkable",ownerId:featureId,required:true}],
          navigation:[{id:featureId+"-navigation"+roleSuffix,role:"obstacle",ownerId:featureId,required:true}],
          interactions:[{id:featureId+"-interaction"+roleSuffix,role:"volume",ownerId:featureId,required:true}]
        },
        lifecycle:{state:"defined",removalPolicy:"cascade"}
      });
      const counters={renderCreated:0,renderRemoved:0,physicalCreated:0,physicalRemoved:0,supportCreated:0,supportRemoved:0,navigationCreated:0,navigationRemoved:0,interactionCreated:0,interactionRemoved:0,listenerCreated:0,listenerRemoved:0,timerCreated:0,timerRemoved:0,gpuCreated:0,gpuRemoved:0,resourcesCreated:0,resourcesRemoved:0};
      const renderObjects=[],roleObjects=[];
      const noopRebuild=()=>()=>{};
      const makeJournal=key=>({
        async write(record){const raw=localStorage.getItem(key);const data=raw?JSON.parse(raw):{schema:"kepler-world-feature-lifecycle-journal/1",records:[]};const records=data.records.filter(item=>item.id!==record.id);records.push(JSON.parse(JSON.stringify(record)));localStorage.setItem(key,JSON.stringify({schema:"kepler-world-feature-lifecycle-journal/1",records}));},
        async get(id){const raw=localStorage.getItem(key);if(!raw)return null;const data=JSON.parse(raw);return data.records.find(item=>item.id===String(id))||null;},
        async remove(id){const raw=localStorage.getItem(key);if(!raw)return false;const data=JSON.parse(raw);const records=data.records.filter(item=>item.id!==String(id));localStorage.setItem(key,JSON.stringify({schema:"kepler-world-feature-lifecycle-journal/1",records}));return records.length!==data.records.length;}
      });
      const lifecycleJournal=makeJournal("__"+token+"-lifecycle");
      const rebindRoleHandles=(handles,components,register)=>{
        if(handles.length!==components.length)throw new Error("Transactional role rebuild requires stable component cardinality.");
        const previous=handles.map(handle=>({handle,component:handle.component,name:handle.mesh.name}));
        const restore=()=>{
          for(let index=previous.length-1;index>=0;index--){
            const item=previous[index],current=item.handle.component;
            if(current.id!==item.component.id){api.world.remove(current.id);item.handle.mesh.name=item.name;register(item.handle.mesh,item.component);item.handle.component=item.component;}
          }
        };
        try{
          for(let index=0;index<handles.length;index++){
            const handle=handles[index],component=components[index];
            if(handle.component.id===component.id&&handle.component.role===component.role&&handle.component.ownerId===component.ownerId)continue;
            api.world.remove(handle.component.id);handle.mesh.name=component.id;register(handle.mesh,component);handle.component=component;
          }
        }catch(error){try{restore();}catch(rollbackError){error.message+=" Role rebuild rollback failed: "+rollbackError.message;}throw error;}
        return restore;
      };
      const stages={
        render:{
          create(def){const object=api.world.render.createBoxMesh(def.name);object.userData.m4LifecycleFixture=true;api.world.render.add(object);renderObjects.push(object);counters.renderCreated++;return object;},
          remove(object){api.world.render.remove(object);counters.renderRemoved++;},
          rebuild(object,def){const old=object.name;object.name=def.name;return()=>{object.name=old;};}
        },
        physical:{
          create(def){const handles=def.physical.collision.map(component=>{const mesh=api.world.render.createBoxMesh(component.id);mesh.name=component.id;mesh.position.set(0,10,0);api.world.render.add(mesh);roleObjects.push(mesh);api.world.roles.collider.register(mesh,{id:component.id,owner:component.ownerId,kind:component.role});return{component,mesh};});counters.physicalCreated+=handles.length;return handles;},
          remove(handles){for(const {component,mesh} of handles){api.world.remove(component.id);api.world.render.remove(mesh);}counters.physicalRemoved+=handles.length;},
          rebuild(handles,def){return rebindRoleHandles(handles,def.physical.collision,(mesh,component)=>api.world.roles.collider.register(mesh,{id:component.id,owner:component.ownerId,kind:component.role}));}
        },
        support:{
          create(def){const handles=def.physical.support.map(component=>{const mesh=api.world.render.createBoxMesh(component.id);mesh.name=component.id;api.world.render.add(mesh);roleObjects.push(mesh);api.world.register(mesh,{id:component.id,owner:component.ownerId,kind:"support-surface"});api.world.roles.support.register(mesh,component.id,def.bodyId);return{component,mesh};});counters.supportCreated+=handles.length;return handles;},
          remove(handles){for(const {component,mesh} of handles){api.world.remove(component.id);api.world.render.remove(mesh);}counters.supportRemoved+=handles.length;},
          rebuild(handles,def){return rebindRoleHandles(handles,def.physical.support,(mesh,component)=>{api.world.register(mesh,{id:component.id,owner:component.ownerId,kind:"support-surface"});api.world.roles.support.register(mesh,component.id,def.bodyId);});}
        },
        navigation:{
          create(def){const handles=def.physical.navigation.map(component=>{const mesh=api.world.render.createBoxMesh(component.id);mesh.name=component.id;api.world.render.add(mesh);roleObjects.push(mesh);api.world.roles.navigation.register(mesh,{id:component.id,owner:component.ownerId,kind:component.role});return{component,mesh};});counters.navigationCreated+=handles.length;return handles;},
          remove(handles){for(const {component,mesh} of handles){api.world.remove(component.id);api.world.render.remove(mesh);}counters.navigationRemoved+=handles.length;},
          rebuild(handles,def){return rebindRoleHandles(handles,def.physical.navigation,(mesh,component)=>api.world.roles.navigation.register(mesh,{id:component.id,owner:component.ownerId,kind:component.role}));}
        },
        interactions:{
          create(def){const handles=def.physical.interactions.map(component=>{const mesh=api.world.render.createBoxMesh(component.id);mesh.name=component.id;api.world.render.add(mesh);roleObjects.push(mesh);api.world.roles.interaction.register(mesh,{id:component.id,owner:component.ownerId,kind:component.role});return{component,mesh};});counters.interactionCreated+=handles.length;return handles;},
          remove(handles){for(const {component,mesh} of handles){api.world.remove(component.id);api.world.render.remove(mesh);}counters.interactionRemoved+=handles.length;},
          rebuild(handles,def){return rebindRoleHandles(handles,def.physical.interactions,(mesh,component)=>api.world.roles.interaction.register(mesh,{id:component.id,owner:component.ownerId,kind:component.role}));}
        },
        listeners:{
          create(){const handler=()=>{};window.addEventListener("m4-feature-lifecycle-probe",handler);counters.listenerCreated++;return handler;},
          remove(handler){window.removeEventListener("m4-feature-lifecycle-probe",handler);counters.listenerRemoved++;},
          rebuild:noopRebuild
        },
        timers:{
          create(){const timer=setInterval(()=>{},60000);counters.timerCreated++;return timer;},
          remove(timer){clearInterval(timer);counters.timerRemoved++;},
          rebuild:noopRebuild
        },
        gpu:{
          create(def,context){counters.gpuCreated++;return {geometry:context.handles.render.geometry,material:context.handles.render.material};},
          remove(handle){handle.geometry.dispose();handle.material.dispose();counters.gpuRemoved++;},
          rebuild:noopRebuild
        },
        resources:{
          create(){counters.resourcesCreated++;return {active:true};},
          remove(handle){handle.active=false;counters.resourcesRemoved++;},
          rebuild(handle){const old=handle.active;handle.active=true;return()=>{handle.active=old;};}
        }
      };
      const guardIdentityKey="__"+token+"-guard-identities",guardJournalKey="__"+token+"-guard-journal";
      const guardIdentity=api.world.identity.create({storageKey:guardIdentityKey,surveyOriginStore:originStore});
      let missingJournalRejected=false;
      try{api.world.features.createLifecycleAdapter({identityAdapter:guardIdentity,stages:{render:stages.render}});}
      catch(error){missingJournalRejected=/durable lifecycle journal/.test(error.message);}
      const guardJournal=makeJournal(guardJournalKey);
      const guardLifecycle=api.world.features.createLifecycleAdapter({identityAdapter:guardIdentity,stages:{render:stages.render},journal:guardJournal});
      const guardSpec={bodyId:"haven",kind:"body",authoredKey:token+"-guard-root",template:"world-root",parentId:null};
      const guardId=await guardIdentity.deterministicId(guardSpec),renderCountBeforeGuard=counters.renderCreated;
      let missingRequiredStageRejected=false;
      try{await guardLifecycle.build({spec:guardSpec,definition:makeDefinition("M4 missing-stage guard",guardId)});}
      catch(error){missingRequiredStageRejected=error.message.includes("required physical.collision components")&&error.message.includes("stage physical is not configured");}
      const lifecyclePreflightGuards={pass:missingJournalRejected&&missingRequiredStageRejected&&!guardIdentity.getReservation(guardId)&&counters.renderCreated===renderCountBeforeGuard,missingJournalRejected,missingRequiredStageRejected,noReservationBeforeStageCheck:!guardIdentity.getReservation(guardId),noRenderBeforeStageCheck:counters.renderCreated===renderCountBeforeGuard};
      localStorage.removeItem(guardIdentityKey);localStorage.removeItem(guardJournalKey);
      const lifecycle=api.world.features.createLifecycleAdapter({identityAdapter:identity,stages,journal:lifecycleJournal});
      const sameLifecycle=api.world.features.createLifecycleAdapter({identityAdapter:identity,stages,journal:lifecycleJournal});
      const singleManager=sameLifecycle===lifecycle;
      let duplicateManagerRejected=false;
      try{api.world.features.createLifecycleAdapter({identityAdapter:identity,stages:{...stages},journal:lifecycleJournal});}
      catch(error){duplicateManagerRejected=/Only one WorldFeature lifecycle adapter/.test(error.message);}
      const before=api.world.size;
      const built=await lifecycle.build({spec,definition:makeDefinition("M4 disposable feature")});
      const registered=api.world.get(id);
      const roleIds={collision:id+"-collision",support:id+"-support",navigation:id+"-navigation",interaction:id+"-interaction"};
      const rolesRegistered={collider:api.world.roles.collider.has(roleIds.collision),support:api.world.roles.support.has(roleIds.support),navigation:api.world.roles.navigation.has(roleIds.navigation),interaction:api.world.roles.interaction.has(roleIds.interaction)};
      const declaredRoleParity=Object.entries(roleIds).every(([role,componentId])=>{const roleName={collision:"collision",support:"support",navigation:"navigation",interaction:"interactions"}[role];const component=makeDefinition("parity").physical[roleName].find(item=>item.id===componentId);return !!component&&component.ownerId===id;});
      const interactionSnapshot=api.world.interactions.query({center:[0,0,0],radius:20});
      const navigationCheck=api.navigation.checkObstacles({positionM:[-5,0,0]},{positionM:[5,0,0]});
      const consumerParity={
        collision:api.world.colliders({center:[0,0,0],radius:20}).some(entity=>entity.id===roleIds.collision),
        support:api.world.supports({center:[0,0,0],radius:20}).some(entity=>entity.id===roleIds.support)&&roleObjects.some(mesh=>mesh.name===roleIds.support&&mesh.userData.krBodyId==="haven"),
        navigation:navigationCheck.verified===true&&navigationCheck.blocked===true&&navigationCheck.role==="navigation"&&navigationCheck.objectId===roleIds.navigation,
        interaction:Array.isArray(interactionSnapshot.interactionVolumes)&&interactionSnapshot.interactionVolumes.some(entity=>entity.id===roleIds.interaction)
      };
      const gameplayConsumerParity=Object.values(consumerParity).every(Boolean);
      const repeated=await lifecycle.build({spec,definition:makeDefinition("M4 disposable feature")});
      const rebuilt=await lifecycle.rebuild({id,definition:makeDefinition("M4 rebuilt feature",id,"-rebuilt")});
      const rebuiltReservation=identity.getReservation(id);
      const rebuiltEntity=api.world.get(id);
      const rebuildDefinitionPersisted=rebuiltReservation.definition&&rebuiltReservation.definition.name==="M4 rebuilt feature"&&rebuiltEntity.metadata.worldFeatureDefinition&&rebuiltEntity.metadata.worldFeatureDefinition.name==="M4 rebuilt feature";
      const rebuiltRoleIds={collision:id+"-collision-rebuilt",support:id+"-support-rebuilt",navigation:id+"-navigation-rebuilt",interaction:id+"-interaction-rebuilt"};
      const rebuiltInteractionSnapshot=api.world.interactions.query({center:[0,0,0],radius:20});
      const rebuiltNavigationCheck=api.navigation.checkObstacles({positionM:[-5,0,0]},{positionM:[5,0,0]});
      const rebuiltConsumerParity={
        collision:api.world.roles.collider.has(rebuiltRoleIds.collision)&&!api.world.roles.collider.has(roleIds.collision),
        support:api.world.roles.support.has(rebuiltRoleIds.support)&&!api.world.roles.support.has(roleIds.support)&&roleObjects.some(mesh=>mesh.name===rebuiltRoleIds.support&&mesh.userData.krBodyId==="haven"),
        navigation:api.world.roles.navigation.has(rebuiltRoleIds.navigation)&&!api.world.roles.navigation.has(roleIds.navigation)&&rebuiltNavigationCheck.blocked&&rebuiltNavigationCheck.role==="navigation"&&rebuiltNavigationCheck.objectId===rebuiltRoleIds.navigation,
        interaction:api.world.roles.interaction.has(rebuiltRoleIds.interaction)&&!api.world.roles.interaction.has(roleIds.interaction)&&rebuiltInteractionSnapshot.interactionVolumes.some(entity=>entity.id===rebuiltRoleIds.interaction)&&!rebuiltInteractionSnapshot.interactionVolumes.some(entity=>entity.id===roleIds.interaction)
      };
      const retired=await lifecycle.retire(id,{policy:"cascade"});
      const repeatedRetired=await lifecycle.retire(id);
      const after=api.world.size;
      const reservation=identity.getReservation(id);
      const failureSpec={...spec,authoredKey:token+"-rollback"};
      const failureId=await identity.deterministicId(failureSpec);
      const originalResourceCreate=stages.resources.create;
      stages.resources.create=function(){throw new Error("injected browser resource failure");};
      let failureObserved=false;
      try{await lifecycle.build({spec:failureSpec,definition:makeDefinition("M4 rollback feature",failureId)});}
      catch(error){failureObserved=/injected browser resource failure/.test(error.message);}
      finally{stages.resources.create=originalResourceCreate;}
      const failureReservation=identity.getReservation(failureId);
      const failureAbsent=!api.world.get(failureId);
      const noSceneOrphan=[...renderObjects,...roleObjects].every(object=>!api.world.render.contains(object));
      const reparentKey="__"+token+"-reparent-identities";
      const identity2=api.world.identity.create({storageKey:reparentKey,surveyOriginStore:originStore});
      const reparentObjects=new Map();
      const reparentStages={render:{
        create(def){const object=api.world.render.createGroup(def.name);api.world.render.add(object);reparentObjects.set(def.id,object);return object;},
        remove(object){api.world.render.remove(object);},
        rebuild(object,def){const old=object.name;object.name=def.name;return()=>{object.name=old;};}
      }};
      const lifecycleJournal2=makeJournal(reparentKey+"-journal");
      const lifecycle2=api.world.features.createLifecycleAdapter({identityAdapter:identity2,stages:reparentStages,journal:lifecycleJournal2});
      const rootSpec={bodyId:"haven",kind:"body",authoredKey:token+"-reparent-root",template:"world-root",parentId:null};
      const rootId=await identity2.deterministicId(rootSpec);
      const childSpec=(kind,key,parentId)=>({bodyId:"haven",kind,authoredKey:token+"-"+key,template:kind+"-v1",parentId});
      const districtASpec=childSpec("district","district-a",rootId),districtBSpec=childSpec("district","district-b",rootId);
      const districtAId=await identity2.deterministicId(districtASpec),districtBId=await identity2.deterministicId(districtBSpec);
      const buildingSpec=childSpec("building","building-a",districtAId),buildingId=await identity2.deterministicId(buildingSpec);
      const makeRoleFeature=(id,kind,parentId,name)=>({
        schema:"kepler-world-feature/1",id,name,kind,version:1,parentId,bodyId:"haven",coordinateFrame:"body-local",units:"m",
        transform:{frame:"body-local",positionM:[0,0,0],rotationQuaternion:[0,0,0,1],scale:[1,1,1]},
        bounds:{frame:"body-local",aabb:{min:[-1,-1,-1],max:[1,1,1]}},
        physical:{collision:[],support:[],navigation:[],interactions:[]},lifecycle:{state:"defined",removalPolicy:"cascade"}
      });
      const beforeReparent=api.world.size;
      await lifecycle2.build({spec:rootSpec,definition:makeRoleFeature(rootId,"body",null,"M4 reparent root")});
      await lifecycle2.build({spec:districtASpec,definition:makeRoleFeature(districtAId,"district",rootId,"M4 district A")});
      await lifecycle2.build({spec:districtBSpec,definition:makeRoleFeature(districtBId,"district",rootId,"M4 district B")});
      await lifecycle2.build({spec:buildingSpec,definition:makeRoleFeature(buildingId,"building",districtAId,"M4 building A")});
      let rejectChildrenBlocked=false;
      try{await lifecycle2.retire(districtAId,{policy:"reject-if-children"});}catch(error){rejectChildrenBlocked=/children remain active/.test(error.message);}
      const reparented=await lifecycle2.retire(districtAId,{
        policy:"reparent",newParentId:districtBId,
        reparentFeature(childId,newParentId){
          const object=reparentObjects.get(childId),newParent=reparentObjects.get(newParentId),oldParent=object.parent,oldPosition=object.position.clone();
          if(oldParent)oldParent.remove(object);newParent.add(object);
          return()=>{if(object.parent)object.parent.remove(object);if(oldParent)oldParent.add(object);object.position.copy(oldPosition);};
        }
      });
      const childReservation=identity2.getReservation(buildingId),childEntity=api.world.get(buildingId),childLifecycleRecord=await lifecycleJournal2.get(buildingId);
      const reparentGraphConsistent=childReservation.parentId===districtBId&&childEntity.parentId===districtBId&&reparentObjects.get(buildingId).parent===reparentObjects.get(districtBId);
      const reparentJournalConsistent=!!(childLifecycleRecord&&childLifecycleRecord.definition.parentId===districtBId&&childLifecycleRecord.state==="active");
      await lifecycle2.retire(rootId,{policy:"cascade"});
      const reparentWorldRestored=api.world.size===beforeReparent&&[rootId,districtAId,districtBId,buildingId].every(id=>!api.world.get(id))&&Array.from(reparentObjects.values()).every(object=>object.parent===null&&!api.world.render.contains(object));
      localStorage.removeItem(reparentKey);localStorage.removeItem(reparentKey+"-journal");
      localStorage.removeItem(identityKey);localStorage.removeItem(originKey);localStorage.removeItem("__"+token+"-lifecycle");
      const pass=lifecyclePreflightGuards.pass&&singleManager&&duplicateManagerRejected&&!!built.entity&&!!registered&&registered.kind==="body"&&registered.persistence==="persistent"&&declaredRoleParity&&gameplayConsumerParity&&Object.values(rebuiltConsumerParity).every(Boolean)&&Object.values(rolesRegistered).every(Boolean)&&repeated.reused===true&&rebuilt.rebuilt===true&&rebuildDefinitionPersisted&&retired.retired===true&&repeatedRetired.reused===true&&
        !api.world.get(id)&&after===before&&reservation.status==="retired"&&
        counters.renderCreated===2&&counters.renderRemoved===2&&
        counters.physicalCreated===2&&counters.physicalRemoved===2&&
        counters.supportCreated===2&&counters.supportRemoved===2&&
        counters.navigationCreated===2&&counters.navigationRemoved===2&&
        counters.interactionCreated===2&&counters.interactionRemoved===2&&
        counters.listenerCreated===2&&counters.listenerRemoved===2&&
        counters.timerCreated===2&&counters.timerRemoved===2&&
        counters.gpuCreated===2&&counters.gpuRemoved===2&&
        counters.resourcesCreated===1&&counters.resourcesRemoved===1&&
        failureObserved&&failureAbsent&&failureReservation.status==="reserved"&&noSceneOrphan&&rejectChildrenBlocked&&reparented.retired===true&&reparentGraphConsistent&&reparentJournalConsistent&&reparentWorldRestored&&api.world.size===before&&
        [...Object.values(roleIds),...Object.values(rebuiltRoleIds)].every(componentId=>!api.world.get(componentId))&&
        [failureId+"-collision",failureId+"-support",failureId+"-navigation",failureId+"-interaction"].every(componentId=>!api.world.get(componentId))&&
        !api.world.roles.collider.has(id)&&!api.world.roles.support.has(id)&&!api.world.roles.navigation.has(id)&&!api.world.roles.interaction.has(id);
      return {pass,lifecyclePreflightGuards,singleManager,duplicateManagerRejected,built:!!built.entity,registered:!!registered,registeredKind:registered&&registered.kind,registeredPersistence:registered&&registered.persistence,rolesRegistered,consumerParity,navigationCheck,rebuiltConsumerParity,rebuiltNavigationCheck,reused:repeated.reused,rebuilt:rebuilt.rebuilt,rebuildDefinitionPersisted,retired:retired.retired,repeatedRetired:repeatedRetired.reused,
        worldSizeBefore:before,worldSizeAfter:api.world.size,reservationStatus:reservation.status,
        failureObserved,failureReservationStatus:failureReservation.status,failureAbsent,noSceneOrphan,rejectChildrenBlocked,reparented:reparented.retired,reparentGraphConsistent,reparentJournalConsistent,reparentJournalParent:childLifecycleRecord&&childLifecycleRecord.definition.parentId,reparentWorldRestored,counters};
    });
    if(!report.checks.transactionalWorldFeatureLifecycle.pass)throw new Error("Browser transactional WorldFeature construction/rebuild/rollback/retirement did not restore the live world.");
    report.checks.disposableHavenVerticalSlice = await page.evaluate(async () => {
      const api=window.KeplerReach;
      if(!api.world.features||!api.world.render||!api.world.roles||!api.spatialInspection||!api.creatures)
        return {pass:false,reason:"Required One World feature, render, inspection or actor APIs are unavailable."};
      const token="m7-haven-slice-"+Date.now().toString(36);
      const originKey="__"+token+"-origins",identityKey="__"+token+"-identity",journalKey="__"+token+"-journal";
      const originStore=api.worldFeature.createSurveyOriginStore({storageKey:originKey});
      const identity=api.world.identity.create({storageKey:identityKey,surveyOriginStore:originStore});
      if(typeof identity.adoptBodyRoot!=="function")throw new Error("Canonical body-root identity adoption is unavailable.");
      const rootIdentity=await identity.adoptBodyRoot("haven");
      if(rootIdentity.id!=="haven"||rootIdentity.kind!=="body"||rootIdentity.status!=="registered")throw new Error("Canonical Haven body identity was not adopted as the registered root.");
      const bodyRootEntity=api.world.get("haven");
      if(!bodyRootEntity||bodyRootEntity.kind!=="planet"||!bodyRootEntity.transform||
         typeof api.world.render.attachToEntity!=="function")
        throw new Error("The canonical Haven One World body root or render-attachment API is unavailable.");
      const coordinates=api.world.coordinates.createAdapter();
      const bodyLocalToWorld=position=>coordinates.bodyLocalToWorld(bodyRootEntity.transform,position);
      const spec={bodyId:"haven",kind:"building",authoredKey:token+"-workshop",template:"disposable-ranch-workshop",parentId:"haven"};
      const id=await identity.deterministicId(spec);
      const roleIds={
        collision:[id+"-wall-left",id+"-wall-right",id+"-wall-back",id+"-wall-front-left",id+"-wall-front-right"],
        support:[id+"-floor",id+"-roof"],
        navigation:[id+"-interior-nav-obstacle"],
        interactions:[id+"-door-interaction"]
      };
      const definition=(position,rotation,version)=>({
        schema:"kepler-world-feature/1",id,name:"Disposable Haven Ranch Workshop",kind:"building",version,parentId:"haven",bodyId:"haven",
        coordinateFrame:"body-local",units:"m",
        transform:{frame:"body-local",positionM:position,rotationQuaternion:rotation,scale:[1,1,1]},
        bounds:{frame:"body-local",aabb:{min:[-5,-0.5,-5],max:[5,5,5]}},
        physical:{
          collision:roleIds.collision.map((componentId,index)=>({id:componentId,role:"solid",ownerId:id,required:true})),
          support:roleIds.support.map(componentId=>({id:componentId,role:"walkable",ownerId:id,required:true})),
          navigation:roleIds.navigation.map(componentId=>({id:componentId,role:"obstacle",ownerId:id,required:true})),
          interactions:roleIds.interactions.map(componentId=>({id:componentId,role:"volume",ownerId:id,required:true}))
        },
        lifecycle:{state:"defined",removalPolicy:"cascade"}
      });
      const makeJournal=key=>({
        async write(record){const raw=localStorage.getItem(key);const data=raw?JSON.parse(raw):{schema:"kepler-world-feature-lifecycle-journal/1",records:[]};const records=data.records.filter(item=>item.id!==record.id);records.push(JSON.parse(JSON.stringify(record)));localStorage.setItem(key,JSON.stringify({schema:"kepler-world-feature-lifecycle-journal/1",records}));},
        async get(featureId){const raw=localStorage.getItem(key);if(!raw)return null;const data=JSON.parse(raw);return data.records.find(item=>item.id===String(featureId))||null;},
        async remove(featureId){const raw=localStorage.getItem(key);if(!raw)return false;const data=JSON.parse(raw);const records=data.records.filter(item=>item.id!==String(featureId));localStorage.setItem(key,JSON.stringify({schema:"kepler-world-feature-lifecycle-journal/1",records}));return records.length!==data.records.length;}
      });
      const journal=makeJournal(journalKey);
      const rotate=(q,v)=>{
        const [x,y,z,w]=q,[vx,vy,vz]=v;
        const tx=2*(y*vz-z*vy),ty=2*(z*vx-x*vz),tz=2*(x*vy-y*vx);
        return [vx+w*tx+(y*tz-z*ty),vy+w*ty+(z*tx-x*tz),vz+w*tz+(x*ty-y*tx)];
      };
      const normalize=v=>{const length=Math.hypot(...v);if(!(length>1e-12))throw new Error("Cannot normalize a zero-length tangent vector.");return v.map(value=>value/length);};
      const quaternionFromBasis=(xAxis,yAxis,zAxis)=>{
        const m00=xAxis[0],m01=yAxis[0],m02=zAxis[0],m10=xAxis[1],m11=yAxis[1],m12=zAxis[1],m20=xAxis[2],m21=yAxis[2],m22=zAxis[2];
        const trace=m00+m11+m22;let x,y,z,w;
        if(trace>0){const s=Math.sqrt(trace+1)*2;w=.25*s;x=(m21-m12)/s;y=(m02-m20)/s;z=(m10-m01)/s;}
        else if(m00>m11&&m00>m22){const s=Math.sqrt(1+m00-m11-m22)*2;w=(m21-m12)/s;x=.25*s;y=(m01+m10)/s;z=(m02+m20)/s;}
        else if(m11>m22){const s=Math.sqrt(1+m11-m00-m22)*2;w=(m02-m20)/s;x=(m01+m10)/s;y=.25*s;z=(m12+m21)/s;}
        else{const s=Math.sqrt(1+m22-m00-m11)*2;w=(m10-m01)/s;x=(m02+m20)/s;y=(m12+m21)/s;z=.25*s;}
        return normalize([x,y,z,w]);
      };
      const havenPhysics=api.physics.bodiesByName.haven;
      const bodyRadius=havenPhysics.escapeVelocity*havenPhysics.escapeVelocity/(2*havenPhysics.surfaceGravity);
      const candidateCoordinates=[[26.814595,-18.711287]];
      for(const latitude of [-60,-45,-30,-15,0,15,30,45,60])for(const longitude of [-150,-120,-90,-60,-30,0,30,60,90,120,150])candidateCoordinates.push([latitude,longitude]);
      let placement=null;
      for(const [latitudeDegrees,longitudeDegrees] of candidateCoordinates){
        const direction=api.geography.model.directionFromLatLon(latitudeDegrees,longitudeDegrees);
        const probeLocal=direction.map(value=>value*bodyRadius);
        const probe=bodyLocalToWorld(probeLocal);
        const terrain=api.geography.at({body:"haven",position:probe});
        if(!terrain||terrain.land!==true||Number(terrain.slopeDegrees)>12)continue;
        const surfaceRadius=Number(terrain.bodyRadiusM)+Number(terrain.elevationM);
        const position=direction.map(value=>value*(surfaceRadius-0.25));
        const positionWorld=bodyLocalToWorld(position);
        const nearbyColliders=api.world.colliders({center:positionWorld,radius:18});
        const nearbySupports=api.world.supports({center:positionWorld,radius:18});
        if(nearbyColliders.length||nearbySupports.length)continue;
        const tangent=api.geography.tangentFrame(direction);
        const rotation=quaternionFromBasis(tangent.east,tangent.up,tangent.north);
        const verification=api.geography.at({body:"haven",position:positionWorld});
        if(!verification||Math.abs(Number(verification.altitudeM)+0.25)>1)continue;
        placement={position,rotation,tangent,latitudeDegrees,longitudeDegrees,terrain,verification};
        break;
      }
      if(!placement)throw new Error("No empty, walkable Haven land candidate was found for the disposable building after checking 100 deterministic coordinates.");
      const rootPosition=placement.position.slice(),rootRotation=placement.rotation.slice();
      const rebuildPosition=rootPosition.map((value,index)=>value+placement.tangent.east[index]*20);
      const geometryDefs=[
        {id:roleIds.collision[0],position:[-4,2,0],scale:[0.3,4,8]},
        {id:roleIds.collision[1],position:[4,2,0],scale:[0.3,4,8]},
        {id:roleIds.collision[2],position:[0,2,4],scale:[8,4,0.3]},
        {id:roleIds.collision[3],position:[-2.5,2,-4],scale:[3,4,0.3]},
        {id:roleIds.collision[4],position:[2.5,2,-4],scale:[3,4,0.3]}
      ];
      const counters={renderCreated:0,renderRemoved:0,collisionCreated:0,collisionRemoved:0,supportCreated:0,supportRemoved:0,navigationCreated:0,navigationRemoved:0,interactionCreated:0,interactionRemoved:0};
      const rootObjects=[],roleObjects=[];
      const makeBox=(root,name,position,scale)=>{
        const mesh=api.world.render.createBoxMesh(name);
        mesh.name=name;mesh.position.set(position[0],position[1],position[2]);mesh.scale.set(scale[0],scale[1],scale[2]);
        mesh.userData.m7DisposableHavenSlice=true;root.add(mesh);roleObjects.push(mesh);return mesh;
      };
      const stages={
        render:{
          create(def){const root=api.world.render.createGroup(def.name);root.position.fromArray(def.transform.positionM);root.quaternion.fromArray(def.transform.rotationQuaternion);root.userData.m7DisposableHavenSlice=true;api.world.render.attachToEntity(root,def.parentId);rootObjects.push(root);counters.renderCreated++;return root;},
          remove(root){api.world.render.remove(root);counters.renderRemoved++;},
          rebuild(root,def){const previous=root.position.clone(),previousQuaternion=root.quaternion.clone();root.position.fromArray(def.transform.positionM);root.quaternion.fromArray(def.transform.rotationQuaternion);return()=>{root.position.copy(previous);root.quaternion.copy(previousQuaternion);};}
        },
        physical:{
          create(def,context){const root=context.handles.render;const components=def.physical.collision||[];if(!components.length)return [];const handles=components.map(component=>{const item=geometryDefs.find(value=>value.id===component.id);if(!item)throw new Error("Missing disposable building collision geometry for "+component.id);const mesh=makeBox(root,component.id,item.position,item.scale);api.world.roles.collider.register(mesh,{id:component.id,owner:component.ownerId,kind:component.role});return{component,mesh};});counters.collisionCreated+=handles.length;return handles;},
          remove(handles){for(const {component,mesh} of handles){api.world.remove(component.id);api.world.render.remove(mesh);}counters.collisionRemoved+=handles.length;},
          rebuild(){return()=>{};}
        },
        support:{
          create(def,context){const root=context.handles.render;const components=def.physical.support||[];if(!components.length)return [];const handles=[
            {component:components[0],mesh:makeBox(root,components[0].id,[0,0,0],[8,0.5,8])},
            {component:components[1],mesh:makeBox(root,components[1].id,[0,4,0],[8,0.3,8])}
          ];for(const item of handles){api.world.register(item.mesh,{id:item.component.id,owner:item.component.ownerId,parentId:def.id,kind:"support-surface"});api.world.roles.support.register(item.mesh,item.component.id,def.bodyId);}counters.supportCreated+=handles.length;return handles;},
          remove(handles){for(const {component,mesh} of handles){api.world.remove(component.id);api.world.render.remove(mesh);}counters.supportRemoved+=handles.length;},
          rebuild(){return()=>{};}
        },
        navigation:{
          create(def,context){const component=(def.physical.navigation||[])[0];if(!component)return [];const mesh=makeBox(context.handles.render,component.id,[0,2,2],[2,3,0.25]);api.world.roles.navigation.register(mesh,{id:component.id,owner:component.ownerId,kind:component.role});counters.navigationCreated++;return[{component,mesh}];},
          remove(handles){for(const {component,mesh} of handles){api.world.remove(component.id);api.world.render.remove(mesh);}counters.navigationRemoved+=handles.length;},
          rebuild(){return()=>{};}
        },
        interactions:{
          create(def,context){const component=(def.physical.interactions||[])[0];if(!component)return [];const mesh=makeBox(context.handles.render,component.id,[0,1,-4.5],[1.8,2,0.6]);api.world.roles.interaction.register(mesh,{id:component.id,owner:component.ownerId,kind:component.role});counters.interactionCreated++;return[{component,mesh}];},
          remove(handles){for(const {component,mesh} of handles){api.world.remove(component.id);api.world.render.remove(mesh);}counters.interactionRemoved+=handles.length;},
          rebuild(){return()=>{};}
        }
      };
      const lifecycle=api.world.features.createLifecycleAdapter({identityAdapter:identity,stages,journal});
      const before=api.world.size,buildStart=performance.now();
      let built=false,retired=false,buildMs=null,rebuildMs=null,retireMs=null,inspection=null,inspectionMs=null;
      let entry=null,blockedExit=null,roofObservation=null,interactionSnapshot=null,navigationCheck=null,afterRebuildEntry=null;
      let rebuildDefinition=null,retireResult=null,featureRecord=null,roleInventory=[];
      let error=null,cleanupError=null;
      try{
        const result=await lifecycle.build({spec,definition:definition(rootPosition,rootRotation,1)});built=!!result.entity;buildMs=Number((performance.now()-buildStart).toFixed(3));
        const root=rootObjects[0],rootEntity=api.world.get(id),renderParentConsistent=!!(rootEntity&&rootEntity.parentId==="haven"&&rootEntity.renderParentId==="haven");
        const localToWorld=local=>coordinates.bodyLocalToWorld(api.world.get(id).transform,local);
        const rootWorldOrigin=localToWorld([0,0,0]),x=rootWorldOrigin[0],y=rootWorldOrigin[1],z=rootWorldOrigin[2];
        const up=normalize(rotate(rootEntity.transform.quaternion,[0,1,0]));
        const from=localToWorld([0,0.38,-6]),to=localToWorld([0,0.38,0.5]);
        entry=api.creatures.resolveStep({from,to,up,bodyId:"haven",radius:0.3,height:1.2,support:true,maxRise:0.25,maxDrop:0.25,boundaries:false});
        const interiorEntryPass=!!(entry&&!entry.invalidResolution&&!entry.blocked&&entry.support&&entry.support.grounded&&entry.support.supportId===roleIds.support[0]&&Math.hypot(entry.position[0]-to[0],entry.position[1]-to[1],entry.position[2]-to[2])<0.2);
        const inside=localToWorld([0,0.38,0.5]),exitTo=localToWorld([0,0.38,6]);
        const collisionStatsBefore=api.physics.collisionDiagnostics;
        const wallColliderVisible=api.world.colliders({center:localToWorld([0,2,4]),radius:10}).some(item=>item.id===roleIds.collision[2]);
        blockedExit=api.creatures.resolveStep({from:inside,to:exitTo,up,bodyId:"haven",radius:0.3,height:1.2,support:true,maxRise:0.25,maxDrop:0.25,boundaries:false});
        const collisionStatsAfter=api.physics.collisionDiagnostics;
        const sharedCollisionProbe=api.creatures.collisionAcceptanceCheck({id:token+"-shared-collision-probe",from:[x+100,y+0.38,z]});
        const collisionBlocksBackWall=!!(blockedExit&&blockedExit.blocked&&Math.hypot(blockedExit.position[0]-exitTo[0],blockedExit.position[1]-exitTo[1],blockedExit.position[2]-exitTo[2])>0.25);
        const roofActorId=token+"-roof-observer",roofActor=api.world.render.createGroup("M7 roof observer");
        const roofPosition=localToWorld([0,4.28,0]);roofActor.position.fromArray(roofPosition);
        api.creatures.register({id:roofActorId,actor:roofActor,bodyId:"haven",species:"acceptance-test",ecology:"diagnostic",persistence:"session"});
        roofObservation=api.creatures.observe({actor:roofActor,position:roofPosition,up,bodyId:"haven",radius:0.3,height:1.2,lookAhead:0,includeSupport:true});
        api.creatures.remove(roofActorId);
        const roofWalkable=!!(roofObservation&&roofObservation.support&&roofObservation.support.grounded&&roofObservation.support.supportId===roleIds.support[1]);
        interactionSnapshot=api.world.interactions.query({center:localToWorld([0,1,-4.5]),radius:2.5});
        const doorInteractable=Array.isArray(interactionSnapshot.interactionVolumes)&&interactionSnapshot.interactionVolumes.some(item=>item.id===roleIds.interactions[0]);
        navigationCheck=api.navigation.checkObstacles({positionM:localToWorld([0,2,0.5])},{positionM:localToWorld([0,2,3.5])});
        const navigationBlocksCorridor=navigationCheck.verified===true&&navigationCheck.blocked===true&&navigationCheck.role==="navigation"&&navigationCheck.objectId===roleIds.navigation[0];
        const inspectionStart=performance.now();inspection=api.spatialInspection.inspect({category:"all"});inspectionMs=Number((performance.now()-inspectionStart).toFixed(3));
        featureRecord=inspection.objects.find(item=>item.id===id)||null;
        roleInventory=[...roleIds.collision,...roleIds.support,...roleIds.navigation,...roleIds.interactions].map(componentId=>inspection.objects.find(item=>item.id===componentId)||null);
        const inspectionEvidence=!!(featureRecord&&roleInventory.every(Boolean)&&inspection.inventoryReconciliation&&inspection.inventoryReconciliation.accountingComplete&&inspection.meshInventory&&inspection.meshInventory.totals.meshes>=roleInventory.length);
        rebuildDefinition=definition(rebuildPosition,rootRotation,2);
        const rebuildStart=performance.now();const rebuilt=await lifecycle.rebuild({id,definition:rebuildDefinition});rebuildMs=Number((performance.now()-rebuildStart).toFixed(3));
        const rebuiltPosition=root.position.toArray();
        const afterFrom=localToWorld([0,0.38,-6]),afterTo=localToWorld([0,0.38,0.5]);
        afterRebuildEntry=api.creatures.resolveStep({from:afterFrom,to:afterTo,up,bodyId:"haven",radius:0.3,height:1.2,support:true,maxRise:0.25,maxDrop:0.25,boundaries:false});
        const rebuiltTraversalPass=!!(rebuilt.rebuilt&&Math.hypot(rebuiltPosition[0]-rebuildPosition[0],rebuiltPosition[1]-rebuildPosition[1],rebuiltPosition[2]-rebuildPosition[2])<1e-6&&afterRebuildEntry&&!afterRebuildEntry.blocked&&afterRebuildEntry.support&&afterRebuildEntry.support.supportId===roleIds.support[0]);
        const checks={
          canonicalParentIdentity:rootIdentity.id==="haven"&&rootIdentity.kind==="body"&&rootIdentity.status==="registered",built:built===true,renderParentConsistent,interiorEntryPass,collisionBlocksBackWall,wallColliderVisible,sharedCollisionProbe:sharedCollisionProbe.pass===true,roofWalkable,doorInteractable,navigationBlocksCorridor,inspectionEvidence,rebuiltTraversalPass
        };
        const pass=Object.values(checks).every(Boolean);
        const evidence={
          schema:"kepler-haven-feature-acceptance-evidence/1",featureId:id,name:"Disposable Haven Ranch Workshop",kind:"building",
          bodyId:"haven",coordinateFrame:"body-local",units:"m",version:2,parentId:"haven",parentIdentity:{id:rootIdentity.id,kind:rootIdentity.kind,status:rootIdentity.status,canonical:rootIdentity.canonical===true},transform:rebuildDefinition.transform,geographicPlacement:{latitudeDegrees:placement.latitudeDegrees,longitudeDegrees:placement.longitudeDegrees,terrainElevationM:placement.terrain.elevationM,slopeDegrees:placement.terrain.slopeDegrees,landform:placement.terrain.landform,region:placement.terrain.region},
          physicalRoleIds:roleIds,checks,spatialInspection:{schema:inspection.schema,counts:inspection.counts,inventoryReconciliation:inspection.inventoryReconciliation,meshInventoryTotals:inspection.meshInventory.totals,featureBounds:featureRecord&&featureRecord.bounds},
          performance:{buildMs,rebuildMs,spatialInspectionMs:inspectionMs,featureMeshCount:roleInventory.length,worldEntitiesBefore:before,worldEntitiesAfterBuild:api.world.size},
          limitations:["Temporary browser acceptance feature only; it is retired before the test ends.","Performance timings are single-run observations, not budgets or statistically stable benchmarks.","Coordinate frame is body-local under a disposable identity body-root; placement uses the authoritative Haven terrain sampler and tangent frame.","AABB inspection is inventory evidence, not triangle-level penetration testing."]
        };
        const retireStart=performance.now();retireResult=await lifecycle.retire(id,{policy:"cascade"});retireMs=Number((performance.now()-retireStart).toFixed(3));retired=retireResult.retired===true;
        const remaining=[...Object.values(roleIds.collision),...roleIds.support,...roleIds.navigation,...roleIds.interactions].some(componentId=>api.world.get(componentId)||api.world.roles.collider.has(componentId)||api.world.roles.support.has(componentId)||api.world.roles.navigation.has(componentId)||api.world.roles.interaction.has(componentId));
        const cleanup=retired&&!api.world.get(id)&&root.parent===null&&roleObjects.every(mesh=>mesh.parent===null)&&api.world.size===before;
        evidence.performance.retireMs=retireMs;evidence.performance.worldEntitiesAfterRetirement=api.world.size;
        evidence.cleanup={retired,remainingRoleRegistrations:remaining,worldRestored:api.world.size===before,bodyRootParent:"haven",featureRootRemoved:root.parent===null};
        return {pass:pass&&cleanup&&!remaining,evidence,checks,buildMs,rebuildMs,retireMs,cleanup:evidence.cleanup,
          movement:{entry,blockedExit,roofObservation,collisionStatsBefore,collisionStatsAfter,sharedCollisionProbe},interactionSnapshot,navigationCheck,spatialInspection:{schema:inspection.schema,counts:inspection.counts,inventoryReconciliation:inspection.inventoryReconciliation},roleInventoryIds:roleInventory.map(item=>item&&item.id)};
      }catch(failure){error=String(failure&&failure.message||failure);return {pass:false,error,built,retired,buildMs,rebuildMs,retireMs,entry,blockedExit,roofObservation,interactionSnapshot,navigationCheck,inspectionSummary:inspection&&{counts:inspection.counts,inventoryReconciliation:inspection.inventoryReconciliation}};}
      finally{
        if(built&&!retired){try{await lifecycle.retire(id,{policy:"cascade"});retired=true;}catch(failure){cleanupError=String(failure&&failure.message||failure);}}
        localStorage.removeItem(identityKey);localStorage.removeItem(originKey);localStorage.removeItem(journalKey);
        if(cleanupError)error=(error?error+"; ":"")+"cleanup: "+cleanupError;
      }
    });
    if(!report.checks.disposableHavenVerticalSlice.pass)
      throw new Error("Disposable Haven construction, traversal, roof, collision, navigation, interaction or evidence acceptance failed.");
    report.checks.disposableHavenVerticalSlice.evidence.runtimeRelease=RELEASE;
    report.checks.disposableHavenVerticalSlice.evidence.source=source;
    report.checks.disposableHavenVerticalSlice.evidence.coverage={
      complete:false,registeredInventoryOnly:true,activeWorldEntityAccountingComplete:report.checks.disposableHavenVerticalSlice.evidence.spatialInspection.inventoryReconciliation.accountingComplete,
      meshInventoryIncluded:true,unregisteredSceneObjects:"excluded",triangleLevelPenetration:"not tested",
      classifications:{measured:["body-local transform","terrain elevation","slope","entity/mesh counts"],observed:["registered roles","actor traversal","interaction query","navigation obstacle query"],inferred:["landform and geographic region from terrain profile"],unverified:["unregistered scene coverage","triangle-level mesh penetration"]}
    };

    const surveyorToggle=page.locator('button[aria-label="Open SpaceTool navigation and spatial inspection"]');
    await page.bringToFront();
    await page.waitForFunction(()=>document.visibilityState==="visible",undefined,{timeout:5000});
    await page.waitForSelector("#kr-world-info",{state:"attached",timeout:30000});
    if(!(await surveyorToggle.isVisible()))throw new Error("Surveyor toggle is not visible in the candidate runtime.");
    await surveyorToggle.click();
    await page.waitForSelector("#kr-surveyor-performance",{state:"visible",timeout:15000});
    await page.locator("#kr-surveyor-use-current").click();
    await page.locator("#kr-surveyor-go-to").click();
    let surveyorNavigationStatus = "";
    try {
      await page.waitForFunction(()=>{
        const status=document.querySelector("#kr-surveyor-go-to-status")?.textContent||"";
        return /^ARRIVED/.test(status)||/^GO TO FAILED:/.test(status);
      },undefined,{timeout:90000});
      surveyorNavigationStatus=await page.locator("#kr-surveyor-go-to-status").innerText();
      report.checks.surveyorNavigation={pass:surveyorNavigationStatus.startsWith("ARRIVED"),status:surveyorNavigationStatus};
    } catch (navigationWaitError) {
      const diagnostics=await page.evaluate(()=>({
        status:document.querySelector("#kr-surveyor-go-to-status")?.textContent||null,
        runtimeStatus:document.querySelector("#kr-status")?.textContent||null,
        visibilityState:document.visibilityState,
        hasFocus:document.hasFocus(),
        readyState:document.readyState,
        cameraNavigation:window.KeplerReach?.cameraNavigation?.snapshot?.()||null,
        runtimeLifecycle:window.KeplerReach?.runtime?.snapshot?.()||null,
        animationFrameProbe:window.__KR_BROWSER_RAF_PROBE__?{...window.__KR_BROWSER_RAF_PROBE__}:null,
        canvas:document.querySelector("canvas")?{width:document.querySelector("canvas").width,height:document.querySelector("canvas").height,rect:(()=>{const r=document.querySelector("canvas").getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};})()}:null
      }));
      report.checks.surveyorNavigation={pass:false,status:diagnostics.status,diagnostics};
      throw new Error("Surveyor navigation did not reach a terminal state: "+JSON.stringify(diagnostics));
    }
    if(!report.checks.surveyorNavigation.pass)throw new Error("Surveyor navigation failed: "+surveyorNavigationStatus);
    const nearbyCount=await page.locator("#kr-surveyor-nearby button").count();
    if(nearbyCount<1)throw new Error("Candidate Surveyor found no nearby registered entities for canonical-ID export acceptance.");
    await page.locator("#kr-surveyor-nearby button").first().click();
    await page.waitForFunction(()=>(document.querySelector("#kr-surveyor-identify-status")?.textContent||"").includes("NEARBY REGISTERED ENTITY"),undefined,{timeout:5000});
    await page.locator("#kr-surveyor-measure").click();
    await page.waitForFunction(()=>document.pointerLockElement===null,undefined,{timeout:5000});
    const surveyCanvas=page.locator("canvas").first(),surveyCanvasBox=await surveyCanvas.boundingBox();
    if(!surveyCanvasBox)throw new Error("Surveyor performance/measurement canvas is not visible.");
    const measurementX=surveyCanvasBox.x+surveyCanvasBox.width/2,measurementY=surveyCanvasBox.y+surveyCanvasBox.height/2;
    const dispatchSurveyPoint=async(x,y)=>page.evaluate(({x,y})=>{
      const canvas=document.querySelector("canvas");if(!canvas)throw new Error("Surveyor canvas unavailable.");
      canvas.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,cancelable:true,clientX:x,clientY:y,pointerId:31,pointerType:"mouse",isPrimary:true,button:0,buttons:1}));
    },{x,y});
    await dispatchSurveyPoint(measurementX,measurementY);
    let surveyMeasurementStatus=await page.locator("#kr-surveyor-measure-status").innerText();
    for(const offset of [64,-64,96,-96,128,-128]){
      if(surveyMeasurementStatus.includes("MEASURED DISTANCE"))break;
      await dispatchSurveyPoint(measurementX+offset,measurementY);
      surveyMeasurementStatus=await page.locator("#kr-surveyor-measure-status").innerText();
    }
    if(!surveyMeasurementStatus.includes("MEASURED DISTANCE"))throw new Error("Candidate Surveyor could not record a distinct two-point world measurement.");
    await page.bringToFront();
    await page.waitForFunction(()=>document.visibilityState==="visible"&&document.hasFocus(),undefined,{timeout:10000});
    const rafBaselinePage=await context.newPage();
    let rafBaseline=null;
    try{
      await rafBaselinePage.goto("about:blank");
      await rafBaselinePage.bringToFront();
      rafBaseline=await rafBaselinePage.evaluate(async()=>{
        const intervals=[];let previous=null;const started=performance.now();
        await new Promise(resolve=>{
          const timeout=setTimeout(()=>resolve(false),10000);
          const tick=now=>{
            if(previous!==null)intervals.push(now-previous);
            previous=now;
            if(intervals.length>=120){clearTimeout(timeout);resolve(true);}
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        const sorted=intervals.slice().sort((a,b)=>a-b);
        return {
          captured:intervals.length,required:120,durationMs:performance.now()-started,
          meanIntervalMs:intervals.length?intervals.reduce((sum,value)=>sum+value,0)/intervals.length:null,
          p95IntervalMs:sorted.length?sorted[Math.min(sorted.length-1,Math.floor(sorted.length*0.95))]:null,
          visibilityState:document.visibilityState,hasFocus:document.hasFocus()
        };
      });
    }catch(error){rafBaseline={error:String(error&&error.message||error)};}
    finally{await rafBaselinePage.close().catch(()=>{});await page.bringToFront();}
    await page.waitForFunction(()=>document.visibilityState==="visible"&&document.hasFocus(),undefined,{timeout:10000});
    report.checks.surveyorPerformanceBrowserState=await page.evaluate(baseline=>({visibilityState:document.visibilityState,hasFocus:document.hasFocus(),readyState:document.readyState,rafBaseline:baseline}),rafBaseline);
    await page.locator("#kr-surveyor-performance").click();
    await page.waitForFunction(()=>{
      const value=document.querySelector("#kr-surveyor-performance-status")?.textContent||"";
      return value.includes("PERFORMANCE CHECK COMPLETE")||value.includes("PERFORMANCE CHECK FAILED");
    },undefined,{timeout:120000});
    const performanceStatus=await page.locator("#kr-surveyor-performance-status").innerText();
    const performanceDiagnostics=await page.evaluate(()=>({
      runtime:window.KeplerReach?.runtime?.snapshot?.()||null,
      cameraNavigation:window.KeplerReach?.cameraNavigation?.snapshot?.()||null,
      browser:{visibilityState:document.visibilityState,hasFocus:document.hasFocus(),readyState:document.readyState},
      animationFrameProbe:window.__KR_BROWSER_RAF_PROBE__?{...window.__KR_BROWSER_RAF_PROBE__}:null
    }));
    report.checks.surveyorPerformance={status:performanceStatus,diagnostics:performanceDiagnostics};
    if(!performanceStatus.includes("PERFORMANCE CHECK COMPLETE"))throw new Error("Candidate Surveyor performance check failed: "+performanceStatus+"; diagnostics="+JSON.stringify(performanceDiagnostics));
    const surveyDownloadPromise=page.waitForEvent("download",{timeout:15000});
    await page.locator("#kr-surveyor-export").click();
    const surveyDownload=await surveyDownloadPromise;
    const surveyExportPath=path.join(OUT,"surveyor-v4-export.json");
    await surveyDownload.saveAs(surveyExportPath);
    const surveyExport=JSON.parse(fs.readFileSync(surveyExportPath,"utf8"));
    surveyExport.source.ciProvenance=source;
    fs.writeFileSync(surveyExportPath,JSON.stringify(surveyExport,null,2)+"\n");
    const perf=surveyExport.performance,perfBudgets=perf&&perf.budgetResults;
    const bodyLocal=surveyExport.selectedObject&&surveyExport.selectedObject.bodyLocalPositionM;
    const surveyorChecks={
      schema:surveyExport.schema==="kepler-haven-survey-record/4",
      source:!!(surveyExport.source&&surveyExport.source.releaseFile===RELEASE_PATH.split(path.sep).slice(-2).join("/")),
      playerFrames:!!(surveyExport.playerLocation&&surveyExport.playerLocation.coordinateFrame==="body-local"&&surveyExport.playerLocation.worldPositionFrame==="world"),
      selectedIdentity:!!(surveyExport.selectedObject&&surveyExport.selectedObject.stableId&&surveyExport.selectedObject.identityResolution==="nearby-registered-entity"&&surveyExport.selectedObject.coordinateFrame==="world"&&surveyExport.selectedObject.bodyLocalCoordinateFrame==="body-local"&&bodyLocal&&Number.isFinite(bodyLocal.x)&&Number.isFinite(bodyLocal.y)&&Number.isFinite(bodyLocal.z)),
      measurementFrames:!!(surveyExport.measurements&&surveyExport.measurements.length===1&&surveyExport.measurements[0].coordinateFrame==="world"&&surveyExport.measurements[0].pointCoordinateFrame==="world"&&surveyExport.measurements[0].pointA.coordinateFrame==="world"&&surveyExport.measurements[0].pointB.coordinateFrame==="world"&&surveyExport.measurements[0].units==="m"),
      coverageClassified:!!(surveyExport.coverage&&surveyExport.coverage.complete===false&&surveyExport.coverage.registeredInventoryOnly===true&&surveyExport.coverage.triangleCollisionValidation===false&&surveyExport.coverage.evidenceClassification&&["measured","observed","inferred","unverified"].every(key=>Array.isArray(surveyExport.coverage.evidenceClassification[key])&&surveyExport.coverage.evidenceClassification[key].length>0)),
      performanceMeasured:!!(perf&&perf.schema==="kepler-surveyor-performance/1"&&perf.off.frameTime.samples===120&&perf.on.frameTime.samples===120&&perf.off.inspectionLatency.samples===5&&perf.on.inspectionLatency.samples===5&&perf.renderer&&perf.world),
      performanceWithinReferenceBudgets:!!(perfBudgets&&perfBudgets.off.within30Hz&&perfBudgets.on.within30Hz&&perfBudgets.off.inspectionWithin100ms&&perfBudgets.on.inspectionWithin100ms)
    };
    report.checks.surveyorEvidence={pass:Object.values(surveyorChecks).every(Boolean),checks:surveyorChecks,selectedStableId:surveyExport.selectedObject&&surveyExport.selectedObject.stableId,measurementM:surveyExport.measurements&&surveyExport.measurements[0]&&surveyExport.measurements[0].distanceM,exportBytes:fs.statSync(surveyExportPath).size};
    report.checks.surveyorPerformance={pass:surveyorChecks.performanceMeasured&&surveyorChecks.performanceWithinReferenceBudgets,environment:perf&&perf.environment,budgets:perf&&perf.budgets,budgetResults:perfBudgets,off:perf&&perf.off,on:perf&&perf.on,delta:perf&&perf.delta};
    if(!report.checks.surveyorEvidence.pass)throw new Error("Surveyor v4 export did not preserve canonical identity, frame labels, coverage or performance evidence: "+JSON.stringify(surveyorChecks));
    if(!report.checks.surveyorPerformance.pass)throw new Error("Surveyor performance measurements exceeded the declared software-browser reference budgets: "+JSON.stringify(report.checks.surveyorPerformance));
    page.once("dialog",dialog=>dialog.accept());
    await page.locator("#kr-surveyor-reset").click();
    await page.waitForFunction(()=>(document.querySelector("#kr-surveyor-identify-status")?.textContent||"").includes("Inspection reset"),undefined,{timeout:10000});
    report.checks.surveyorReset={pass:true};

    report.checks.browserCoordinateTransformAdapter = await page.evaluate(() => {
      const api=window.KeplerReach;
      if(!api.world.coordinates||typeof api.world.coordinates.createAdapter!=="function")return {pass:false,reason:"Browser coordinate adapter API is unavailable."};
      const coordinates=api.world.coordinates.createAdapter();
      const rootTransform={frame:"body-local",positionM:[10,2,-3],rotationQuaternion:[0,0,Math.sin(Math.PI/12),Math.cos(Math.PI/12)],scale:[2,1.5,1]};
      const parentTransform={frame:"object-local",positionM:[1,0.5,-2],rotationQuaternion:[Math.sin(Math.PI/8),0,0,Math.cos(Math.PI/8)],scale:[1,3,1]};
      const childTransform={frame:"object-local",positionM:[1,2,3],rotationQuaternion:[0,Math.sin(Math.PI/10),0,Math.cos(Math.PI/10)],scale:[1,1,1]};
      const features=[
        {id:"coord-root",bodyId:"haven",parentId:null,transform:rootTransform},
        {id:"coord-parent",bodyId:"haven",parentId:"coord-root",transform:parentTransform},
        {id:"coord-child",bodyId:"haven",parentId:"coord-parent",transform:childTransform}
      ];
      const byId=new Map(features.map(feature=>[feature.id,feature]));
      const matrix=coordinates.composeFeatureTransformChain("coord-child",byId);
      const reverse=coordinates.composeFeatureTransformChain("coord-child",new Map(features.slice().reverse().map(feature=>[feature.id,feature])));
      const actual=coordinates.transformPoint(matrix,[0,0,0]);
      const sameOrder=matrix.elements.every((value,index)=>Math.abs(value-reverse.elements[index])<1e-9);
      const rotate=(q,v)=>{
        const [x,y,z,w]=q,[vx,vy,vz]=v;
        const tx=2*(y*vz-z*vy),ty=2*(z*vx-x*vz),tz=2*(x*vy-y*vx);
        return [vx+w*tx+(y*tz-z*ty),vy+w*ty+(z*tx-x*tz),vz+w*tz+(x*ty-y*tx)];
      };
      const apply=(transform,point)=>{
        const scaled=point.map((value,index)=>value*transform.scale[index]);
        const rotated=rotate(transform.rotationQuaternion,scaled);
        return rotated.map((value,index)=>value+transform.positionM[index]);
      };
      const expected=apply(rootTransform,apply(parentTransform,apply(childTransform,[0,0,0])));
      const rootPoint=[3,-4,8],worldPoint=coordinates.bodyLocalToWorld(rootTransform,rootPoint);
      const recovered=coordinates.worldToBodyLocal(rootTransform,worldPoint);
      const geographic=coordinates.geographicToBodyLocal({bodyId:"planet",latitudeDegrees:26.5,longitudeDegrees:-18.75,altitudeM:4,terrainElevationM:6,bodyRadiusM:1000});
      const geographicBack=coordinates.bodyLocalToGeographic({bodyId:"haven",positionM:geographic.positionM,bodyRadiusM:1000,sampleTerrain:()=>({elevationM:6})});
      let crossBodyRejected=false;
      try {
        coordinates.composeFeatureTransformChain("luna-child",new Map([
          ["luna-root",{id:"luna-root",bodyId:"luna",parentId:null,transform:{frame:"body-local",positionM:[0,0,0],rotationQuaternion:[0,0,0,1],scale:[1,1,1]}}],
          ["luna-child",{id:"luna-child",bodyId:"haven",parentId:"luna-root",transform:{frame:"object-local",positionM:[0,0,0],rotationQuaternion:[0,0,0,1],scale:[1,1,1]}}]
        ]));
      } catch(error) { crossBodyRejected=/crosses body IDs/.test(error.message); }
      const close=(a,b)=>Math.abs(a-b)<1e-7;
      const pass=actual.every((value,index)=>close(value,expected[index]))&&sameOrder&&
        recovered.every((value,index)=>close(value,rootPoint[index]))&&
        geographic.bodyId==="haven"&&close(geographicBack.latitudeDegrees,26.5)&&
        close(geographicBack.longitudeDegrees,-18.75)&&close(geographicBack.altitudeM,4)&&crossBodyRejected;
      return {pass,actual,expected,sameOrder,bodyLocalWorldRoundTrip:recovered,geographicRoundTrip:geographicBack,crossBodyRejected};
    });
    if(!report.checks.browserCoordinateTransformAdapter.pass)throw new Error("Integrated browser coordinate/transform adapter failed affine, geographic, or body-scope assertions.");

    report.checks.durableCatalogAuthoritativeTransformReconstruction = await page.evaluate(async () => {
      const api=window.KeplerReach,token="m3-authoritative-chain-"+Date.now().toString(36);
      const originKey="__"+token+"-origins",identityKey="__"+token+"-identities";
      const origins=api.world.coordinates.createSurveyOriginStore({storageKey:originKey});
      const origin=origins.create({originId:token,bodyId:"haven",version:1,latitudeDegrees:0,longitudeDegrees:0,
        altitudeM:0,bodyLocalOriginM:[1000,0,0]});
      const identity=api.world.coordinates.createIdentityAdapter({storageKey:identityKey,surveyOriginStore:origins});
      const coordinates=api.world.coordinates.createAdapter({surveyOriginStore:origins});
      const rootSpec={bodyId:"haven",kind:"body",authoredKey:token+"-root",template:"world-root",parentId:null};
      const rootId=await identity.deterministicId(rootSpec);
      const parentSpec={bodyId:"haven",kind:"district",authoredKey:token+"-parent",template:"district-v1",parentId:rootId};
      const parentId=await identity.deterministicId(parentSpec);
      const enuSpec={bodyId:"haven",kind:"building",authoredKey:token+"-enu",template:"building-v1",parentId:parentId};
      const enuId=await identity.deterministicId(enuSpec);
      const localSpec={bodyId:"haven",kind:"room",authoredKey:token+"-local",template:"room-v1",parentId:parentId};
      const localId=await identity.deterministicId(localSpec);
      const makeObject=(id,position,quaternion=[0,0,0,1],scale=[1,1,1])=>({
        isObject3D:true,name:id,uuid:id,userData:{},position:{x:position[0],y:position[1],z:position[2]},
        worldPosition:position.slice(),worldQuaternion:quaternion.slice(),worldScale:scale.slice(),
        updateWorldMatrix(){},
        getWorldPosition(target){return target.set(...this.worldPosition);},
        getWorldQuaternion(target){return target.set(...this.worldQuaternion);},
        getWorldScale(target){return target.set(...this.worldScale);}
      });
      const root=makeObject(token+"-root-object",[100,40,-10],[0.0342708,0.1534393,-0.0911575,0.9833474],[1.5,1.5,1.5]);
      const parent=makeObject(token+"-parent-object",[110,44,-13],[0.1060205,-0.0342708,0.1435722,0.9833474]);
      const enuObject=makeObject(token+"-enu-object",[0,0,0]);
      const localObject=makeObject(token+"-local-object",[112,47,-9],[0.0497088,0.0994177,0.1491265,0.982551]);
      const make=(id,kind,parentId,coordinateFrame,transform,extra={})=>({
        schema:"kepler-world-feature/1",id,name:id,kind,version:1,parentId,bodyId:"haven",coordinateFrame,units:"m",
        transform,bounds:{frame:coordinateFrame,aabb:{min:[-1,-1,-1],max:[1,1,1]}},
        physical:{collision:[],support:[],navigation:[],interactions:[]},
        lifecycle:{state:"active",removalPolicy:"reject-if-children"},...extra
      });
      const identityTransform=(frame,position=[0,0,0],rotation=[0,0,0,1])=>({frame,positionM:position,rotationQuaternion:rotation,scale:[1,1,1]});
      let registered=[];
      try {
        await identity.register({spec:rootSpec,object:root,definition:make(rootId,"body",null,"body-local",identityTransform("body-local"))});registered.push(rootId);
        await identity.register({spec:parentSpec,object:parent,definition:make(parentId,"district",rootId,"object-local",identityTransform("object-local",[4,2,-3]))});registered.push(parentId);
        const enuRotation=[0,0,Math.sin(Math.PI/8),Math.cos(Math.PI/8)];
        await identity.register({spec:enuSpec,object:enuObject,definition:make(enuId,"building",parentId,"local-enu",identityTransform("local-enu",[12,-7,5],enuRotation),{surveyOrigin:{originId:token,version:1}})});registered.push(enuId);
        await identity.register({spec:localSpec,object:localObject,definition:make(localId,"room",parentId,"object-local",identityTransform("object-local",[2,3,4],[0.0497088,0.0994177,0.1491265,0.982551]))});registered.push(localId);
        const enuMatrix=coordinates.composeRegisteredFeatureTransformChain(enuId,identity);
        const localMatrixBefore=coordinates.composeRegisteredFeatureTransformChain(localId,identity);
        const parentBefore=identity.lookup(parentId).transform.position.slice();
        parent.worldPosition[0]+=6;api.world.refresh();
        const localMatrixAfter=coordinates.composeRegisteredFeatureTransformChain(localId,identity);
        const enuMatrixAfter=coordinates.composeRegisteredFeatureTransformChain(enuId,identity);
        const originBody=origins.toBodyLocal(origin,[12,-7,5]);
        const rootWorld=identity.lookup(rootId).transform;
        const expectedEnu=coordinates.bodyLocalToWorld({position:rootWorld.position,rotationQuaternion:rootWorld.quaternion,scale:rootWorld.scale},originBody);
        const actualEnu=coordinates.transformPoint(enuMatrix,[0,0,0]);
        const actualEnuAfter=coordinates.transformPoint(enuMatrixAfter,[0,0,0]);
        const localBefore=coordinates.transformPoint(localMatrixBefore,[0,0,0]);
        const localAfter=coordinates.transformPoint(localMatrixAfter,[0,0,0]);
        const close=(a,b,t=1e-6)=>Math.abs(a-b)<t;
        const enuStable=actualEnu.every((v,i)=>close(v,expectedEnu[i]))&&actualEnuAfter.every((v,i)=>close(v,expectedEnu[i]));
        const parentAuthoritative=localAfter.some((v,i)=>!close(v,localBefore[i]))&&
          parentBefore.some((v,i)=>!close(v,identity.lookup(parentId).transform.position[i]));
        const determinant=enuMatrix.elements[0]*(enuMatrix.elements[5]*enuMatrix.elements[10]-enuMatrix.elements[6]*enuMatrix.elements[9])-
          enuMatrix.elements[4]*(enuMatrix.elements[1]*enuMatrix.elements[10]-enuMatrix.elements[2]*enuMatrix.elements[9])+
          enuMatrix.elements[8]*(enuMatrix.elements[1]*enuMatrix.elements[6]-enuMatrix.elements[2]*enuMatrix.elements[5]);
        const rootMatrix=coordinates.matrixFromTransform({positionM:rootWorld.position,rotationQuaternion:rootWorld.quaternion,scale:rootWorld.scale});
        const bodyLocalMatrix=rootMatrix.clone().invert().multiply(enuMatrix);
        const qx=enuRotation[0],qy=enuRotation[1],qz=enuRotation[2],qw=enuRotation[3];
        const R=[
          [1-2*(qy*qy+qz*qz),2*(qx*qy-qz*qw),2*(qx*qz+qy*qw)],
          [2*(qx*qy+qz*qw),1-2*(qx*qx+qz*qz),2*(qy*qz-qx*qw)],
          [2*(qx*qz-qy*qw),2*(qy*qz+qx*qw),1-2*(qx*qx+qy*qy)]
        ];
        const B=[[origin.basisBodyLocal.east[0],origin.basisBodyLocal.north[0],origin.basisBodyLocal.up[0]],
          [origin.basisBodyLocal.east[1],origin.basisBodyLocal.north[1],origin.basisBodyLocal.up[1]],
          [origin.basisBodyLocal.east[2],origin.basisBodyLocal.north[2],origin.basisBodyLocal.up[2]]];
        const multiply3=(a,b)=>a.map(row=>b[0].map((_,column)=>row.reduce((sum,value,index)=>sum+value*b[index][column],0)));
        const transpose3=a=>a[0].map((_,column)=>a.map(row=>row[column]));
        const expectedRotation=multiply3(multiply3(B,R),transpose3(B));
        const e=bodyLocalMatrix.elements;
        const actualRotation=[[e[0],e[4],e[8]],[e[1],e[5],e[9]],[e[2],e[6],e[10]]];
        const orientationConjugation=actualRotation.every((row,i)=>row.every((value,j)=>Math.abs(value-expectedRotation[i][j])<1e-6));
        const lunaOrigin=origins.create({originId:token+"-luna-origin",bodyId:"luna",version:1,latitudeDegrees:0,longitudeDegrees:0,
          altitudeM:0,bodyLocalOriginM:[500,0,0]});
        const lunaRootSpec={bodyId:"luna",kind:"body",authoredKey:token+"-luna-root",template:"world-root",parentId:null};
        const lunaRootId=await identity.deterministicId(lunaRootSpec);
        const lunaChildSpec={bodyId:"luna",kind:"district",authoredKey:token+"-luna-child",template:"district-v1",parentId:lunaRootId};
        const lunaChildId=await identity.deterministicId(lunaChildSpec);
        const lunaRoot=makeObject(token+"-luna-root-object",[-500,80,300],[0,Math.sin(0.2),0,Math.cos(0.2)],[0.75,0.75,0.75]);
        const lunaChild=makeObject(token+"-luna-child-object",[0,0,0]);
        await identity.register({spec:lunaRootSpec,object:lunaRoot,definition:make(lunaRootId,"body",null,"body-local",identityTransform("body-local"),{bodyId:"luna"})});registered.push(lunaRootId);
        await identity.register({spec:lunaChildSpec,object:lunaChild,definition:make(lunaChildId,"district",lunaRootId,"local-enu",identityTransform("local-enu",[4,5,6]),{bodyId:"luna",surveyOrigin:{originId:lunaOrigin.originId,version:1}})});registered.push(lunaChildId);
        const lunaMatrix=coordinates.composeRegisteredFeatureTransformChain(lunaChildId,identity);
        const lunaRootWorld=identity.lookup(lunaRootId).transform;
        const lunaBodyPoint=origins.toBodyLocal(lunaOrigin,[4,5,6]);
        const lunaExpected=coordinates.bodyLocalToWorld({position:lunaRootWorld.position,rotationQuaternion:lunaRootWorld.quaternion,scale:lunaRootWorld.scale},lunaBodyPoint);
        const lunaActual=coordinates.transformPoint(lunaMatrix,[0,0,0]);
        const multiBodyRootContext=lunaActual.every((value,index)=>close(value,lunaExpected[index]))&&
          lunaActual.some((value,index)=>!close(value,actualEnu[index]))&&identity.lookup(lunaRootId).metadata.bodyId==="luna";
        let parentMismatchRejected=false;
        const tamperedCatalog=JSON.parse(localStorage.getItem(identityKey));
        tamperedCatalog.records.find(record=>record.id===localId).parentId=rootId;
        localStorage.setItem(identityKey,JSON.stringify(tamperedCatalog));
        const tamperedIdentity=api.world.identity.create({storageKey:identityKey});
        try { coordinates.composeRegisteredFeatureTransformChain(localId,tamperedIdentity); } catch(error) {
          parentMismatchRejected=/logical parent differs/.test(error.message);
        }
        return {pass:enuStable&&parentAuthoritative&&Number.isFinite(determinant)&&determinant>0&&orientationConjugation&&multiBodyRootContext&&parentMismatchRejected,
          enuStableRelativeToCanonicalBody:enuStable,expectedEnu,actualEnu,actualEnuAfter,
          parentTransformReadFromOneWorld:parentAuthoritative,localBefore,localAfter,determinant,
          orientationConjugation,expectedBodyLocalRotation:expectedRotation,actualBodyLocalRotation:actualRotation,
          multiBodyRootContext,lunaExpected,lunaActual,lunaBodyRootWorldTransform:lunaRootWorld,
          parentMismatchRejected,bodyRootWorldTransform:rootWorld};
      } finally {
        for(const id of registered.reverse())identity.remove(id);
        // Plain test doubles expose authoritative Three.js-compatible transform snapshots;
        // no global THREE symbol or render hierarchy is required for this registry test.
        localStorage.removeItem(originKey);localStorage.removeItem(identityKey);
      }
    });
    if(!report.checks.durableCatalogAuthoritativeTransformReconstruction.pass)
      throw new Error("Durable identity catalog to authoritative One World transform reconstruction failed.");

    const identityToken = "m3-browser-identity-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
    const identityStorageKey = "__m3_identity_acceptance_" + identityToken;
    const rootSpec = { bodyId: "haven", kind: "body", authoredKey: identityToken + "-root", template: "world-root", parentId: null };
    const childSpec = { bodyId: "haven", kind: "district", authoredKey: identityToken + "-child", template: "district-v1", parentId: deterministicFeatureId(rootSpec) };
    const expectedRootId = deterministicFeatureId(rootSpec), expectedChildId = deterministicFeatureId(childSpec);
    report.checks.browserIdentityReload = await page.evaluate(async ({ rootSpec, childSpec, storageKey, expectedRootId, expectedChildId }) => {
      const api = window.KeplerReach, adapter = api.world.identity.create({ storageKey });
      const rootObject = { name: "M3 identity persistence root", uuid: storageKey + "-root" };
      const childObject = { name: "M3 identity persistence child", uuid: storageKey + "-child" };
      const makeSemanticFeature = (id, kind, parentId) => ({
  schema: "kepler-world-feature/1", id, name: id, kind, version: 1, parentId, bodyId: "haven",
  coordinateFrame: "body-local", units: "m",
  transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
  bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
  physical: { collision: [], support: [], navigation: [], interactions: [] },
  lifecycle: { state: "active", removalPolicy: "cascade" }
});
      const rootDefinition = makeSemanticFeature(expectedRootId, "body", null);
      const childDefinition = makeSemanticFeature(expectedChildId, "district", expectedRootId);
      const root = await adapter.register({ spec: rootSpec, object: rootObject, definition: rootDefinition });
      const child = await adapter.register({ spec: childSpec, object: childObject, definition: childDefinition });
      const catalog = JSON.parse(localStorage.getItem(storageKey));
      return { pass: root.entity.id === expectedRootId && child.entity.id === expectedChildId &&
        child.entity.parentId === expectedRootId && child.entity.logicalParentId === expectedRootId &&
        root.reservation.status === "registered" && child.reservation.status === "registered" &&
        catalog.records.length === 2 && catalog.records.every(record => record.status === "registered"),
        rootId: root.entity.id, childId: child.entity.id, logicalParentId: child.entity.parentId,
        renderParentId: child.entity.renderParentId, catalogCount: catalog.records.length };
    }, { rootSpec, childSpec, storageKey: identityStorageKey, expectedRootId, expectedChildId });
    if (!report.checks.browserIdentityReload.pass) throw new Error("Browser identity adapter failed initial One World registration or durable reservation.");

    report.checks.browserIdentityRetirement = await page.evaluate(async () => {
      const api = window.KeplerReach;
      const token = "m3-retirement-" + Date.now().toString(36);
      let failWrites = false;
      const storage = {
        getItem(key) { return localStorage.getItem(key); },
        setItem(key, value) { if (failWrites) throw new Error("simulated browser retirement storage failure"); localStorage.setItem(key, value); }
      };
      const adapter = api.world.identity.create({ storageKey: token, storage });
      const rootSpec = { bodyId:"haven", kind:"body", authoredKey:token+"-root", template:"world-root", parentId:null };
      const rootId = await adapter.deterministicId(rootSpec);
      const childSpec = { bodyId:"haven", kind:"district", authoredKey:token+"-child", template:"district-v1", parentId:rootId };
      const childId = await adapter.deterministicId(childSpec);
      const makeFeature = (id, kind, parentId) => ({
        schema:"kepler-world-feature/1", id, name:id, kind, version:1, parentId, bodyId:"haven",
        coordinateFrame:"body-local", units:"m",
        transform:{frame:"body-local",positionM:[0,0,0],rotationQuaternion:[0,0,0,1],scale:[1,1,1]},
        bounds:{frame:"body-local",aabb:{min:[-1,-1,-1],max:[1,1,1]}},
        physical:{collision:[],support:[],navigation:[],interactions:[]},
        lifecycle:{state:"active",removalPolicy:"reject-if-children"}
      });
      await adapter.register({spec:rootSpec,object:{name:"retirement root"},definition:makeFeature(rootId,"body",null)});
      await adapter.register({spec:childSpec,object:{name:"retirement child"},definition:makeFeature(childId,"district",rootId)});
      let parentRejected = false;
      try { adapter.retire(rootId); } catch (error) { parentRejected = /non-retired logical children/.test(error.message); }
      failWrites = true;
      let storageRejected = false;
      try { adapter.retire(childId); } catch (error) { storageRejected = /simulated browser retirement storage failure/.test(error.message); }
      const afterFailure = adapter.getReservation(childId);
      const entityAfterFailure = adapter.lookup(childId);
      failWrites = false;
      const retiredChild = adapter.retire(childId);
      const childRemoved = adapter.lookup(childId) === null;
      const retiredRoot = adapter.retire(rootId);
      const rootRemoved = adapter.lookup(rootId) === null;
      return {
        pass: parentRejected && storageRejected && afterFailure.status === "registered" &&
          !!entityAfterFailure && retiredChild.status === "retired" && childRemoved &&
          retiredRoot.status === "retired" && rootRemoved,
        parentRejected, storageRejected, statusAfterFailure:afterFailure.status,
        entityPreservedAfterFailure:!!entityAfterFailure, childRemoved, rootRemoved,
        finalStatuses:[adapter.getReservation(rootId).status,adapter.getReservation(childId).status],
        storageKey:token, rootSpec, childSpec, rootId, childId
      };
    });
    if (!report.checks.browserIdentityRetirement.pass) throw new Error("Browser identity retirement was not leaf-safe and durable-before-removal.");

    await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForFunction(() => !!window.KeplerReach, undefined, { timeout: 120000 }).catch(() => {});
    const reloadedIdentityReady = await page.evaluate(() => !!(window.KeplerReach && window.KeplerReach.world &&
      window.KeplerReach.world.identity && typeof window.KeplerReach.world.identity.create === "function" &&
      window.KeplerReach.world.coordinates && typeof window.KeplerReach.world.coordinates.createSurveyOriginStore === "function"));
    await page.evaluate(value => { window.__KR_M4_PREVIOUS_IDENTITY_READY__ = value; }, reloadedIdentityReady);
    await page.evaluate(() => { if (window.KeplerReach && typeof window.KeplerReach.destroy === "function") window.KeplerReach.destroy(); });
    await page.evaluate(() => {
      const records = [];
      const nativeAdd = window.addEventListener;
      const nativeRemove = window.removeEventListener;
      window.addEventListener = function(type, listener, options) {
        if (type === "resize" || type === "orientationchange") records.push({ type, listener, name: listener && listener.name || "", removed: false });
        return nativeAdd.call(this, type, listener, options);
      };
      window.removeEventListener = function(type, listener, options) {
        const record = records.findLast(item => item.type === type && item.listener === listener && !item.removed);
        if (record) record.removed = true;
        return nativeRemove.call(this, type, listener, options);
      };
      window.__KR_M4_TEARDOWN_PROBE__ = {
        records,
        restore() { window.addEventListener = nativeAdd; window.removeEventListener = nativeRemove; }
      };
    });
    await page.addScriptTag({ path: RELEASE_PATH });
    await page.waitForFunction(expected => {
      const api=window.KeplerReach;
      return !!(api&&api.version===expected&&api.destroy&&api.world&&api.world.identity&&
        api.world.features&&typeof api.world.features.createLifecycleAdapter==="function"&&
        api.world.render&&typeof api.world.render.createBoxMesh==="function"&&
        api.physics&&api.physics.time&&api.physics.time.authorityClient);
    }, RELEASE, { timeout: 180000 });
    await page.waitForFunction(() => {
      const live=window.KeplerReach&&window.KeplerReach.live&&window.KeplerReach.live.session;
      return !!(live&&typeof live.snapshot==="function"&&live.snapshot().ready);
    }, undefined, { timeout: 120000 }).catch(() => {});
    report.checks.browserRuntimeReload = await page.evaluate(expected => ({
      pass:!!(window.KeplerReach&&window.KeplerReach.version===expected),
      previousIdentityApiReady:!!window.__KR_M4_PREVIOUS_IDENTITY_READY__,
      version:window.KeplerReach&&window.KeplerReach.version
    }), RELEASE);
    report.checks.browserSurveyOriginReload = await page.evaluate(({storageKey,originId,lunaOriginId,enu}) => {
      const api=window.KeplerReach;
      if(!api.world.coordinates||typeof api.world.coordinates.createSurveyOriginStore!=="function")return {pass:false,reason:"Survey-origin API missing after reload."};
      const store=api.world.coordinates.createSurveyOriginStore({storageKey});
      const origin=store.get(originId,1);
      const restored=origin?store.toEnu(origin,store.toBodyLocal(origin,enu)):null;
      const pass=!!origin&&origin.bodyId==="haven"&&Array.isArray(restored)&&restored.every((value,index)=>Math.abs(value-enu[index])<1e-8);
      const luna=store.get(lunaOriginId,1);
      localStorage.removeItem(storageKey);
      return {pass,originRecovered:!!origin,lunaOriginRecovered:!!luna,roundTrip:restored,storageClean:localStorage.getItem(storageKey)===null};
    }, {storageKey:report.checks.browserSurveyOriginPersistence.originStorageKey,
      originId:report.checks.browserSurveyOriginPersistence.originId,
      lunaOriginId:report.checks.browserSurveyOriginPersistence.originId+"-luna",enu:[12.5,-7.25,3.5]});
    if(!report.checks.browserSurveyOriginReload.pass)throw new Error("Persisted Haven/Luna survey origins did not survive a full browser page reload.");

    report.checks.browserIdentityRetirementReload = await page.evaluate(async ({ storageKey, rootSpec, childSpec, rootId, childId }) => {
      const adapter = window.KeplerReach.world.identity.create({ storageKey });
      const root = adapter.getReservation(rootId), child = adapter.getReservation(childId);
      let rootReuseRejected = false, childReuseRejected = false;
      try { await adapter.reserve(rootSpec); } catch (error) { rootReuseRejected = /never be reused/.test(error.message); }
      try { await adapter.reserve(childSpec); } catch (error) { childReuseRejected = /never be reused/.test(error.message); }
      const pass = root && child && root.status === "retired" && child.status === "retired" &&
        rootReuseRejected && childReuseRejected && adapter.lookup(rootId) === null && adapter.lookup(childId) === null;
      localStorage.removeItem(storageKey);
      return { pass:!!pass, rootStatus:root && root.status, childStatus:child && child.status,
        rootReuseRejected, childReuseRejected, entitiesAbsent:adapter.lookup(rootId) === null && adapter.lookup(childId) === null };
    }, report.checks.browserIdentityRetirement);
    if (!report.checks.browserIdentityRetirementReload.pass) throw new Error("Browser retirement tombstones did not survive page reload or prevent ID reuse.");
    const reloadedIdentity = await page.evaluate(async ({ rootSpec, childSpec, storageKey, expectedRootId, expectedChildId }) => {
      const api = window.KeplerReach, adapter = api.world.identity.create({ storageKey });
      const before = adapter.list();
      const rootObject = { name: "M3 identity persistence root after reload", uuid: storageKey + "-root-reloaded" };
      const childObject = { name: "M3 identity persistence child after reload", uuid: storageKey + "-child-reloaded" };
      const makeFeature = (id, kind, parentId) => ({
        schema: "kepler-world-feature/1", id, name: id, kind, version: 1, parentId, bodyId: "haven",
        coordinateFrame: "body-local", units: "m",
        transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
        bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
        physical: { collision: [], support: [], navigation: [], interactions: [] },
        lifecycle: { state: "active", removalPolicy: "cascade" }
      });
      const root = await adapter.register({ spec: rootSpec, object: rootObject, definition: makeFeature(expectedRootId, "body", null) });
      const child = await adapter.register({ spec: childSpec, object: childObject, definition: makeFeature(expectedChildId, "district", expectedRootId) });
      const rootFound = adapter.lookup(expectedRootId), childFound = adapter.lookup(expectedChildId);
      const removedChild = adapter.remove(expectedChildId), removedRoot = adapter.remove(expectedRootId);
      localStorage.removeItem(storageKey);
      return { pass: before.length === 2 && root.reservation.reused && child.reservation.reused &&
        root.entity.id === expectedRootId && child.entity.id === expectedChildId &&
        rootFound && childFound && childFound.parentId === expectedRootId &&
        removedChild && removedRoot && adapter.lookup(expectedRootId) === null &&
        localStorage.getItem(storageKey) === null,
        reservationsRecovered: before.length, rootReused: root.reservation.reused,
        childReused: child.reservation.reused, parentId: childFound && childFound.parentId,
        removedChild, removedRoot, storageClean: localStorage.getItem(storageKey) === null,
        worldSizeAfterCleanup: api.world.size };
    }, { rootSpec, childSpec, storageKey: identityStorageKey, expectedRootId, expectedChildId });
    report.checks.browserIdentityReload = { ...report.checks.browserIdentityReload, ...reloadedIdentity,
      pass: report.checks.browserIdentityReload.pass && reloadedIdentity.pass };
    if (!report.checks.browserIdentityReload.pass) throw new Error("Browser identity reservations did not survive reload and re-register through One World.");

    const parityFeature = (id, kind, parentId, overrides = {}) => ({
      schema: "kepler-world-feature/1", id, name: id, kind, version: 1, parentId, bodyId: "haven",
      coordinateFrame: "body-local", units: "m",
      transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
      bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
      physical: { collision: [], support: [], navigation: [], interactions: [] },
      lifecycle: { state: "active", removalPolicy: "cascade" },
      ...overrides
    });
    const parityRoot = () => parityFeature("haven.body.root", "body", null);
    const parityChild = (id = "haven.district.child", overrides = {}) => parityFeature(id, "district", "haven.body.root", overrides);
    const parityCases = [
      { name: "valid-root-child", features: [parityRoot(), parityChild()] },
      { name: "local-enu-valid-survey-origin", features: [parityRoot(), parityChild("haven.district.enu", {
        coordinateFrame: "local-enu", surveyOrigin: { originId: "haven.survey.origin.1", version: 1 },
        transform: { frame: "local-enu", positionM: [10,20,30], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
        bounds: { frame: "local-enu", aabb: { min: [-2,-2,-2], max: [2,2,2] } }
      })] },
      { name: "survey-origin-required", features: [parityRoot(), parityChild("haven.district.enu-missing", {
        coordinateFrame: "local-enu",
        transform: { frame: "local-enu", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
        bounds: { frame: "local-enu", aabb: { min: [-1,-1,-1], max: [1,1,1] } }
      })] },
      { name: "survey-origin-frame-and-shape", features: [parityRoot(), parityChild("haven.district.bad-origin", {
        surveyOrigin: { originId: "BAD ID", version: 0, unexpected: true }
      })] },
      { name: "valid-oriented-bounds", features: [parityRoot(), parityChild("haven.district.obb", {
        bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] },
          obb: { centerM: [0,0,0], halfExtentsM: [1,2,3], rotationQuaternion: [0,0,0,1] } }
      })] },
      { name: "invalid-oriented-bounds", features: [parityRoot(), parityChild("haven.district.bad-obb", {
        bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] },
          obb: { centerM: [0,0,0], halfExtentsM: [1,0,3], rotationQuaternion: [0,0,0,2], extra: true } }
      })] },
      { name: "physical-component-owner-valid", features: [
        parityFeature("haven.body.root", "body", null, { physical: { collision: [{ id: "haven.component.collider", role: "solid", ownerId: "haven.body.root", required: true }], support: [], navigation: [], interactions: [] } }),
        parityChild()
      ] },
      { name: "physical-component-duplicates-and-dangling-owner", features: [
        parityFeature("haven.body.root", "body", null, { physical: { collision: [{ id: "haven.component.duplicate", role: "solid", ownerId: "haven.missing.owner" }], support: [], navigation: [], interactions: [] } }),
        parityChild("haven.district.components", { physical: { collision: [{ id: "haven.component.duplicate", role: "solid", ownerId: "haven.body.root", extra: true }], support: [], navigation: [], interactions: [] } })
      ] },
      { name: "physical-role-and-required-shape", features: [parityRoot(), parityChild("haven.district.bad-physical", {
        physical: { collision: "not-an-array", support: [], navigation: [], interactions: [], extra: [] }
      })] },
      { name: "lifecycle-invalid", features: [parityRoot(), parityChild("haven.district.bad-life", {
        lifecycle: { state: "deleted", removalPolicy: "teleport", transactionId: "" }
      })] },
      { name: "parent-cycle", features: [parityRoot(), parityChild("haven.district.alpha", { parentId: "haven.district.beta" }),
        parityChild("haven.district.beta", { parentId: "haven.district.alpha" })] },
      { name: "cross-body-parent", features: [parityRoot(), parityChild("luna.district.cross", { bodyId: "luna" })] },
      { name: "missing-body-root", features: [parityChild("haven.district.orphan-root", { parentId: null })] },
      { name: "duplicate-body-root", features: [parityRoot(), parityFeature("haven.body.second", "body", null)] }
    ];
    const ruleCase = (name, mutate) => {
      const features = [parityRoot(), parityChild("haven.district.rule-" + name)];
      mutate(features[1], features);
      return { name: "rule-" + name, features };
    };
    const localEnu = (feature, origin = { originId: "haven.survey.origin.2", version: 1 }) => {
      feature.coordinateFrame = "local-enu";
      feature.surveyOrigin = origin;
      feature.transform.frame = "local-enu";
      feature.bounds.frame = "local-enu";
    };
    parityCases.push(
      { name: "catalog-not-array", features: null },
      { name: "feature-not-object", features: [null] },
      ruleCase("required-field", feature => { delete feature.name; }),
      ruleCase("unknown-field", feature => { feature.extraField = true; }),
      ruleCase("schema-version", feature => { feature.schema = "kepler-world-feature/99"; }),
      ruleCase("template-string", feature => { feature.template = "  "; }),
      ruleCase("seed-integer", feature => { feature.seed = 1.5; }),
      ruleCase("metadata-object", feature => { feature.metadata = []; }),
      ruleCase("stable-id-format", feature => { feature.id = "X"; }),
      ruleCase("name-required", feature => { feature.name = " "; }),
      ruleCase("kind-allowed", feature => { feature.kind = "spaceship"; }),
      ruleCase("version-positive-integer", feature => { feature.version = 0; }),
      ruleCase("parent-id-format", feature => { feature.parentId = "x"; }),
      { name: "body-id-allowed", features: [
        parityFeature("haven.body.rule-body", "body", null, { bodyId: "mars" }),
        parityFeature("haven.district.rule-body-child", "district", "haven.body.rule-body", { bodyId: "mars" })
      ] },
      ruleCase("frame-allowed", feature => { feature.coordinateFrame = "galactic"; }),
      ruleCase("units-meters", feature => { feature.units = "feet"; }),
      ruleCase("survey-origin-id", feature => { localEnu(feature, { originId: "bad id", version: 1 }); }),
      ruleCase("survey-origin-version", feature => { localEnu(feature, { originId: "haven.survey.origin.2", version: 0 }); }),
      ruleCase("transform-object", feature => { feature.transform = null; }),
      ruleCase("transform-frame", feature => { feature.transform.frame = "galactic"; }),
      ruleCase("frame-mismatch", feature => { feature.coordinateFrame = "world"; }),
      ruleCase("finite-position", feature => { feature.transform.positionM = [0, Infinity, 0]; }),
      ruleCase("normalized-quaternion", feature => { feature.transform.rotationQuaternion = [0, 0, 0, 2]; }),
      ruleCase("positive-scale", feature => { feature.transform.scale = [1, 0, 1]; }),
      ruleCase("bounds-object", feature => { feature.bounds = null; }),
      ruleCase("bounds-frame", feature => { feature.bounds.frame = "galactic"; }),
      ruleCase("bounds-frame-mismatch", feature => { feature.bounds.frame = "world"; }),
      ruleCase("finite-aabb", feature => { feature.bounds.aabb = { min: [0, 0], max: [1, 1, 1] }; }),
      ruleCase("ordered-aabb", feature => { feature.bounds.aabb = { min: [2, 0, 0], max: [1, 1, 1] }; }),
      ruleCase("physical-object", feature => { feature.physical = null; }),
      ruleCase("component-object", feature => { feature.physical.collision = [null]; }),
      ruleCase("component-id-format", feature => { feature.physical.collision = [{ id: "x", role: "solid", ownerId: feature.id }]; }),
      ruleCase("component-role", feature => { feature.physical.collision = [{ id: "haven.component.role", role: " ", ownerId: feature.id }]; }),
      ruleCase("component-owner-id", feature => { feature.physical.collision = [{ id: "haven.component.owner", role: "solid", ownerId: "x" }]; }),
      ruleCase("component-required-boolean", feature => { feature.physical.collision = [{ id: "haven.component.required", role: "solid", ownerId: feature.id, required: "yes" }]; }),
      ruleCase("lifecycle-object", feature => { feature.lifecycle = null; }),
      ruleCase("lifecycle-state", feature => { feature.lifecycle.state = "deleted"; }),
      ruleCase("removal-policy", feature => { feature.lifecycle.removalPolicy = "teleport"; }),
      ruleCase("transaction-id", feature => { feature.lifecycle.transactionId = " "; }),
      { name: "duplicate-feature-id", features: [parityRoot(), parityChild("haven.district.duplicate"), parityChild("haven.district.duplicate")] },
      { name: "root-kind", features: [parityFeature("haven.region.bad-root", "region", null), parityChild("haven.district.under-bad-root", { parentId: "haven.region.bad-root" })] },
      { name: "body-parent", features: [parityRoot("unused"), parityChild()] },
      { name: "self-parent", features: [parityRoot(), parityChild("haven.district.self", { parentId: "haven.district.self" })] },
      { name: "missing-parent", features: [parityRoot(), parityChild("haven.district.missing", { parentId: "haven.region.absent" })] }
    );
    parityCases[parityCases.length - 3].features[0].parentId = "haven.district.child";
    const parityExpected = parityCases.map(testCase => ({
      name: testCase.name,
      valid: validateNodeFeatureCatalog(testCase.features).valid,
      featureCount: validateNodeFeatureCatalog(testCase.features).featureCount,
      errors: validateNodeFeatureCatalog(testCase.features).errors
    }));
    report.checks.browserSemanticValidator = await page.evaluate(({ parityCases, parityExpected }) => {
      const adapter = window.KeplerReach.world.identity.create({ storageKey: "__m3_semantic_validator_probe__" });
      const actual = parityCases.map(testCase => {
        const result = adapter.validateCatalog(testCase.features);
        return { name: testCase.name, valid: result.valid, featureCount: result.featureCount, errors: result.errors };
      });
      const stable = value => JSON.stringify(value);
      const comparisons = actual.map((result, index) => ({
        name: result.name,
        pass: stable(result) === stable(parityExpected[index]),
        browserValid: result.valid,
        nodeValid: parityExpected[index].valid,
        browserRuleIds: result.errors.map(error => error.ruleId),
        nodeRuleIds: parityExpected[index].errors.map(error => error.ruleId)
      }));
      return {
        pass: comparisons.every(item => item.pass),
        caseCount: comparisons.length,
        parityPassCount: comparisons.filter(item => item.pass).length,
        comparisons,
        firstMismatch: comparisons.find(item => !item.pass) || null
      };
    }, { parityCases, parityExpected });
    if (!report.checks.browserSemanticValidator.pass) throw new Error("Browser semantic validator diverged from the canonical Node validator across the parity fixture matrix.");

    const guardRootSpec = { bodyId: "haven", kind: "body", authoredKey: "guard-root", template: "world-root", parentId: null };
    const guardRootId = deterministicFeatureId(guardRootSpec);
    const guardChildSpec = { bodyId: "haven", kind: "district", authoredKey: "guard-child", template: "district-v1", parentId: guardRootId };
    const guardChildId = deterministicFeatureId(guardChildSpec);
    report.checks.browserSemanticRegistrationGuard = await page.evaluate(async ({ guardRootSpec, guardRootId, guardChildSpec, guardChildId }) => {
      const api = window.KeplerReach;
      const storageKey = "__m3_semantic_registration_guard__";
      localStorage.removeItem(storageKey);
      const adapter = api.world.identity.create({ storageKey });
      const makeFeature = (id, kind, parentId) => ({
        schema: "kepler-world-feature/1", id, name: id, kind, version: 1, parentId, bodyId: "haven",
        coordinateFrame: "body-local", units: "m",
        transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
        bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
        physical: { collision: [], support: [], navigation: [], interactions: [] },
        lifecycle: { state: "active", removalPolicy: "cascade" }
      });
      const rootDefinition = makeFeature(guardRootId, "body", null);
      const rootObject = { name: "semantic guard root", uuid: storageKey + "-root" };
      const root = await adapter.register({ spec: guardRootSpec, object: rootObject, definition: rootDefinition });
      const badDefinition = makeFeature(guardChildId, "district", guardRootId);
      badDefinition.transform.rotationQuaternion = [0, 0, 0, 2];
      const beforeCatalog = JSON.stringify(adapter.list());
      const beforeWorldSize = api.world.size;
      let invalidRejected = false, mismatchRejected = false;
      try {
        await adapter.register({ spec: guardChildSpec, object: { name: "invalid child", uuid: storageKey + "-invalid" }, definition: badDefinition });
      } catch (_) { invalidRejected = true; }
      const afterInvalidCatalog = JSON.stringify(adapter.list());
      const afterInvalidWorldSize = api.world.size;
      const mismatchDefinition = makeFeature("haven.district.wrong-id", "district", guardRootId);
      try {
        await adapter.register({ spec: guardChildSpec, object: { name: "mismatched child", uuid: storageKey + "-mismatch" }, definition: mismatchDefinition });
      } catch (_) { mismatchRejected = true; }
      const afterMismatchCatalog = JSON.stringify(adapter.list());
      const afterMismatchWorldSize = api.world.size;
      const rootRemoved = adapter.remove(guardRootId);
      localStorage.removeItem(storageKey);
      return {
        pass: root.reservation.status === "registered" && invalidRejected && mismatchRejected &&
          beforeCatalog === afterInvalidCatalog && afterInvalidCatalog === afterMismatchCatalog &&
          beforeWorldSize === afterInvalidWorldSize && afterInvalidWorldSize === afterMismatchWorldSize &&
          adapter.lookup(guardChildId) === null && rootRemoved && localStorage.getItem(storageKey) === null,
        invalidRejected, mismatchRejected,
        invalidCatalogUnchanged: beforeCatalog === afterInvalidCatalog,
        mismatchCatalogUnchanged: afterInvalidCatalog === afterMismatchCatalog,
        invalidWorldUnchanged: beforeWorldSize === afterInvalidWorldSize,
        mismatchWorldUnchanged: afterInvalidWorldSize === afterMismatchWorldSize,
        childAbsent: adapter.lookup(guardChildId) === null, rootRemoved,
        storageClean: localStorage.getItem(storageKey) === null
      };
    }, { guardRootSpec, guardRootId, guardChildSpec, guardChildId });
    if (!report.checks.browserSemanticRegistrationGuard.pass) throw new Error("Invalid semantic registration mutated persistent identity state or One World.");

    report.checks.browserRegistrationRollback = await page.evaluate(async () => {
      const api = window.KeplerReach;
      const scenarios = [];
      for (const failAt of [1, 2, 3]) {
        const storageKey = "__m3_registration_rollback_" + failAt + "__";
        localStorage.removeItem(storageKey);
        let writes = 0, failed = false;
        const failingStorage = {
          getItem(key) { return localStorage.getItem(key); },
          setItem(key, value) {
            writes += 1;
            if (!failed && writes === failAt) {
              failed = true;
              throw new Error("simulated durable-storage quota failure at write " + failAt);
            }
            localStorage.setItem(key, value);
          }
        };
        const authoredKey = "rollback-root-" + failAt;
        const spec = { bodyId: "haven", kind: "body", authoredKey, template: "world-root", parentId: null };
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(["haven", "body", "world-root", authoredKey])));
        const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("").slice(0, 32);
        const id = "haven.body." + hex;
        const definition = {
          schema: "kepler-world-feature/1", id, name: "rollback root " + failAt, kind: "body", version: 1, parentId: null, bodyId: "haven",
          coordinateFrame: "body-local", units: "m",
          transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
          bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
          physical: { collision: [], support: [], navigation: [], interactions: [] },
          lifecycle: { state: "active", removalPolicy: "cascade" }
        };
        const adapter = api.world.identity.create({ storageKey, storage: failingStorage });
        let rejected = false, message = "";
        try { await adapter.register({ spec, object: { name: "rollback root " + failAt, uuid: storageKey + "-object" }, definition }); }
        catch (error) { rejected = true; message = String(error && error.message || error); }
        const records = adapter.list();
        const reservation = records.find(record => record.id === id);
        const worldAbsent = api.world.get(id) === null;
        const reservationAbsent = !reservation;
        const reservationRecoverable = !!reservation && reservation.status === "reserved" && !!reservation.definition;
        let retryAfterReload = null;
        if (failAt === 3 && reservationRecoverable && worldAbsent) {
          const recoveredAdapter = api.world.identity.create({ storageKey, storage: failingStorage });
          try {
            const recovered = await recoveredAdapter.register({
              spec,
              object: { name: "rollback root " + failAt, uuid: storageKey + "-object" },
              definition
            });
            retryAfterReload = {
              succeeded: true,
              status: recovered.reservation.status,
              reused: recovered.reused,
              worldPresent: api.world.get(id) !== null,
              reservationRegistered: recoveredAdapter.getReservation(id).status === "registered"
            };
          } catch (error) {
            retryAfterReload = { succeeded: false, message: String(error && error.message || error) };
          }
        }
        const retryRecovered = failAt !== 3 || !!retryAfterReload && retryAfterReload.succeeded &&
          retryAfterReload.status === "registered" && retryAfterReload.worldPresent && retryAfterReload.reservationRegistered;
        const expectedState = failAt === 3 ? reservationRecoverable : reservationAbsent;
        const expectedWrites = failAt === 1 ? 1 : 3;
        const pass = rejected && failed && writes >= expectedWrites && worldAbsent && expectedState && retryRecovered;
        if (failAt === 3 && retryAfterReload && retryAfterReload.worldPresent) api.world.remove(id);
        localStorage.removeItem(storageKey);
        scenarios.push({ failAt, pass, rejected, writes, worldAbsent, reservationAbsent, reservationRecoverable, retryRecovered, retryAfterReload, message });
      }
      return { pass: scenarios.length === 3 && scenarios.every(item => item.pass), scenarios };
    });
    if (!report.checks.browserRegistrationRollback.pass) throw new Error("Browser identity registration did not roll back One World after durable status persistence failed.");

    
    const fixture = await page.evaluate(() => {
      const api = window.KeplerReach;
      const token = "m3-browser-acceptance-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
      const parentId = token + "-parent";
      const childId = token + "-child";
      api.world.register({ name: parentId, uuid: token + "-parent-object" }, {
        id: parentId, kind: "m3-acceptance-fixture", persistence: "session",
        metadata: { m3AcceptanceFixture: true, role: "parent" }
      });
      api.world.register({ name: childId, uuid: token + "-child-object" }, {
        id: childId, kind: "m3-acceptance-fixture", parentId, persistence: "session",
        metadata: { m3AcceptanceFixture: true, role: "child", logicalParentId: parentId }
      });
      return { parentId, childId, parent: api.world.get(parentId), child: api.world.get(childId), worldSizeAfter: api.world.size };
    });
    fixtureIds = [fixture.childId, fixture.parentId];
    report.checks.oneWorldRegistration = {
      pass: fixture.parent && fixture.parent.id === fixture.parentId && fixture.child &&
        fixture.child.id === fixture.childId && fixture.child.parentId === fixture.parentId &&
        fixture.child.logicalParentId === fixture.parentId,
      parent: fixture.parent, child: fixture.child
    };
    if (!report.checks.oneWorldRegistration.pass) throw new Error("Disposable fixtures did not round-trip through One World.");

    report.checks.duplicateIdentityRejected = await page.evaluate(parentId => {
      try {
        window.KeplerReach.world.register({ name: parentId, uuid: "different-object" }, { id: parentId, kind: "m3-acceptance-fixture", persistence: "session" });
        return { pass: false, error: "duplicate ID was accepted" };
      } catch (error) {
        return { pass: String(error && error.message || error).includes("already owned by a different object"), message: String(error && error.message || error) };
      }
    }, fixture.parentId);
    if (!report.checks.duplicateIdentityRejected.pass) throw new Error("One World accepted a duplicate ID bound to a different object.");

    report.checks.logicalParentSurvivesReadback = await page.evaluate(childId => {
      const child = window.KeplerReach.world.get(childId);
      return { pass: child.parentId === child.logicalParentId && child.parentId !== child.renderParentId,
        parentId: child.parentId, logicalParentId: child.logicalParentId, renderParentId: child.renderParentId };
    }, fixture.childId);
    if (!report.checks.logicalParentSurvivesReadback.pass) throw new Error("Logical parentage did not remain distinct from render parentage.");

    report.checks.repeatedRegistrationCleanup = await page.evaluate(() => {
      const api = window.KeplerReach;
      const initialSize = api.world.size;
      const cycles = [];
      for (let index = 0; index < 3; index++) {
        const token = "m3-repeat-" + Date.now().toString(36) + "-" + index + "-" + Math.random().toString(36).slice(2, 7);
        const id = token + "-entity";
        const object = { name: id, uuid: token + "-uuid" };
        api.world.register(object, { id, kind: "m3-acceptance-repeat", persistence: "session", metadata: { m3AcceptanceFixture: true } });
        const found = api.world.get(id);
        const duplicateSameObject = api.world.register(object, { id, kind: "m3-acceptance-repeat", persistence: "session" });
        const duplicateRejected = (() => {
          try {
            api.world.register({ name: id, uuid: token + "-other" }, { id, kind: "m3-acceptance-repeat", persistence: "session" });
            return false;
          } catch (_) { return true; }
        })();
        const removed = api.world.remove(id);
        const absent = api.world.get(id) === null;
        cycles.push({ pass: !!found && !!duplicateSameObject && duplicateRejected && removed && absent, id, duplicateRejected, removed, absent });
      }
      return { pass: cycles.every(cycle => cycle.pass) && api.world.size === initialSize, initialSize, finalSize: api.world.size, cycles };
    });
    if (!report.checks.repeatedRegistrationCleanup.pass) throw new Error("Repeated registration/duplicate rejection/cleanup did not restore the original One World entity count.");
  } catch (error) {
    report.error = String(error && error.stack || error);
  } finally {
    if (page && fixtureIds.length) {
      report.cleanup.attempted = true;
      for (const id of fixtureIds) {
        try {
          const removed = await page.evaluate(value => window.KeplerReach && window.KeplerReach.world.remove(value) === true, id);
          if (removed) report.cleanup.removed.push(id);
        } catch (error) { report.cleanup.errors = (report.cleanup.errors || []).concat(String(error && error.message || error)); }
      }
      try {
        report.cleanup.remaining = await page.evaluate(ids => ids.filter(id => !!window.KeplerReach.world.get(id)), fixtureIds);
        report.cleanup.worldSizeAfter = await page.evaluate(() => window.KeplerReach.world.size);
      } catch (error) { report.cleanup.errors = (report.cleanup.errors || []).concat(String(error && error.message || error)); }
      report.cleanup.pass = report.cleanup.remaining.length === 0 && report.cleanup.removed.length === fixtureIds.length && report.cleanup.worldSizeAfter === report.checks.runtimeReady.worldSizeBefore;
    } else report.cleanup.pass = fixtureIds.length === 0;
    if (page) {
      try {
        report.checks.browserIdentityCatalogIntegrity = await page.evaluate(() => {
          const api = window.KeplerReach;
          const makeStorage = raw => ({ getItem() { return raw; }, setItem() { throw new Error("unexpected write"); } });
          const rejects = (raw, key) => {
            try { api.world.identity.create({ storageKey: key, storage: makeStorage(raw) }).list(); return false; }
            catch (_) { return true; }
          };
          const cycle = JSON.stringify({ schema: "kepler-world-identity-reservations/1", records: [
            { id: "haven.body.root", key: "root", bodyId: "haven", kind: "body", authoredKey: "root", template: "world-root", parentId: null, status: "reserved" },
            { id: "haven.district.child", key: "child", bodyId: "haven", kind: "district", authoredKey: "child", template: "district-v1", parentId: "haven.district.child", status: "reserved" }
          ] });
          const crossBody = JSON.stringify({ schema: "kepler-world-identity-reservations/1", records: [
            { id: "haven.body.root", key: "root", bodyId: "haven", kind: "body", authoredKey: "root", template: "world-root", parentId: null, status: "reserved" },
            { id: "luna.district.child", key: "child", bodyId: "luna", kind: "district", authoredKey: "child", template: "district-v1", parentId: "haven.body.root", status: "reserved" }
          ] });
          const malformedRejected = rejects("{", "m3-invalid-json");
          const cycleRejected = rejects(cycle, "m3-parent-cycle");
          const crossBodyRejected = rejects(crossBody, "m3-cross-body");
          return { pass: malformedRejected && cycleRejected && crossBodyRejected, malformedRejected, cycleRejected, crossBodyRejected };
        });
      } catch (error) {
        report.checks.browserIdentityCatalogIntegrity = { pass: false, error: String(error && error.message || error) };
      }
      try {
        report.checks.runtimeTeardown = await page.evaluate(async () => {
          const api = window.KeplerReach;
          const probe = window.__KR_M4_TEARDOWN_PROBE__;
          if (!api || typeof api.destroy !== "function" || !probe || !api.runtime || typeof api.runtime.snapshot !== "function") return { pass:false, reason:"Runtime teardown prerequisites unavailable.", apiPresent:!!api, destroyType:typeof (api&&api.destroy), probePresent:!!probe, runtimeVersion:api&&api.version, runtimeDiagnosticsAvailable:!!(api&&api.runtime&&typeof api.runtime.snapshot==="function") };
          const timeClient = api.physics && api.physics.time && api.physics.time.authorityClient;
          if (!timeClient || typeof timeClient.status !== "function") return { pass:false, reason:"Public time client status API unavailable." };
          const pendingAgentWait = api.agent && typeof api.agent.command === "function" ? api.agent.command({ wait: 10000 }) : null;
          const beforeRuntime = api.runtime.snapshot();
          const before = timeClient.status();
          let destroyError = null;
          try { api.destroy(); } catch (error) { destroyError = String(error && error.message || error); }
          const waitResult = pendingAgentWait ? await pendingAgentWait : null;
          const asyncWaitCancelled = beforeRuntime.pendingAsyncWaits === 1 && !!waitResult &&
            waitResult.ok === false && waitResult.error === "RUNTIME_DESTROYED";
          const expected = probe.records.filter(item => ["handleMobileOrientationChange","handleMobileControlResize","resize"].includes(item.name));
          const requiredNames = ["handleMobileOrientationChange","handleMobileControlResize","resize"];
          const byName = Object.fromEntries(requiredNames.map(name => [name, expected.filter(item => item.name === name)]));
          const listenersRemoved = requiredNames.every(name => byName[name].length > 0 && byName[name].every(item => item.removed));
          const after = timeClient.status();
          const runtimeAfter = api.runtime.snapshot();
          const ownedTimersCleared = runtimeAfter.destroyed && runtimeAfter.pendingOwnedTimeouts === 0 &&
            runtimeAfter.pendingAsyncWaits === 0 && runtimeAfter.animationFramePending === false &&
            runtimeAfter.timeAuthorityRunning === false;
          probe.restore();
          return {
            pass: !destroyError && before.running === true && after.running === false && listenersRemoved && ownedTimersCleared && asyncWaitCancelled,
            beforeRunning: before.running, afterRunning: after.running, destroyError,
            listenerCounts: Object.fromEntries(requiredNames.map(name => [name, byName[name].length])),
            allOwnedListenersRemoved: listenersRemoved,
            runtimeAfter, allOwnedTimersCleared: ownedTimersCleared, asyncWaitCancelled, waitResult
          };
        });
      } catch (error) { report.checks.runtimeTeardown = { pass:false, error:String(error && error.message || error) }; }
      try { await page.screenshot({ path: path.join(OUT, "m3-runtime.png"), fullPage: false }); } catch (_) {}
      try {
        const key = "__m3_browser_storage_probe_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
        const value = JSON.stringify({ schema: "kepler-m3-browser-storage-probe/1", token: key });
        await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key, value });
        await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
        const observed = await page.evaluate(key => {
          const value = localStorage.getItem(key);
          localStorage.removeItem(key);
          return value;
        }, key);
        report.checks.browserStorageReload = {
          pass: observed === value,
          storage: "origin localStorage",
          survivedReload: observed === value,
          cleanup: await page.evaluate(key => localStorage.getItem(key) === null, key)
        };
        report.checks.browserStorageReload.pass = report.checks.browserStorageReload.pass && report.checks.browserStorageReload.cleanup;
      } catch (error) {
        report.checks.browserStorageReload = { pass: false, error: String(error && error.message || error) };
      }
    } else report.checks.browserStorageReload = { pass: false, error: "Browser page unavailable." };
    report.finishedAt = new Date().toISOString();
    report.pass = !report.error && Object.values(report.checks).every(check => check && check.pass === true) &&
      report.cleanup.pass && report.pageErrors.length === 0;
    fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
    await browser.close();
  }
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  if (!report.pass) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
