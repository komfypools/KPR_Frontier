"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const {
  normalizeBodyId, deterministicFeatureId, validateReservationCatalog,
  createWorldFeatureIdentityAdapter
} = require("../tools/world-feature/identity-adapter.cjs");

function memoryStorage(initial) {
  const values = new Map(initial ? [["kepler-reach-world-feature-identities-v1", initial]] : []);
  return {
    persistent: true,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, value); },
    values
  };
}
function fakeWorld() {
  const entities = new Map();
  return {
    entities,
    get(id) { return entities.get(String(id)) || null; },
    register(object, profile) {
      const entity = { id: profile.id, name: profile.name, kind: profile.kind, parentId: profile.parentId, object, objectUuid: object.uuid || null, metadata: { ...profile.metadata } };
      entities.set(entity.id, entity);
      return entity;
    }
  };
}
function reserveRoot(adapter, bodyId) {
  return adapter.reserve({ bodyId, kind: "body", authoredKey: "canonical-body-root", template: "world-root", parentId: null });
}
function definition(id, bodyId, kind, name, parentId) {
  return {
    schema: "kepler-world-feature/1", id, bodyId, kind, name, version: 1,
    parentId, coordinateFrame: "body-local", units: "m",
    transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
    bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
    physical: { collision: [], support: [], navigation: [], interactions: [] },
    lifecycle: { state: "defined", removalPolicy: "cascade" }
  };
}

test("body aliases normalize to canonical persisted IDs", () => {
  assert.equal(normalizeBodyId("planet"), "haven");
  assert.equal(normalizeBodyId("moon"), "luna");
  assert.throws(() => normalizeBodyId("mars"), /canonical/);
});
test("deterministic IDs depend on stable authored identity, not name or coordinates", () => {
  const a = deterministicFeatureId({ bodyId: "planet", kind: "building", authoredKey: "haven-core/hall-01", template: "civic-hall" });
  const b = deterministicFeatureId({ bodyId: "haven", kind: "building", authoredKey: "haven-core/hall-01", template: "civic-hall" });
  assert.equal(a, b);
  assert.match(a, /^haven\.building\.[a-f0-9]{32}$/);
  assert.notEqual(a, deterministicFeatureId({ bodyId: "haven", kind: "building", authoredKey: "haven-core/hall-02", template: "civic-hall" }));
});
test("reservations are deterministic and idempotent across reloads", () => {
  const storage = memoryStorage();
  const world = fakeWorld();
  const first = createWorldFeatureIdentityAdapter({ storage, world });
  const root = reserveRoot(first, "haven");
  const child = first.reserve({ bodyId: "haven", kind: "district", authoredKey: "central", template: "district-v1", parentId: root.id });
  const second = createWorldFeatureIdentityAdapter({ storage, world });
  assert.equal(second.getReservation(child.id).id, child.id);
  assert.equal(second.reserve({ bodyId: "haven", kind: "district", authoredKey: "central", template: "district-v1", parentId: root.id }).id, child.id);
  assert.equal(second.list().length, 2);
});
test("child identity requires a previously reserved same-body parent", () => {
  const adapter = createWorldFeatureIdentityAdapter({ storage: memoryStorage(), world: fakeWorld() });
  assert.throws(() => adapter.reserve({ bodyId: "haven", kind: "district", authoredKey: "central", parentId: "missing" }), /reserved before/);
  const root = reserveRoot(adapter, "haven");
  assert.throws(() => adapter.reserve({ bodyId: "luna", kind: "district", authoredKey: "wrong-body", parentId: root.id }), /same canonical body/);
});
test("non-body roots and duplicate body roots are rejected", () => {
  const adapter = createWorldFeatureIdentityAdapter({ storage: memoryStorage(), world: fakeWorld() });
  assert.throws(() => adapter.reserve({ bodyId: "haven", kind: "district", authoredKey: "root", parentId: null }), /Only body features/);
  reserveRoot(adapter, "haven");
  assert.throws(() => adapter.reserve({ bodyId: "haven", kind: "body", authoredKey: "second-root", template: "world-root", parentId: null }), /body root is already reserved/);
});
test("immutable identity key cannot be rebound to a different parent", () => {
  const adapter = createWorldFeatureIdentityAdapter({ storage: memoryStorage(), world: fakeWorld() });
  const root = reserveRoot(adapter, "haven");
  const other = adapter.reserve({ bodyId: "haven", kind: "district", authoredKey: "other", parentId: root.id });
  adapter.reserve({ bodyId: "haven", kind: "building", authoredKey: "hall", parentId: other.id });
  assert.throws(() => adapter.reserve({ bodyId: "haven", kind: "building", authoredKey: "hall", parentId: root.id }), /different immutable identity or parentage/);
});
test("registerFeature registers through One World and confirms identity metadata", () => {
  const storage = memoryStorage();
  const world = fakeWorld();
  const adapter = createWorldFeatureIdentityAdapter({ storage, world });
  const root = reserveRoot(adapter, "haven");
  const rootObject = { uuid: "root-object" };
  const rootDefinition = definition(root.id, "haven", "body", "Haven", null);
  const registeredRoot = adapter.registerFeature({ definition: rootDefinition, object: rootObject, authoredKey: "canonical-body-root", template: "world-root" });
  assert.equal(registeredRoot.entity.id, root.id);
  assert.equal(registeredRoot.reservation.status, "registered");
  const childDefinition = definition(deterministicFeatureId({ bodyId: "haven", kind: "district", authoredKey: "central", template: "district-v1" }), "haven", "district", "Central", root.id);
  const child = adapter.registerFeature({ definition: childDefinition, object: { uuid: "district-object" }, authoredKey: "central", template: "district-v1" });
  assert.equal(child.entity.parentId, root.id);
  assert.equal(world.get(childDefinition.id).metadata.worldFeatureIdentityKey.length > 0, true);
});
test("registerFeature rejects a mismatched deterministic ID without reserving it", () => {
  const adapter = createWorldFeatureIdentityAdapter({ storage: memoryStorage(), world: fakeWorld() });
  const wrongId = deterministicFeatureId({ bodyId:"haven", kind:"body", authoredKey:"not-the-authored-key", template:"world-root" });
  const rootDefinition = definition(wrongId, "haven", "body", "Haven", null);
  assert.throws(() => adapter.registerFeature({
    definition: rootDefinition, object:{uuid:"wrong-id"}, authoredKey:"canonical-body-root", template:"world-root"
  }), /does not match the deterministic reservation/);
  assert.equal(adapter.list().length, 0);
});

test("registerFeature does not reserve a child before its One World parent is registered", () => {
  const world = fakeWorld();
  const adapter = createWorldFeatureIdentityAdapter({ storage: memoryStorage(), world });
  const root = reserveRoot(adapter, "haven");
  const childId = deterministicFeatureId({ bodyId:"haven", kind:"district", authoredKey:"central", template:"default" });
  const childDefinition = definition(childId, "haven", "district", "Central", root.id);
  assert.throws(() => adapter.registerFeature({
    definition: childDefinition, object:{uuid:"district"}, authoredKey:"central"
  }), /Parent must be registered in One World/);
  assert.equal(adapter.getReservation(childId), null);
  assert.equal(adapter.list().length, 1);
});

test("registerFeature refuses a pre-existing One World ID with another identity", () => {
  const world = fakeWorld();
  const adapter = createWorldFeatureIdentityAdapter({ storage: memoryStorage(), world });
  const root = reserveRoot(adapter, "haven");
  world.entities.set(root.id, { id: root.id, metadata: { worldFeatureIdentityKey: "different" } });
  assert.throws(() => adapter.registerFeature({
    definition: definition(root.id, "haven", "body", "Haven", null),
    object: { uuid: "root" }, authoredKey: "canonical-body-root", template: "world-root"
  }), /different identity key/);
});
test("retired IDs are tombstoned and never reused", () => {
  const storage = memoryStorage();
  const adapter = createWorldFeatureIdentityAdapter({ storage, world: fakeWorld() });
  const root = reserveRoot(adapter, "haven");
  const child = adapter.reserve({ bodyId: "haven", kind: "district", authoredKey: "central", parentId: root.id });
  adapter.markRetired(child.id);
  assert.equal(adapter.getReservation(child.id).status, "retired");
  assert.throws(() => adapter.reserve({ bodyId: "haven", kind: "district", authoredKey: "central", parentId: root.id }), /never be reused/);
  assert.equal(adapter.markRetired(root.id).status, "retired");
});
test("reservation catalog rejects duplicate IDs, dangling parents and cycles", () => {
  const records = [
    { id: "haven.body", key: "root", bodyId: "haven", kind: "body", parentId: null, status: "reserved" },
    { id: "haven.a", key: "a", bodyId: "haven", kind: "district", parentId: "haven.b", status: "reserved" },
    { id: "haven.b", key: "b", bodyId: "haven", kind: "district", parentId: "haven.a", status: "reserved" },
    { id: "haven.b", key: "duplicate", bodyId: "haven", kind: "district", parentId: "missing", status: "reserved" }
  ];
  const errors = validateReservationCatalog(records);
  assert.ok(errors.some(error => error.includes("duplicates")));
  assert.ok(errors.some(error => error.includes("missing reservation")));
  const cycleErrors = validateReservationCatalog(records.slice(0,3));
  assert.ok(cycleErrors.some(error => error.includes("cycle")));
});
test("corrupt persisted identity data fails closed instead of resetting", () => {
  const storage = memoryStorage("{not-json");
  assert.throws(() => createWorldFeatureIdentityAdapter({ storage, world: fakeWorld() }), /malformed JSON/);
});
test("storage write failure does not publish an in-memory reservation", () => {
  const storage = { persistent:true, getItem() { return null; }, setItem() { throw new Error("disk full"); } };
  const adapter = createWorldFeatureIdentityAdapter({ storage, world: fakeWorld() });
  assert.throws(() => reserveRoot(adapter, "haven"), /disk full/);
  assert.equal(adapter.list().length, 0);
});

test("logical parent identity is preserved separately from render-parent synchronization", () => {
  const world = fakeWorld();
  const adapter = createWorldFeatureIdentityAdapter({ storage: memoryStorage(), world });
  const root = reserveRoot(adapter, "haven");
  const rootDef = definition(root.id, "haven", "body", "Haven", null);
  adapter.registerFeature({ definition: rootDef, object: { uuid: "root" }, authoredKey: "canonical-body-root", template: "world-root" });
  const childDef = definition(deterministicFeatureId({ bodyId:"haven", kind:"district", authoredKey:"central" }), "haven", "district", "Central", root.id);
  adapter.registerFeature({ definition: childDef, object: { uuid:"child" }, authoredKey:"central" });
  const entity = world.get(childDef.id);
  entity.parentId = root.id;
  entity.renderParentId = "render-parent-not-logical";
  const normalized = adapter.lookup(childDef.id);
  assert.equal(normalized.parentId, root.id);
  assert.equal(normalized.renderParentId, "render-parent-not-logical");
  assert.equal(normalized.parentageConsistent, true);
  assert.equal(normalized.renderParentMatchesLogical, false);
});
test("invalid World Feature definitions are rejected before One World registration", () => {
  const world = fakeWorld();
  const adapter = createWorldFeatureIdentityAdapter({ storage: memoryStorage(), world });
  const root = reserveRoot(adapter, "haven");
  const invalid = definition(root.id, "haven", "body", "Haven", null);
  invalid.transform.positionM = [NaN,0,0];
  assert.throws(() => adapter.registerFeature({ definition: invalid, object: { uuid:"invalid" }, authoredKey:"canonical-body-root", template:"world-root" }), /FINITE_POSITION/);
  assert.equal(world.get(root.id), null);
});

test("registration retry reconciles a world entity after reservation status persistence failed", () => {
  const values = new Map();
  let writes = 0;
  const storage = {
    persistent:true,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key,value) { writes++; if (writes === 2) throw new Error("simulated status persistence failure"); values.set(key,value); }
  };
  const world = fakeWorld();
  const adapter = createWorldFeatureIdentityAdapter({ storage, world });
  const root = reserveRoot(adapter, "haven");
  const rootDefinition = definition(root.id, "haven", "body", "Haven", null);
  assert.throws(() => adapter.registerFeature({ definition:rootDefinition, object:{uuid:"root-retry"}, authoredKey:"canonical-body-root", template:"world-root" }), /simulated status persistence failure/);
  assert.ok(world.get(root.id), "One World registration succeeded before the storage failure");
  assert.equal(adapter.getReservation(root.id).status,"reserved");
  const retried = adapter.registerFeature({ definition:rootDefinition, object:{uuid:"root-retry"}, authoredKey:"canonical-body-root", template:"world-root" });
  assert.equal(retried.reservation.status,"registered");
  assert.equal(retried.reused,true);
});

test("local-ENU registration requires a persisted matching survey origin", () => {
  const world = fakeWorld();
  const storage = memoryStorage();
  const rootAdapter = createWorldFeatureIdentityAdapter({ storage, world });
  const root = reserveRoot(rootAdapter,"haven");
  rootAdapter.registerFeature({ definition:definition(root.id,"haven","body","Haven",null), object:{uuid:"enu-root"}, authoredKey:"canonical-body-root", template:"world-root" });
  const id = deterministicFeatureId({ bodyId:"haven", kind:"district", authoredKey:"enu-district" });
  const enuDefinition = definition(id,"haven","district","ENU District",root.id);
  enuDefinition.coordinateFrame="local-enu";
  enuDefinition.transform.frame="local-enu";
  enuDefinition.bounds.frame="local-enu";
  enuDefinition.surveyOrigin={originId:"haven-origin-enu",version:1};
  assert.throws(() => rootAdapter.registerFeature({definition:enuDefinition,object:{uuid:"enu-object"},authoredKey:"enu-district"}), /persistent surveyOriginStore/);
  const surveyOriginStore = { persistent:true, get(originId,version) { return originId==="haven-origin-enu" && version===1 ? {originId,version,bodyId:"haven"} : null; } };
  const adapter = createWorldFeatureIdentityAdapter({ storage, world, surveyOriginStore });
  const result = adapter.registerFeature({definition:enuDefinition,object:{uuid:"enu-object"},authoredKey:"enu-district"});
  assert.equal(result.reservation.status,"registered");
  const wrongBody = { persistent:true, get() { return {bodyId:"luna"}; } };
  const wrongAdapter = createWorldFeatureIdentityAdapter({ storage:memoryStorage(), world:fakeWorld(), surveyOriginStore:wrongBody });
  assert.throws(() => wrongAdapter.registerFeature({definition:enuDefinition,object:{uuid:"wrong-body"},authoredKey:"enu-district"}), /same canonical body/);
});

test("identity adapter rejects storage that does not declare durable persistence", () => {
  const volatile = { getItem(){return null;}, setItem(){} };
  assert.throws(() => createWorldFeatureIdentityAdapter({ storage:volatile, world:fakeWorld() }), /persistent=true/);
});

test("file-backed identity reservations survive an independent Node process restart", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-m3-identity-"));
  const filename = path.join(directory, "identity-catalog.json");
  const storage = {
    persistent: true,
    getItem() { return fs.existsSync(filename) ? fs.readFileSync(filename, "utf8") : null; },
    setItem(_key, value) {
      const temporary = filename + ".tmp";
      fs.writeFileSync(temporary, value, { encoding: "utf8", flag: "w" });
      fs.renameSync(temporary, filename);
    }
  };
  try {
    const first = createWorldFeatureIdentityAdapter({ storage, world: fakeWorld() });
    const root = reserveRoot(first, "haven");
    const child = first.reserve({ bodyId: "haven", kind: "district", authoredKey: "process-restart-district", template: "district-v1", parentId: root.id });
    const script = [
      '"use strict";',
      'const fs = require("node:fs");',
      'const { createWorldFeatureIdentityAdapter } = require(' + JSON.stringify(path.resolve(__dirname, "../tools/world-feature/identity-adapter.cjs")) + ');',
      'const filename = process.env.M3_IDENTITY_FILE;',
      'const storage = { persistent:true, getItem(){ return fs.existsSync(filename) ? fs.readFileSync(filename,"utf8") : null; }, setItem(_key,value){ const tmp=filename+".tmp"; fs.writeFileSync(tmp,value,"utf8"); fs.renameSync(tmp,filename); } };',
      'const world = { get(){ return null; }, register(){ throw new Error("unexpected registration"); } };',
      'const adapter = createWorldFeatureIdentityAdapter({ storage, world });',
      'const records = adapter.list();',
      'const child = records.find(record => record.authoredKey === "process-restart-district");',
      'if (!child || child.status !== "reserved" || !records.some(record => record.id === child.parentId && record.kind === "body")) process.exit(4);',
      'const reused = adapter.reserve({ bodyId:"haven", kind:"district", authoredKey:"process-restart-district", template:"district-v1", parentId:child.parentId });',
      'process.stdout.write(JSON.stringify({ count:records.length, id:child.id, parentId:child.parentId, reused:reused.reused }));'
    ].join("\n");
    const result = spawnSync(process.execPath, ["-e", script], {
      encoding: "utf8",
      env: { ...process.env, M3_IDENTITY_FILE: filename }
    });
    assert.equal(result.status, 0, result.stderr || "Child process failed.");
    const observed = JSON.parse(result.stdout);
    assert.equal(observed.count, 2);
    assert.equal(observed.id, child.id);
    assert.equal(observed.parentId, root.id);
    assert.equal(observed.reused, true);
    assert.equal(first.list().length, 2);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});


test("retirement is leaf-only, durable-before-publication, and idempotent", () => {
  const values = new Map();
  let failWrites = false;
  const storage = {
    persistent: true,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { if (failWrites) throw new Error("simulated retirement storage failure"); values.set(key, value); }
  };
  const world = fakeWorld();
  const adapter = createWorldFeatureIdentityAdapter({ storage, world });
  const root = reserveRoot(adapter, "haven");
  const child = adapter.reserve({ bodyId: "haven", kind: "district", authoredKey: "retirement-child", parentId: root.id });
  assert.throws(() => adapter.markRetired(root.id), /non-retired logical children/);
  assert.equal(adapter.getReservation(root.id).status, "reserved");
  assert.equal(adapter.getReservation(child.id).status, "reserved");

  failWrites = true;
  assert.throws(() => adapter.markRetired(child.id), /simulated retirement storage failure/);
  assert.equal(adapter.getReservation(child.id).status, "reserved");
  assert.equal(adapter.list().length, 2);

  failWrites = false;
  const retiredChild = adapter.markRetired(child.id);
  assert.equal(retiredChild.status, "retired");
  assert.equal(adapter.markRetired(child.id).reused, true);
  assert.throws(() => adapter.reserve({ bodyId: "haven", kind: "district", authoredKey: "retirement-child", parentId: root.id }), /never be reused/);
  assert.equal(adapter.markRetired(root.id).status, "retired");
  const reloaded = createWorldFeatureIdentityAdapter({ storage, world });
  assert.equal(reloaded.getReservation(root.id).status, "retired");
  assert.equal(reloaded.getReservation(child.id).status, "retired");
});

test("registered definitions persist and rebuild updates One World metadata atomically",()=>{
  const storage=memoryStorage(),world=fakeWorld(),adapter=createWorldFeatureIdentityAdapter({storage,world});
  const spec={bodyId:"haven",kind:"body",authoredKey:"identity-update-root",template:"world-root",parentId:null};
  const id=deterministicFeatureId(spec),object={uuid:"identity-update-object"};
  const initial=definition(id,"haven","body","Original",null);
  adapter.registerFeature({definition:initial,object,authoredKey:spec.authoredKey,template:spec.template});
  assert.equal(adapter.getReservation(id).definition.name,"Original");
  const changed={...initial,name:"Rebuilt",version:2};
  adapter.updateDefinition(id,changed);
  assert.equal(adapter.getReservation(id).definition.name,"Rebuilt");
  assert.equal(world.get(id).metadata.worldFeatureDefinition.name,"Rebuilt");
  assert.equal(world.get(id).metadata.featureVersion,2);
});
test("a failed construction can restore a registered reservation only after One World removal",()=>{
  const world=fakeWorld(),adapter=createWorldFeatureIdentityAdapter({storage:memoryStorage(),world});
  const spec={bodyId:"haven",kind:"body",authoredKey:"identity-rollback-root",template:"world-root",parentId:null};
  const id=deterministicFeatureId(spec),object={uuid:"identity-rollback-object"};
  adapter.registerFeature({definition:definition(id,"haven","body","Rollback",null),object,authoredKey:spec.authoredKey,template:spec.template});
  assert.throws(()=>adapter.markReserved(id),/while its One World entity remains/);
  world.entities.delete(id);
  assert.equal(adapter.markReserved(id).status,"reserved");
});

test("identity reparent updates the durable graph and One World metadata with a compensating rollback",()=>{
  const world=fakeWorld(),adapter=createWorldFeatureIdentityAdapter({storage:memoryStorage(),world});
  const rootSpec={bodyId:"haven",kind:"body",authoredKey:"reparent-root",template:"world-root",parentId:null};
  const rootId=deterministicFeatureId(rootSpec),rootObject={uuid:"reparent-root"};
  adapter.registerFeature({definition:definition(rootId,"haven","body","Root",null),object:rootObject,authoredKey:rootSpec.authoredKey,template:rootSpec.template});
  const parentSpec=(key)=>({bodyId:"haven",kind:"district",authoredKey:key,template:"district-v1",parentId:rootId});
  const parentA=parentSpec("reparent-parent-a"),parentB=parentSpec("reparent-parent-b");
  const parentAId=deterministicFeatureId(parentA),parentBId=deterministicFeatureId(parentB);
  adapter.registerFeature({definition:definition(parentAId,"haven","district","Parent A",rootId),object:{uuid:"reparent-a"},authoredKey:parentA.authoredKey,template:parentA.template});
  adapter.registerFeature({definition:definition(parentBId,"haven","district","Parent B",rootId),object:{uuid:"reparent-b"},authoredKey:parentB.authoredKey,template:parentB.template});
  const childSpec={bodyId:"haven",kind:"building",authoredKey:"reparent-child",template:"building-v1",parentId:parentAId};
  const childId=deterministicFeatureId(childSpec);
  adapter.registerFeature({definition:definition(childId,"haven","building","Child",parentAId),object:{uuid:"reparent-child"},authoredKey:childSpec.authoredKey,template:childSpec.template});
  const rollback=adapter.reparent(childId,parentBId);
  assert.equal(adapter.getReservation(childId).parentId,parentBId);
  assert.equal(world.get(childId).parentId,parentBId);
  assert.equal(world.get(childId).metadata.logicalParentId,parentBId);
  assert.throws(()=>adapter.reparent(parentBId,childId),/cycle/);
  rollback();
  assert.equal(adapter.getReservation(childId).parentId,parentAId);
  assert.equal(world.get(childId).parentId,parentAId);
});
