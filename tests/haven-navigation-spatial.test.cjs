"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const releasePath = path.join(__dirname, "..", "v-0-6-XXX", "KEPLER-REACH_v" + JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version + ".js");
const source = fs.readFileSync(releasePath, "utf8");

function loadNavigationSpatialModel() {
  const coordinateStart = source.indexOf("// HAVEN GEOGRAPHIC COORDINATE MODEL");
  const navigationStart = source.indexOf("// HAVEN NAVIGATION + SPATIAL INSPECTION MODEL");
  const runtimeStoreStart = source.indexOf("  let HavenWaypointStore=", navigationStart);
  const clockStart = source.indexOf("// WORLD CLOCK SERVICE", navigationStart);
  assert.ok(coordinateStart >= 0 && navigationStart > coordinateStart && runtimeStoreStart > navigationStart && clockStart > runtimeStoreStart);
  const sandbox = {};
  const code = source.slice(coordinateStart, navigationStart) +
    source.slice(navigationStart, runtimeStoreStart) +
    "\nthis.HavenNavigationSpatialModel = HavenNavigationSpatialModel;";
  vm.runInNewContext(code, sandbox, { filename: "HavenNavigationSpatialModel.extract.js" });
  return sandbox.HavenNavigationSpatialModel;
}

class MemoryStorage {
  constructor() { this.values = new Map(); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
}

test("waypoints validate coordinates, normalize longitude and persist locally", () => {
  const model = loadNavigationSpatialModel();
  const storage = new MemoryStorage();
  const store = model.createWaypointStore(storage, "test-waypoints");
  const created = store.create({ id: "home", name: "Home", body: "haven", latitudeDegrees: 12, longitudeDegrees: 190 });
  assert.equal(created.longitudeDegrees, -170);
  assert.equal(store.persistent, true);
  assert.equal(store.get("home").name, "Home");
  assert.equal(store.rename("home", "Base").waypoint.name, "Base");
  const reloaded = model.createWaypointStore(storage, "test-waypoints");
  assert.equal(reloaded.list().length, 1);
  assert.equal(reloaded.get("home").name, "Base");
  assert.equal(reloaded.remove("home"), true);
  assert.equal(reloaded.remove("home"), false);
});

test("waypoint store rejects invalid names, latitude and body", () => {
  const model = loadNavigationSpatialModel();
  const store = model.createWaypointStore(new MemoryStorage());
  assert.throws(() => store.create({ name: "", body: "haven", latitudeDegrees: 0, longitudeDegrees: 0 }), /name/);
  assert.throws(() => store.create({ name: "Bad", body: "haven", latitudeDegrees: 91, longitudeDegrees: 0 }), /latitude/);
  assert.throws(() => store.create({ name: "Bad", body: "mars", latitudeDegrees: 0, longitudeDegrees: 0 }), /body/);
});

test("flat sampled terrain and verified collider checks produce CLEAR route", () => {
  const model = loadNavigationSpatialModel();
  const route = model.planRoute({
    origin: { body: "haven", latitudeDegrees: 0, longitudeDegrees: 0 },
    destination: { body: "haven", latitudeDegrees: 0, longitudeDegrees: 0.2 },
    radiusM: 330, sampleIntervalM: 1,
    sampleTerrain: () => ({ ready: true, elevationM: 0, slopeDegrees: 0, land: true }),
    checkObstacle: () => ({ verified: true, blocked: false })
  });
  assert.equal(route.status, "CLEAR");
  assert.ok(route.sampleCount > 2);
  assert.ok(route.distanceM > 0);
  assert.equal(route.estimatedTravelTimeSeconds, null);
});

test("route planner reports slope, non-land and obstacle hits as BLOCKED", () => {
  const model = loadNavigationSpatialModel();
  const base = {
    origin: { body: "haven", latitudeDegrees: 0, longitudeDegrees: 0 },
    destination: { body: "haven", latitudeDegrees: 0, longitudeDegrees: 0.01 },
    radiusM: 330, sampleIntervalM: 2,
    checkObstacle: () => ({ verified: true, blocked: false })
  };
  assert.equal(model.planRoute({ ...base, sampleTerrain: () => ({ elevationM: 0, slopeDegrees: 60, land: true }) }).status, "BLOCKED");
  assert.equal(model.planRoute({ ...base, sampleTerrain: () => ({ elevationM: 0, slopeDegrees: 0, land: false }) }).status, "BLOCKED");
  assert.equal(model.planRoute({ ...base, sampleTerrain: () => ({ elevationM: 0, slopeDegrees: 0, land: true }), checkObstacle: () => ({ verified: true, blocked: true, reason: "TEST_WALL" }) }).status, "BLOCKED");
});

test("missing terrain or obstacle coverage returns UNVERIFIED, never CLEAR", () => {
  const model = loadNavigationSpatialModel();
  const base = {
    origin: { body: "haven", latitudeDegrees: 0, longitudeDegrees: 0 },
    destination: { body: "haven", latitudeDegrees: 0, longitudeDegrees: 0.01 },
    radiusM: 330, sampleIntervalM: 2
  };
  const noTerrain = model.planRoute({ ...base, sampleTerrain: () => null, checkObstacle: () => ({ verified: true, blocked: false }) });
  assert.equal(noTerrain.status, "UNVERIFIED");
  const noColliderCoverage = model.planRoute({ ...base, sampleTerrain: () => ({ elevationM: 0, slopeDegrees: 0, land: true }) });
  assert.equal(noColliderCoverage.status, "UNVERIFIED");
});

test("cross-body routes and invalid route inputs are rejected", () => {
  const model = loadNavigationSpatialModel();
  assert.throws(() => model.planRoute({
    origin: { body: "haven", latitudeDegrees: 0, longitudeDegrees: 0 },
    destination: { body: "luna", latitudeDegrees: 0, longitudeDegrees: 0 },
    radiusM: 330
  }), /Cross-body/);
});

test("route deviation is measured against sampled points", () => {
  const model = loadNavigationSpatialModel();
  const route = { body: "haven", points: [{ latitudeDegrees: 0, longitudeDegrees: 0 }, { latitudeDegrees: 0, longitudeDegrees: 1 }] };
  assert.equal(model.checkDeviation({ body: "haven", latitudeDegrees: 0, longitudeDegrees: 0 }, route, 5).offRoute, false);
  assert.equal(model.checkDeviation({ body: "haven", latitudeDegrees: 20, longitudeDegrees: 20 }, route, 5).offRoute, true);
  assert.equal(model.checkDeviation({ body: "luna", latitudeDegrees: 0, longitudeDegrees: 0 }, route).reason, "BODY_MISMATCH");
});

test("spatial AABB comparison detects overlap and reports axis clearance", () => {
  const model = loadNavigationSpatialModel();
  const overlap = model.compareBounds({ min: [0, 0, 0], max: [2, 2, 2] }, { min: [1, 1, 1], max: [3, 3, 3] });
  assert.equal(overlap.verified, true);
  assert.equal(overlap.overlap, true);
  assert.equal(overlap.clearanceM, 0);
  const separated = model.compareBounds({ min: [0, 0, 0], max: [1, 1, 1] }, { min: [4, 5, 1], max: [5, 6, 2] });
  assert.equal(separated.overlap, false);
  assert.equal(separated.clearanceM, 5);
  assert.equal(model.compareBounds(null, separated).verified, false);
});

test("runtime exposes waypoint, route and spatial inspection APIs without overstating coverage", () => {
  assert.match(source, /waypoints:\s*\{/);
  assert.match(source, /planMultiLeg\(ids,options=\{\}\)/);
  assert.match(source, /function inspectHavenSpatialScene/);
  assert.match(source, /coverage:{complete:false/);
  assert.match(source, /registered colliders and registered walkable surfaces are inspected/);
  assert.match(source, /SURFACE ROUTE CHECK/);
  assert.match(source, /CHECK ROUTE/);
  assert.match(source, /SAVE WAYPOINT/);
  assert.match(source, /estimatedTravelTimeSeconds:null/);
  assert.match(source, /placeTopAction\(worldInfoToggle\)/);
  assert.match(source, /actionButtons\.insertBefore\(worldInfoToggle,actionButtons\.firstChild\)/);
  assert.match(source, /display:"inline-flex",visibility:"visible",opacity:"1",flex:"0 0 auto",flexShrink:"0",minWidth:"max-content"/);
  assert.match(source, /actionButtons\.insertBefore\(toggle,actionButtons\.firstChild\)/);
  const startupInsert = source.indexOf("actionButtons.insertBefore(worldInfoToggle,actionButtons.firstChild)");
  const worldPanel = source.indexOf("function createWorldInfoPanel()");
  const panelInsert = source.indexOf("actionButtons.insertBefore(toggle,actionButtons.firstChild)", worldPanel);
  assert.ok(startupInsert > 0 && worldPanel > startupInsert && panelInsert > worldPanel,
    "SpaceTool must be inserted at startup and reasserted during world-panel initialization");
  assert.match(source, /worldInfoToggle\.textContent="🔭SpaceTool📐"/);
  assert.match(source, /worldInfoToggle\.style/);
  assert.match(source, /const toggle=worldInfoToggle/);
  assert.doesNotMatch(source, /const toggle=document\.createElement\("button"\)/);
  const buttonDeclaration = source.indexOf('worldInfoToggle=document.createElement("button")');
  const panelInitializer = source.indexOf("function createWorldInfoPanel()");
  assert.ok(buttonDeclaration > 0 && panelInitializer > buttonDeclaration,
    "SpaceTool button must be declared with the primary UI controls before deferred panel initialization");
  assert.equal((source.match(/placeTopAction\(worldInfoToggle\)/g) || []).length, 1,
    "SpaceTool must be inserted into the top action bar exactly once");
  assert.match(source, /explorerSelectorButton\.style/);
  assert.doesNotMatch(source, /explorerSelectorButton\.style,\{order:"-1000",marginRight:"auto"/);
  assert.match(source, /toggle\.textContent=worldInfoPanelCollapsed\?"🔭SpaceTool📐":"🔭SpaceTool📐  ▾"/);
  assert.match(source, /worldInfoPanelCollapsed=true/);
  assert.match(source, /RUN SPATIAL AUDIT/);
  assert.match(source, /COPY JSON/);
  assert.match(source, /coverage:\{complete:false,registeredInventoryOnly:true,meshLevelConfirmation:false\}/);
  assert.match(source, /unregistered scene objects are excluded/);
  assert.match(source, /analyzeSpatialInventory/);
  assert.match(source, /kepler-spatial-audit\/2/);
  assert.match(source, /MISSING_COLLIDER_REGISTRATION/);
  assert.match(source, /BUILDING_FEATURES_UNVERIFIED/);
});

test("spatial inventory audit detects railway-spaceport and settlement-rail overlaps",()=>{
  const model=loadNavigationSpatialModel();
  const bounds=(x0,x1)=>({min:[x0,0,0],max:[x1,2,2]});
  const report=model.analyzeSpatialInventory([
    {id:"rail",name:"Equatorial railway",kind:"track",category:"railway",bounds:bounds(0,10)},
    {id:"port",name:"L'Astrolabe spaceport",kind:"spaceport",category:"spaceport",bounds:bounds(8,14)},
    {id:"shop",name:"Armory",kind:"building",category:"settlement",bounds:bounds(9,12),features:{walls:true,roof:true,floor:true,doors:false,windows:false,interior:false}}
  ]);
  assert.equal(report.schema,"kepler-spatial-audit/2");
  assert.equal(report.status,"ISSUES_FOUND");
  assert.ok(report.findings.some(x=>x.code==="RAILWAY_SPACEPORT_OVERLAP"));
  assert.ok(report.findings.some(x=>x.code==="SETTLEMENT_RAILWAY_OVERLAP"));
  assert.ok(report.findings.some(x=>x.code==="BUILDING_FEATURE_MISSING"&&x.evidence.feature==="doors"));
});
test("spatial audit treats absent building metadata and untested pairs as UNVERIFIED",()=>{
  const model=loadNavigationSpatialModel();
  const report=model.analyzeSpatialInventory([{id:"shop",name:"Shop",kind:"building",category:"settlement",bounds:{min:[0,0,0],max:[2,2,2]}}]);
  assert.ok(report.findings.some(x=>x.code==="BUILDING_FEATURES_UNVERIFIED"));
  assert.equal(report.checks.find(x=>x.name==="railway-spaceport").status,"UNVERIFIED");
  assert.equal(report.coverage.complete,false);
});
test("spatial audit detects missing required collider and walkable registrations",()=>{
  const model=loadNavigationSpatialModel();
  const report=model.analyzeSpatialInventory([{id:"deck",name:"Port deck",kind:"platform",category:"spaceport",bounds:{min:[0,0,0],max:[2,1,2]},registration:{collisionRequired:true,walkableRequired:true},collisionRegistered:false,walkableRegistered:false}]);
  assert.ok(report.findings.some(x=>x.code==="MISSING_COLLIDER_REGISTRATION"));
  assert.ok(report.findings.some(x=>x.code==="MISSING_WALKABLE_REGISTRATION"));
});

test("spatial audit suppresses intersections between parts of the same logical building",()=>{
  const model=loadNavigationSpatialModel();
  const bounds={min:[0,0,0],max:[3,3,3]};
  const report=model.analyzeSpatialInventory([
    {id:"root",logicalRootId:"root",name:"Armory",kind:"building",category:"settlement",bounds},
    {id:"wall",logicalRootId:"root",ancestorIds:["root"],name:"Armory wall",kind:"solid-collider",category:"settlement",bounds},
    {id:"roof",logicalRootId:"root",ancestorIds:["root"],name:"Armory roof",kind:"solid-collider",category:"settlement",bounds},
    {id:"other",logicalRootId:"other",name:"Rx",kind:"building",category:"settlement",bounds:{min:[2,0,0],max:[5,3,3]}}
  ]);
  const overlaps=report.findings.filter(x=>x.code==="BUILDING_BUILDING_OVERLAP");
  assert.equal(overlaps.length,1);
  assert.deepEqual([overlaps[0].evidence.a.id,overlaps[0].evidence.b.id],["root","other"]);
});
test("current release preserves explicit unknown building-feature coverage without inventing legacy building records",()=>{
  assert.match(source,/Building features are assessed only when entity metadata explicitly declares a features inventory/);
  assert.match(source,/BUILDING_FEATURES_UNVERIFIED/);
  assert.match(source,/coverage:\{complete:false,registeredInventoryOnly:true,meshLevelConfirmation:false\}/);
  const legacyBuildingIds = source.match(/id:\s*"haven:building:[^"]+"/g) || [];
  assert.deepEqual(legacyBuildingIds, [], "the cleared Haven runtime must not retain legacy surface building registrations");
});

test("Haven surface clear removes legacy structures and preserves One World ecology",()=>{
  for(const removed of [
    "function createSurfaceSettlements",
    "function createPolarDestinations",
    "function createHavenSettlement",
    "KR_SANCHOS_ARMORY",
    "KR_L_ASTROLABE_OFFSHORE_SPACEPORT",
    "KR_HAVEN_MAINLAND_SHIPPING_DOCK",
    "KR_HAVEN_UTILITY_ROVER"
  ]) assert.ok(!source.includes(removed),"Legacy Haven feature remains: "+removed);
  for(const retained of [
    "function createHavenEcology",
    "function createHavenOceanShell",
    'createFauna("grazer"',
    "createFlora(species",
    "createHavenResourceNodes",
    "createBiomeVegetation(world);",
    "WorldService.registerEntity",
    "WorldService.removeEntity",
    "faunaReleased = true"
  ]) assert.ok(source.includes(retained),"Required world/ecology capability missing: "+retained);
});

test("live spatial inspector builds ancestry and logical-root metadata without ReferenceError",()=>{
  const start=source.indexOf("function inspectHavenSpatialScene(options={})");
  const end=source.indexOf("function downloadHavenSpatialReport(report)",start);
  assert.ok(start>=0&&end>start,"inspector function boundaries exist");
  const fnSource=source.slice(start,end).trim();
  const entries=[];
  const makeVector=(a)=>({x:a[0],y:a[1],z:a[2],toArray(){return [this.x,this.y,this.z]}});
  const root={uuid:"root-uuid",name:"SANCHO'S ARMORY",isObject3D:true,userData:{krSolidRoot:true},position:{x:0,y:0,z:0},bounds:{min:[0,0,0],max:[9,5,6]},updateWorldMatrix(){},getWorldPosition(){return makeVector([0,0,0])},parent:null};
  const collider={uuid:"wall-uuid",name:"armory-wall",isObject3D:true,userData:{},bounds:{min:[0,0,0],max:[1,3,6]},updateWorldMatrix(){},getWorldPosition(){return makeVector([0,0,0])},parent:root};
  const entity={id:"haven:building:sanchos-armory",name:"SANCHO'S ARMORY",kind:"building",tags:["settlement","building","shop"],metadata:{collisionRequired:true,features:{walls:false,roof:true,floor:false,doors:false,windows:false,interior:false}},lifecycle:"active",object:root};
  const context={
    worldEntities:new Map([[entity.id,entity]]),
    worldObjectIds:new Map([[root,entity.id]]),
    solidColliders:[collider],
    walkableSurfaces:[],
    scene:null,
    camera:null,
    renderer:null,
    createSpatialInventoryIdentityTracker(){
      const claimed=new Set();
      return {claimObject(object){if(claimed.has(object))return false;claimed.add(object);return true;},claimInstance(){return true;},isInstancedParent(){return false;},snapshot(){return {instancedMeshParents:0};}};
    },
    createSpatialInventoryReconciliationCounter(){
      let candidates=0,accounted=0,included=0;
      return {record(kind){candidates++;accounted++;if(kind==="included")included++;},snapshot(){return {candidates,accountedRecords:accounted,included,missingObject:0,nonObject3D:0,duplicateObjectReference:0,duplicateInstancedInstance:0,invalidInstance:0,invalidBounds:0,inspectionError:0,accountingComplete:candidates===accounted};}};
    },
    getSpatialInventoryInstanceBounds(){return null;},
    HavenNavigationSpatialModel:{analyzeSpatialInventory(items){entries.push(...items);return {status:"REVIEW_REQUIRED",checks:[],findings:[],counts:{buildings:1},coverage:{complete:false}}}},
    THREE:{
      Vector3:class{constructor(){this.x=0;this.y=0;this.z=0}toArray(){return [this.x,this.y,this.z]}},
      Box3:class{setFromObject(o){this.min=makeVector(o.bounds.min);this.max=makeVector(o.bounds.max);return this}isEmpty(){return false}getSize(){return makeVector([this.max.x-this.min.x,this.max.y-this.min.y,this.max.z-this.min.z])}}
    },
    Date
  };
  const inspect=vm.runInNewContext("("+fnSource+")",context);
  const report=inspect();
  assert.equal(report.schema,"kepler-spatial-inspection/2");
  assert.equal(entries.length,2);
  const rootEntry=entries.find(x=>x.id===entity.id);
  const childEntry=entries.find(x=>x.id==="wall-uuid");
  assert.equal(rootEntry.logicalRootId,entity.id);
  assert.equal(childEntry.logicalRootId,entity.id);
  assert.equal(childEntry.metadata.features.doors,false);
  assert.equal(rootEntry.collisionRegistered,true);
  assert.deepEqual(Array.from(childEntry.ancestorIds),[entity.id]);
});
