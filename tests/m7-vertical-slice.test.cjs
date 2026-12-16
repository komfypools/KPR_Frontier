"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  deterministicFeatureId,
  createWorldFeatureIdentityAdapter
} = require("../tools/world-feature/identity-adapter.cjs");
const {
  validateFeature
} = require("../tools/world-feature/semantic-validator.cjs");
const {
  createWorldFeatureLifecycle
} = require("../tools/world-feature/lifecycle-adapter.cjs");

function memoryStorage() {
  const values = new Map();
  return {
    persistent: true,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); }
  };
}
function featureDefinition({ id, name, kind, parentId }) {
  return {
    schema: "kepler-world-feature/1",
    id, name, kind, version: 1, parentId, bodyId: "haven",
    coordinateFrame: "body-local", units: "m",
    transform: {
      frame: "body-local", positionM: [12, 0, -8],
      rotationQuaternion: [0, 0, 0, 1], scale: [1, 1, 1]
    },
    bounds: {
      frame: "body-local",
      aabb: { min: [-2, 0, -2], max: [2, 3, 2] }
    },
    physical: { collision: [], support: [], navigation: [], interactions: [] },
    lifecycle: { state: "defined", removalPolicy: "reject-if-children" }
  };
}
function createFixture(options = {}) {
  const entities = new Map();
  const events = [];
  const world = {
    get(id) { return entities.get(String(id)) || null; },
    register(object, profile) {
      if (entities.has(profile.id)) throw new Error("duplicate One World ID");
      const entity = {
        id: profile.id, object, name: profile.name, kind: profile.kind,
        parentId: profile.parentId,
        metadata: { ...(profile.metadata || {}), logicalParentId: profile.parentId }
      };
      entities.set(profile.id, entity);
      events.push("world:add:" + profile.id);
      return entity;
    },
    remove(id) {
      events.push("world:remove:" + id);
      return entities.delete(String(id));
    }
  };
  const identity = createWorldFeatureIdentityAdapter({
    storage: memoryStorage(), world, storageKey: "m7-test-identities"
  });
  const bodyAuthoredKey = "haven-body-root";
  const bodyId = deterministicFeatureId({
    bodyId: "haven", kind: "body", authoredKey: bodyAuthoredKey, template: "m7-test"
  });
  const bodyDefinition = featureDefinition({
    id: bodyId, name: "Haven", kind: "body", parentId: null
  });
  identity.registerFeature({
    definition: bodyDefinition, object: { uuid: "m7-haven-body" },
    authoredKey: bodyAuthoredKey, template: "m7-test"
  });

  const authoredKey = "m7-disposable-platform";
  const id = deterministicFeatureId({
    bodyId: "haven", kind: "platform", authoredKey, template: "m7-test"
  });
  const definition = featureDefinition({
    id, name: "M7 Disposable Platform", kind: "platform", parentId: bodyId
  });
  const resources = ["render", "collision", "support", "navigation", "interactions"].map(name => ({
    name,
    create(context) {
      events.push("create:" + name + ":r" + context.revision);
      if (options.failAt === name) throw new Error("injected " + name + " failure");
      return { name, revision: context.revision, active: !context.replacement, disposed: false };
    },
    dispose(handle) {
      if (!handle || handle.disposed) return;
      events.push("dispose:" + name + ":r" + handle.revision);
      handle.disposed = true;
      handle.active = false;
    }
  }));
  const lifecycle = createWorldFeatureLifecycle({
    identity, resources,
    swapResources({ previous, replacement }) {
      for (const item of replacement.resources) item.handle.active = true;
      for (const item of previous.resources) item.handle.active = false;
      events.push("swap:" + id);
    }
  });
  return { world, entities, identity, lifecycle, definition, id, bodyId, authoredKey, events };
}

test("M7 disposable vertical slice validates, constructs under Haven, replaces deterministically, and retires cleanly", async () => {
  const f = createFixture();
  assert.deepEqual(validateFeature(f.definition), []);

  const rootObject = { uuid: "m7-platform-render-root", children: [] };
  const first = await f.lifecycle.construct({
    definition: f.definition, object: rootObject,
    authoredKey: f.authoredKey, template: "m7-test"
  });
  assert.equal(first.id, f.id);
  assert.equal(first.state, "active");
  assert.deepEqual(first.resourceNames, ["render", "collision", "support", "navigation", "interactions"]);

  const entity = f.world.get(f.id);
  assert.ok(entity);
  assert.equal(entity.parentId, f.bodyId);
  assert.equal(entity.metadata.logicalParentId, f.bodyId);
  assert.deepEqual(f.identity.list().filter(record => record.id === f.id).map(record => record.status), ["registered"]);

  const replaced = await f.lifecycle.replace(f.id, {
    definition: f.definition,
    object: { uuid: "m7-platform-render-root-r2", children: [] },
    metadata: { deterministicRebuild: true }
  });
  assert.equal(replaced.state, "active");
  assert.equal(replaced.revision, 2);
  assert.equal(f.lifecycle.get(f.id).revision, 2);
  assert.equal(f.identity.deterministicId({
    bodyId: "haven", kind: "platform", authoredKey: f.authoredKey, template: "m7-test"
  }), f.id);
  assert.equal(f.world.get(f.id).id, f.id);

  const retired = await f.lifecycle.retire(f.id);
  assert.equal(retired.state, "retired");
  assert.equal(f.world.get(f.id), null);
  assert.equal(f.identity.getReservation(f.id).status, "retired");
  assert.equal(f.lifecycle.get(f.id), null);
  assert.ok(f.events.includes("swap:" + f.id));
});

for (const stage of ["render", "collision", "support", "navigation", "interactions"]) {
  test("M7 construction failure at " + stage + " rolls back the disposable feature", async () => {
    const f = createFixture({ failAt: stage });
    const object = { uuid: "m7-failure-" + stage, children: [] };
    await assert.rejects(
      f.lifecycle.construct({
        definition: f.definition, object,
        authoredKey: f.authoredKey, template: "m7-test"
      }),
      error => error.name === "WorldFeatureLifecycleError" && error.rollbackErrors.length === 0
    );
    assert.equal(f.world.get(f.id), null);
    assert.equal(f.identity.getReservation(f.id).status, "reserved");
    assert.equal(f.lifecycle.get(f.id), null);
    assert.equal(f.entities.size, 1, "only the pre-existing Haven body root may remain");
  });
}

test("M7 parent retirement is blocked until its disposable child is retired", async () => {
  const f = createFixture();
  const created = await f.lifecycle.construct({
    definition: f.definition,
    object: { uuid: "m7-parent-policy-platform", children: [] },
    authoredKey: f.authoredKey,
    template: "m7-test"
  });
  assert.equal(created.state, "active");
  assert.equal(f.world.get(f.bodyId).id, f.bodyId);
  assert.equal(f.world.get(f.id).parentId, f.bodyId);

  await assert.rejects(
    f.lifecycle.retire(f.bodyId),
    /active children/
  );
  assert.ok(f.world.get(f.bodyId), "parent must remain registered after rejected retirement");
  assert.ok(f.world.get(f.id), "child must remain registered after rejected parent retirement");
  assert.equal(f.identity.getReservation(f.bodyId).status, "registered");
  assert.equal(f.identity.getReservation(f.id).status, "registered");

  const childRetirement = await f.lifecycle.retire(f.id);
  assert.equal(childRetirement.state, "retired");
  assert.equal(f.world.get(f.id), null);
  assert.ok(f.world.get(f.bodyId), "parent remains until explicitly retired");

  const parentRetirement = await f.lifecycle.retire(f.bodyId);
  assert.equal(parentRetirement.state, "retired");
  assert.equal(f.world.get(f.bodyId), null);
  assert.equal(f.identity.getReservation(f.bodyId).status, "retired");
  assert.equal(f.entities.size, 0, "complete hierarchy cleanup must leave no One World entities");
});


test("M7 live browser acceptance measures and restores the pre-fixture One World entity baseline", () => {
  const source = fs.readFileSync(path.join(__dirname, "../tools/world-feature/m7-runtime-browser-acceptance.cjs"), "utf8");
  const baselineIndex = source.indexOf("const worldEntitiesBefore = api.world.size;");
  const rootRegistrationIndex = source.indexOf("await browserIdentity.register({spec:rootSpec");
  assert.ok(baselineIndex >= 0 && baselineIndex < rootRegistrationIndex, "Capture the entity count before registering the disposable parent root.");
  assert.ok(source.includes("worldEntities:worldEntitiesBefore"));
  assert.ok(source.includes("if(api.world.size!==baseline.worldEntities)throw Error"));
});
