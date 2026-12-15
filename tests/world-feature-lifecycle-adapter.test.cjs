"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createWorldFeatureLifecycle } = require("../tools/world-feature/lifecycle-adapter.cjs");
const { createAtomicWorldFeatureSwap } = require("../tools/world-feature/runtime-resource-adapters.cjs");
const { createWorldFeatureLifecycleJournal } = require("../tools/world-feature/lifecycle-journal.cjs");

function fixture(options) {
  const config = options || {};
  const entities = new Map();
  const reservations = new Map();
  const events = [];
  const identity = {
    world: { remove(id) { events.push("remove:" + id); if (config.failRemove) { config.failRemove = false; throw new Error("injected One World removal failure"); } entities.delete(id); return true; } },
    registerFeature({ definition, object }) {
      events.push("register:" + definition.id);
      const reservation = reservations.get(definition.id) || { id: definition.id, parentId: definition.parentId, status: "registered" };
      reservations.set(definition.id, reservation);
      const entity = { id: definition.id, object };
      entities.set(definition.id, entity);
      return { entity, reservation };
    },
    lookup(id) { return entities.get(id) || null; },
    getReservation(id) { return reservations.get(id) || null; },
    markRetired(id) { const item = reservations.get(id); item.status = "retired"; events.push("tombstone:" + id); return { ...item }; },
    rollbackRegistration(id) { const item = reservations.get(id); if (entities.has(id)) throw new Error("entity still registered"); if (item) item.status = "reserved"; events.push("reset-reservation:" + id); },
    list() { return Array.from(reservations.values()).map(item => ({ ...item })); }
  };
  const resources = (config.resources || ["render", "collision", "support"]).map(resource => {
    if (typeof resource !== "string") return resource;
    const name = resource;
    return {
      name,
      create(context) {
        events.push("create:" + name + ":" + context.id);
        if (config.failAt === name) throw new Error("injected " + name + " failure");
        return { name, id: context.id };
      },
      dispose(handle) { events.push("dispose:" + handle.name + ":" + handle.id); if (config.failDispose === handle.name) throw new Error("injected dispose failure"); }
    };
  });
  return { lifecycle: createWorldFeatureLifecycle({ identity, resources, swapResources: config.swapResources, journal: config.journal }), identity, entities, reservations, events, config, resources };
}
function definition(id, parentId) {
  return { id, parentId: parentId === undefined ? null : parentId, bodyId: "haven", kind: "building", version: 1 };
}

test("construction registers One World first and then creates resources in declared order", async () => {
  const f = fixture();
  const result = await f.lifecycle.construct({ definition: definition("haven.building.test"), object: {} });
  assert.equal(result.state, "active");
  assert.deepEqual(result.resourceNames, ["render", "collision", "support"]);
  assert.deepEqual(f.events.slice(0, 4), ["register:haven.building.test", "create:render:haven.building.test", "create:collision:haven.building.test", "create:support:haven.building.test"]);
});

for (const failingStage of ["render", "collision", "support"]) {
  test("failure at " + failingStage + " rolls back all completed stages in reverse order", async () => {
    const f = fixture({ failAt: failingStage });
    await assert.rejects(
      f.lifecycle.construct({ definition: definition("haven.building.fail"), object: {} }),
      error => error.name === "WorldFeatureLifecycleError" && /injected/.test(error.message) && error.rollbackErrors.length === 0
    );
    assert.equal(f.entities.size, 0);
    assert.equal(f.identity.lookup("haven.building.fail"), null);
    assert.equal(f.reservations.get("haven.building.fail").status, "reserved");
    const disposals = f.events.filter(event => event.startsWith("dispose:"));
    const expected = failingStage === "render" ? [] : failingStage === "collision" ? ["dispose:render:haven.building.fail"] : ["dispose:collision:haven.building.fail", "dispose:render:haven.building.fail"];
    assert.deepEqual(disposals, expected);
    assert.equal(f.events.at(-1), "reset-reservation:haven.building.fail");
  });
}

test("identity registration failure is compensated when One World inserted before throwing", async () => {
  const f = fixture();
  const original = f.identity.registerFeature;
  f.identity.registerFeature = async input => { original(input); throw new Error("post-registration persistence failure"); };
  const lifecycle = createWorldFeatureLifecycle({ identity: f.identity, resources: [] });
  await assert.rejects(lifecycle.construct({ definition: definition("haven.building.partial"), object: {} }), /construction failed/);
  assert.equal(f.entities.size, 0);
  assert.equal(f.reservations.get("haven.building.partial").status, "reserved");
});

test("resource teardown failure retains One World entity and reservation for safe retry", async () => {
  const f = fixture({ failDispose: "collision" });
  await f.lifecycle.construct({ definition: definition("haven.building.teardown"), object: {} });
  await assert.rejects(f.lifecycle.retire("haven.building.teardown"), error => error.name === "WorldFeatureLifecycleError");
  assert.ok(f.identity.lookup("haven.building.teardown"));
  assert.equal(f.reservations.get("haven.building.teardown").status, "registered");
});

test("retirement is idempotent and tombstones identity only after complete teardown", async () => {
  const f = fixture();
  await f.lifecycle.construct({ definition: definition("haven.building.retire"), object: {} });
  const first = await f.lifecycle.retire("haven.building.retire");
  const second = await f.lifecycle.retire("haven.building.retire");
  assert.equal(first.state, "retired");
  assert.equal(second.retired[0].reused, true);
  assert.equal(f.entities.size, 0);
  assert.equal(f.reservations.get("haven.building.retire").status, "retired");
});

test("parent retirement rejects active children unless cascade is explicitly selected", async () => {
  const f = fixture({ resources: [] });
  await f.lifecycle.construct({ definition: definition("haven.building.parent"), object: {} });
  await f.lifecycle.construct({ definition: definition("haven.room.child", "haven.building.parent"), object: {} });
  await assert.rejects(f.lifecycle.retire("haven.building.parent"), /active children/);
  const result = await f.lifecycle.retire("haven.building.parent", { removalPolicy: "cascade" });
  assert.deepEqual(result.retired.map(item => item.id), ["haven.room.child", "haven.building.parent"]);
  assert.equal(f.entities.size, 0);
});

test("retirement attempts child-first cascade and preserves parent when child teardown fails", async () => {
  const f = fixture({ failDispose: "collision" });
  await f.lifecycle.construct({ definition: definition("haven.building.parent"), object: {} });
  await f.lifecycle.construct({ definition: definition("haven.room.child", "haven.building.parent"), object: {} });
  await assert.rejects(f.lifecycle.retire("haven.building.parent", { removalPolicy: "cascade" }), /Resource teardown failed/);
  assert.ok(f.identity.lookup("haven.building.parent"));
  assert.ok(f.identity.lookup("haven.room.child"));
});

test("failed compensation preserves handles and identity until retryCleanup completes", async () => {
  const f = fixture({ failAt: "collision", failDispose: "render" });
  await assert.rejects(
    f.lifecycle.construct({ definition: definition("haven.building.cleanup-pending"), object: {} }),
    error => error.name === "WorldFeatureLifecycleError" && error.rollbackErrors.length === 1
  );
  assert.ok(f.identity.lookup("haven.building.cleanup-pending"));
  assert.equal(f.reservations.get("haven.building.cleanup-pending").status, "registered");
  assert.equal(f.lifecycle.get("haven.building.cleanup-pending").state, "cleanup-required");
  f.config.failDispose = null;
  const result = await f.lifecycle.retryCleanup("haven.building.cleanup-pending");
  assert.equal(result.state, "reserved");
  assert.equal(f.identity.lookup("haven.building.cleanup-pending"), null);
  assert.equal(f.reservations.get("haven.building.cleanup-pending").status, "reserved");
  assert.equal(f.lifecycle.get("haven.building.cleanup-pending"), null);
});


test("failed One World removal during construction compensation retains retry state", async () => {
  const f = fixture({ failAt: "render", failRemove: true });
  await assert.rejects(
    f.lifecycle.construct({ definition: definition("haven.building.remove-retry"), object: {} }),
    error => error.name === "WorldFeatureLifecycleError" && error.rollbackErrors.length === 1
  );
  assert.ok(f.identity.lookup("haven.building.remove-retry"));
  assert.equal(f.reservations.get("haven.building.remove-retry").status, "registered");
  assert.equal(f.lifecycle.get("haven.building.remove-retry").state, "cleanup-required");
  const result = await f.lifecycle.retryCleanup("haven.building.remove-retry");
  assert.equal(result.state, "reserved");
  assert.equal(f.identity.lookup("haven.building.remove-retry"), null);
  assert.equal(f.reservations.get("haven.building.remove-retry").status, "reserved");
});

test("retirement can retry One World removal without disposing resources twice", async () => {
  const f = fixture({ failRemove: true });
  await f.lifecycle.construct({ definition: definition("haven.building.retire-remove-retry"), object: {} });
  await assert.rejects(f.lifecycle.retire("haven.building.retire-remove-retry"), /injected One World removal failure/);
  const disposalCount = f.events.filter(event => event.startsWith("dispose:")).length;
  assert.equal(disposalCount, 3);
  const result = await f.lifecycle.retire("haven.building.retire-remove-retry");
  assert.equal(result.state, "retired");
  assert.equal(f.events.filter(event => event.startsWith("dispose:")).length, disposalCount);
  assert.equal(f.reservations.get("haven.building.retire-remove-retry").status, "retired");
});

test("concurrent duplicate construction is rejected before duplicate resources can be created", async () => {
  let release;
  const resources = [{
    name: "gate",
    create() { return new Promise(resolve => { release = () => resolve({ name: "gate" }); }); },
    dispose() {}
  }];
  const f = fixture({ resources });
  const input = { definition: definition("haven.building.concurrent"), object: {} };
  const first = f.lifecycle.construct(input);
  await Promise.resolve();
  await assert.rejects(f.lifecycle.construct(input), /already in progress/);
  release();
  const result = await first;
  assert.equal(result.state, "active");
  assert.equal(f.events.filter(event => event === "register:haven.building.concurrent").length, 1);
});


test("replacement stages all resources before atomic swap and disposes old resources afterward", async () => {
  const f = fixture({ swapResources({ id }) { f.events.push("swap:" + id); } });
  await f.lifecycle.construct({ definition: definition("haven.building.replace"), object: {} });
  const result = await f.lifecycle.replace("haven.building.replace", { metadata: { rebuilt: true } });
  const swapIndex = f.events.indexOf("swap:haven.building.replace");
  const firstOldDispose = f.events.findIndex(event => event.startsWith("dispose:"));
  assert.ok(swapIndex >= 0);
  assert.ok(firstOldDispose > swapIndex);
  assert.equal(result.revision, 2);
  assert.equal(f.lifecycle.get("haven.building.replace").revision, 2);
  assert.equal(f.identity.lookup("haven.building.replace").id, "haven.building.replace");
});

test("replacement staging failure preserves the previous active feature", async () => {
  const f = fixture({ swapResources() { f.events.push("swap"); } });
  await f.lifecycle.construct({ definition: definition("haven.building.replace-stage-fail"), object: {} });
  const originalEntity = f.identity.lookup("haven.building.replace-stage-fail");
  f.config.failAt = "collision";
  await assert.rejects(f.lifecycle.replace("haven.building.replace-stage-fail"), /staging failed/);
  assert.equal(f.identity.lookup("haven.building.replace-stage-fail"), originalEntity);
  assert.equal(f.lifecycle.get("haven.building.replace-stage-fail").revision, 1);
  assert.equal(f.events.includes("swap"), false);
});

test("swap failure preserves old active resources and retries staged cleanup", async () => {
  const f = fixture({
    failDispose: "render",
    swapResources() { throw new Error("injected atomic swap failure"); }
  });
  await f.lifecycle.construct({ definition: definition("haven.building.replace-swap-fail"), object: {} });
  await assert.rejects(f.lifecycle.replace("haven.building.replace-swap-fail"), error => error.name === "WorldFeatureLifecycleError" && error.rollbackErrors.length === 1);
  assert.equal(f.lifecycle.get("haven.building.replace-swap-fail").revision, 1);
  assert.equal(f.lifecycle.get("haven.building.replace-swap-fail").cleanupPending, true);
  f.config.failDispose = null;
  const cleanup = await f.lifecycle.retryCleanup("haven.building.replace-swap-fail");
  assert.equal(cleanup.state, "active");
  assert.equal(f.lifecycle.get("haven.building.replace-swap-fail").cleanupPending, false);
  assert.ok(f.identity.lookup("haven.building.replace-swap-fail"));
});

test("committed replacement remains active while superseded-resource cleanup is retried", async () => {
  const f = fixture({
    failDispose: "render",
    swapResources() { f.events.push("swap-committed"); }
  });
  await f.lifecycle.construct({ definition: definition("haven.building.replace-old-cleanup"), object: {} });
  await assert.rejects(f.lifecycle.replace("haven.building.replace-old-cleanup"), /Replacement committed/);
  assert.equal(f.lifecycle.get("haven.building.replace-old-cleanup").revision, 2);
  assert.equal(f.lifecycle.get("haven.building.replace-old-cleanup").cleanupPending, true);
  f.config.failDispose = null;
  const cleanup = await f.lifecycle.retryCleanup("haven.building.replace-old-cleanup");
  assert.equal(cleanup.state, "active");
  assert.equal(f.lifecycle.get("haven.building.replace-old-cleanup").revision, 2);
  assert.equal(f.lifecycle.get("haven.building.replace-old-cleanup").cleanupPending, false);
});


test("parent cascade retirement is blocked while a child replacement is in flight", async () => {
  let finishSwap;
  const f = fixture({
    swapResources() { return new Promise(resolve => { finishSwap = resolve; }); }
  });
  await f.lifecycle.construct({ definition: definition("haven.building.concurrent-parent"), object: {} });
  await f.lifecycle.construct({ definition: definition("haven.room.concurrent-child", "haven.building.concurrent-parent"), object: {} });
  const replacement = f.lifecycle.replace("haven.room.concurrent-child");
  for (let i = 0; i < 12 && !finishSwap; i++) await Promise.resolve();
  assert.equal(typeof finishSwap, "function");
  await assert.rejects(
    f.lifecycle.retire("haven.building.concurrent-parent", { removalPolicy: "cascade" }),
    /already in progress for this retirement tree/
  );
  finishSwap();
  await replacement;
  const retired = await f.lifecycle.retire("haven.building.concurrent-parent", { removalPolicy: "cascade" });
  assert.deepEqual(retired.retired.map(item => item.id), ["haven.room.concurrent-child", "haven.building.concurrent-parent"]);
});


function journalStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); }
  };
}

test("lifecycle writes durable active manifests and restores resources after adapter recreation", async () => {
  const storage = journalStorage();
  const journal = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-lifecycle-restore" });
  const f = fixture({ journal });
  const id = "haven.building.reload";
  const feature = definition(id);
  await f.lifecycle.construct({ definition: feature, object: { id } });
  const manifest = journal.get(id);
  assert.equal(manifest.state, "active");
  assert.deepEqual(manifest.resourceNames, ["render", "collision", "support"]);
  assert.equal(manifest.revision, 1);

  const restored = createWorldFeatureLifecycle({ identity: f.identity, resources: f.resources, journal });
  const result = await restored.restore({ id, object: { id, restored: true }, definition: feature });
  assert.equal(result.state, "active");
  assert.equal(result.restored, true);
  assert.deepEqual(restored.get(id).resourceNames, ["render", "collision", "support"]);
  assert.equal(journal.get(id).state, "active");
});

test("reconcile reconstructs all active journal entries through a caller-supplied object resolver", async () => {
  const storage = journalStorage();
  const journal = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-lifecycle-reconcile" });
  const f = fixture({ journal });
  const id = "haven.building.reconcile";
  await f.lifecycle.construct({ definition: definition(id), object: { id } });
  const restored = createWorldFeatureLifecycle({ identity: f.identity, resources: f.resources, journal });
  const result = await restored.reconcile({ resolveObject(entry, entity) { return { id: entry.id, source: entity.object }; } });
  assert.equal(result.pass, true);
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].restored, true);
  assert.equal(restored.get(id).state, "active");
});

test("durable manifest write failure compensates construction and removes its journal entry", async () => {
  const storage = journalStorage();
  const durable = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-lifecycle-fault" });
  const journal = {
    write(entry) {
      if (entry.state === "active") throw new Error("injected active-manifest storage failure");
      return durable.write(entry);
    },
    get: durable.get,
    list: durable.list,
    remove: durable.remove
  };
  const f = fixture({ journal });
  await assert.rejects(
    f.lifecycle.construct({ definition: definition("haven.building.journal-fail"), object: {} }),
    error => error.name === "WorldFeatureLifecycleError" && /storage failure/.test(error.message)
  );
  assert.equal(f.entities.size, 0);
  assert.equal(f.reservations.get("haven.building.journal-fail").status, "reserved");
  assert.equal(durable.get("haven.building.journal-fail"), null);
});

test("retirement records its durable tombstone only after One World removal", async () => {
  const storage = journalStorage();
  const journal = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-lifecycle-retire" });
  const f = fixture({ journal });
  const id = "haven.building.journal-retire";
  await f.lifecycle.construct({ definition: definition(id), object: {} });
  const result = await f.lifecycle.retire(id);
  assert.equal(result.state, "retired");
  assert.equal(f.identity.lookup(id), null);
  assert.equal(journal.get(id).state, "retired");
});


test("restore serializes duplicate in-flight resource reconstruction", async () => {
  const storage = journalStorage();
  const journal = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-restore-concurrency" });
  const f = fixture({ journal });
  const id = "haven.building.restore-concurrent";
  await f.lifecycle.construct({ definition: definition(id), object: { id } });
  let finish;
  const resources = [{
    name: "rebuild-gate",
    create() { return new Promise(resolve => { finish = () => resolve({ restored: true }); }); },
    dispose() {}
  }];
  const restored = createWorldFeatureLifecycle({ identity: f.identity, resources, journal });
  const first = restored.restore({ id, object: { id, restored: true } });
  await Promise.resolve();
  await assert.rejects(restored.restore({ id, object: { id, duplicate: true } }), /already in progress/);
  finish();
  const result = await first;
  assert.equal(result.state, "active");
  assert.equal(restored.get(id).resourceNames[0], "rebuild-gate");
});

test("reconcile repairs a stale retiring journal entry when identity is already tombstoned", async () => {
  const storage = journalStorage();
  const journal = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-tombstone-reconcile" });
  const f = fixture({ journal });
  const id = "haven.building.tombstone-reconcile";
  const feature = definition(id);
  await f.lifecycle.construct({ definition: feature, object: { id } });
  f.entities.delete(id);
  f.reservations.get(id).status = "retired";
  journal.write({
    id, state: "retiring", revision: 1, definition: feature, metadata: {},
    resourceNames: ["render", "collision", "support"]
  });
  const restored = createWorldFeatureLifecycle({ identity: f.identity, resources: [], journal });
  const result = await restored.reconcile({ resolveObject() { throw new Error("must not resolve tombstoned feature"); } });
  assert.equal(result.pass, true);
  assert.equal(result.results[0].state, "retired");
  assert.equal(journal.get(id).state, "retired");
});

test("retryCleanup can finish journal removal after reservation rollback already succeeded", async () => {
  const storage = journalStorage();
  const durable = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-retry-journal-remove" });
  let failRemove = true;
  const journal = {
    write: durable.write,
    get: durable.get,
    list: durable.list,
    remove(id) {
      if (failRemove) { failRemove = false; throw new Error("injected journal removal failure"); }
      return durable.remove(id);
    }
  };
  const f = fixture({ journal, failAt: "collision", failDispose: "render" });
  const id = "haven.building.journal-remove-retry";
  await assert.rejects(f.lifecycle.construct({ definition: definition(id), object: {} }));
  f.config.failDispose = null;
  await assert.rejects(f.lifecycle.retryCleanup(id), /journal removal failure/);
  assert.equal(f.identity.lookup(id), null);
  assert.equal(f.reservations.get(id).status, "reserved");
  const result = await f.lifecycle.retryCleanup(id);
  assert.equal(result.state, "reserved");
  assert.equal(durable.get(id), null);
});


test("incomplete atomic swap compensation retains old handles and retryCleanup restores the prior active feature", async () => {
  let failOldRenderDeactivation = true;
  let failOldCollisionReactivation = true;
  const created = [];
  const resources = ["render", "collision", "support"].map(name => ({
    name,
    create(context) {
      const handle = { name, revision: context.revision || 1, active: !context.replacement, disposed: false };
      handle.activate = () => {
        if (handle.active) return;
        if (handle.revision === 1 && name === "collision" && failOldCollisionReactivation) {
          failOldCollisionReactivation = false;
          throw new Error("injected old collision reactivation failure");
        }
        handle.active = true;
      };
      handle.deactivate = () => {
        if (!handle.active) return;
        if (handle.revision === 1 && name === "render" && failOldRenderDeactivation) {
          failOldRenderDeactivation = false;
          throw new Error("injected old render deactivation failure");
        }
        handle.active = false;
      };
      handle.dispose = () => { if (handle.active) handle.deactivate(); handle.disposed = true; };
      created.push(handle);
      return handle;
    },
    dispose(handle) { handle.dispose(); }
  }));
  const f = fixture({ resources, swapResources: createAtomicWorldFeatureSwap() });
  const id = "haven.building.swap-rollback-retry";
  await f.lifecycle.construct({ definition: definition(id), object: { id } });
  await assert.rejects(
    f.lifecycle.replace(id),
    error => error.name === "WorldFeatureLifecycleError" && error.rollbackErrors.length > 0
  );
  const pending = f.lifecycle.get(id);
  assert.equal(pending.state, "cleanup-required");
  assert.equal(pending.cleanupPending, true);
  const previousHandles = created.filter(handle => handle.revision === 1);
  const stagedHandles = created.filter(handle => handle.revision === 2);
  assert.ok(previousHandles.some(handle => !handle.active));
  assert.ok(stagedHandles.every(handle => handle.disposed));

  const retry = await f.lifecycle.retryCleanup(id);
  assert.equal(retry.state, "active");
  assert.equal(retry.revision, 1);
  assert.equal(f.lifecycle.get(id).state, "active");
  assert.equal(f.lifecycle.get(id).cleanupPending, false);
  assert.ok(previousHandles.every(handle => handle.active));
});


test("construction journal removal failure is retained as a retryable cleanup record", async () => {
  const storage = journalStorage();
  const durable = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-construction-journal-remove" });
  let failRemove = true;
  const journal = {
    write: durable.write,
    get: durable.get,
    list: durable.list,
    remove(id) {
      if (failRemove) { failRemove = false; throw new Error("injected construction journal remove failure"); }
      return durable.remove(id);
    }
  };
  const f = fixture({ journal, failAt: "render" });
  const id = "haven.building.construct-journal-remove";
  await assert.rejects(
    f.lifecycle.construct({ definition: definition(id), object: {} }),
    error => error.name === "WorldFeatureLifecycleError" &&
      error.rollbackErrors.some(item => /construction journal remove failure/.test(item.error.message))
  );
  assert.equal(f.entities.size, 0);
  assert.equal(f.reservations.get(id).status, "reserved");
  assert.equal(f.lifecycle.get(id).state, "cleanup-required");
  const result = await f.lifecycle.retryCleanup(id);
  assert.equal(result.state, "reserved");
  assert.equal(f.lifecycle.get(id), null);
  assert.equal(durable.get(id), null);
});

test("replacement journal finalization failure rolls back resources and is retried without rebuilding", async () => {
  const storage = journalStorage();
  const durable = createWorldFeatureLifecycleJournal({ storage, storageKey: "m4-replacement-journal-finalize" });
  let failRevisionTwoActiveWrite = true;
  const journal = {
    write(entry) {
      if (entry.state === "active" && entry.revision === 2 && failRevisionTwoActiveWrite) {
        failRevisionTwoActiveWrite = false;
        throw new Error("injected replacement journal finalization failure");
      }
      return durable.write(entry);
    },
    get: durable.get,
    list: durable.list,
    remove: durable.remove
  };
  const resources = ["render", "collision"].map(name => ({
    name,
    create(context) {
      const handle = { name, revision: context.revision || 1, active: !context.replacement, disposed: false };
      handle.activate = () => { handle.active = true; };
      handle.deactivate = () => { handle.active = false; };
      handle.dispose = () => { handle.deactivate(); handle.disposed = true; };
      return handle;
    },
    dispose(handle) { handle.dispose(); }
  }));
  const f = fixture({ journal, resources, swapResources: createAtomicWorldFeatureSwap() });
  const id = "haven.building.replacement-journal-finalize";
  await f.lifecycle.construct({ definition: definition(id), object: {} });
  await assert.rejects(f.lifecycle.replace(id), /durable journal update failed/);
  const pending = f.lifecycle.get(id);
  assert.equal(pending.state, "cleanup-required");
  assert.equal(pending.cleanupPending, true);
  assert.equal(pending.revision, 1);
  assert.equal(durable.get(id).state, "replacing");
  const result = await f.lifecycle.retryCleanup(id);
  assert.equal(result.state, "active");
  assert.equal(result.revision, 1);
  assert.equal(durable.get(id).state, "active");
  assert.equal(durable.get(id).revision, 1);
});
