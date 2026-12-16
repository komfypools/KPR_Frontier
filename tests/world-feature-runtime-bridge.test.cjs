"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createWorldFeatureRuntimeBridge } = require("../tools/world-feature/runtime-bridge.cjs");
const { createWorldFeatureRuntimeResources } = require("../tools/world-feature/runtime-resource-adapters.cjs");

function object3D(name) {
  const object = {
    isObject3D: true, name, parent: null, userData: {}, children: [],
    add(child) { if (child.parent) child.parent.remove(child); this.children.push(child); child.parent = this; },
    remove(child) { this.children = this.children.filter(item => item !== child); child.parent = null; },
    geometry: { dispose() {} }, material: { dispose() {} },
    traverse(callback) { callback(this); for (const child of this.children) child.traverse ? child.traverse(callback) : callback(child); }
  };
  return object;
}
function fixture(options) {
  const config = options || {};
  const events = [];
  const worldEntities = new Map();
  const solidColliders = [];
  const walkableSurfaces = [];
  const registeredActions = new Map();
  const actions = {
    register(name, spec) { if (registeredActions.has(name)) throw new Error("duplicate action"); registeredActions.set(name, spec); },
    unregister(name) { return registeredActions.delete(name); },
    execute(name, params) {
      const spec = registeredActions.get(name);
      if (!spec) return { ok: false, error: "UNKNOWN_ACTION" };
      const available = spec.available(params || {});
      if (available !== true) return { ok: false, error: "UNAVAILABLE", reason: available };
      try { return { ok: true, result: spec.run(params || {}) }; }
      catch (error) { return { ok: false, error: "ACTION_FAILED", message: error.message }; }
    }
  };
  const scene = {
    children: [],
    add(object) { if (object.parent) object.parent.remove(object); this.children.push(object); object.parent = this; },
    remove(object) { this.children = this.children.filter(item => item !== object); object.parent = null; }
  };
  const registerPhysicalWorldEntity = (object, profile) => {
    worldEntities.set(profile.id, { id: profile.id, object, ...profile });
    events.push("world:register:" + profile.id);
    if (config.failAfterPublish === profile.id) throw new Error("injected post-publication failure");
    return { id: profile.id };
  };
  const removeWorldEntity = id => {
    events.push("world:remove:" + id);
    return worldEntities.delete(id);
  };
  const registerWalkableSurface = (object, id) => {
    object.userData.krWalkableSurface = id;
    walkableSurfaces.push(object);
    if (config.failSupportAfterPush) throw new Error("injected support publication failure");
    registerPhysicalWorldEntity(object, { id: "support:" + id, kind: "support-surface", tags: ["support", "walkable"] });
    object.userData.krWorldId = "support:" + id;
    return id;
  };
  let invalidations = 0;
  const bridge = createWorldFeatureRuntimeBridge({
    THREE: { Group: function Group() { return object3D("bridge-marker"); } },
    scene, solidColliders, walkableSurfaces,
    registerPhysicalWorldEntity, removeWorldEntity, registerWalkableSurface, actions,
    invalidateCollision() { invalidations += 1; }
  });
  return { bridge, events, worldEntities, solidColliders, walkableSurfaces, scene, registeredActions, invalidations: () => invalidations };
}

test("runtime bridge registers and unregisters colliders in both the collision set and One World", () => {
  const f = fixture();
  const collider = object3D("wall-collider");
  const handle = f.bridge.colliders.register(collider, { id: "haven.wall:collision", ownerId: "haven.wall" });
  assert.equal(f.solidColliders[0], collider);
  assert.equal(f.worldEntities.get(handle.id).object, collider);
  assert.ok(f.worldEntities.get(handle.id).tags.includes("collision"));
  assert.equal(f.bridge.colliders.unregister(handle), true);
  assert.equal(f.solidColliders.length, 0);
  assert.equal(f.worldEntities.has(handle.id), false);
  assert.equal(f.bridge.colliders.unregister(handle), false);
  assert.equal(f.invalidations(), 2);
});

test("runtime bridge removes partially published collider identity and collision-set entry on failure", () => {
  const id = "haven.wall.partial:collision";
  const f = fixture({ failAfterPublish: id });
  const collider = object3D("partial-wall");
  assert.throws(() => f.bridge.colliders.register(collider, { id, ownerId: "haven.wall" }), /post-publication failure/);
  assert.equal(f.solidColliders.length, 0);
  assert.equal(f.worldEntities.has(id), false);
});

test("runtime bridge registers support surfaces and compensates partial support-array publication", () => {
  const f = fixture();
  const surface = object3D("deck");
  const id = f.bridge.physics.registerSupportSurface(surface, "haven.station.deck");
  assert.equal(id, "haven.station.deck");
  assert.equal(f.walkableSurfaces[0], surface);
  assert.equal(f.bridge.physics.unregisterSupportSurface(id, surface), true);
  assert.equal(f.walkableSurfaces.length, 0);
  assert.equal(f.worldEntities.has("support:" + id), false);

  const failed = fixture({ failSupportAfterPush: true });
  const partial = object3D("partial-deck");
  assert.throws(() => failed.bridge.physics.registerSupportSurface(partial, "haven.station.partial"), /support publication failure/);
  assert.equal(failed.walkableSurfaces.length, 0);
  assert.equal(failed.worldEntities.size, 0);
});

test("navigation and interaction markers inherit owner transforms and publish queryable One World tags", () => {
  const f = fixture();
  const owner = object3D("shop");
  const nav = f.bridge.navigation.register(owner, { id: "haven.shop:navigation", ownerId: "haven.shop" });
  const interact = f.bridge.interactions.register(owner, { id: "haven.shop:interaction", ownerId: "haven.shop", metadata: { action: "open-door" } });
  assert.equal(nav.marker.parent, owner);
  assert.equal(interact.marker.parent, owner);
  assert.ok(f.worldEntities.get(nav.id).tags.includes("navigation-obstacle"));
  assert.ok(f.worldEntities.get(interact.id).tags.includes("interactable"));
  f.bridge.navigation.unregister(nav);
  f.bridge.interactions.unregister(interact);
  assert.equal(owner.children.length, 0);
  assert.equal(f.worldEntities.size, 0);
});

test("runtime bridge ports compose with resource adapters and dispose all registered resources", () => {
  const f = fixture();
  const resources = createWorldFeatureRuntimeResources({
    ...f.bridge,
    createRenderObject(context) { return object3D(context.id + "-render"); },
    createCollider(context) { return object3D(context.id + "-collider"); },
    createSupportSurface(context) { return object3D(context.id + "-support"); }
  });
  const root = object3D("ranch-building");
  f.scene.add(root);
  const context = { id: "haven.ranch", object: root, definition: { kind: "building" } };
  const handles = resources.map(resource => ({ resource, handle: resource.create(context) }));
  assert.equal(f.solidColliders.length, 1);
  assert.equal(f.walkableSurfaces.length, 1);
  assert.equal(f.worldEntities.size, 4);
  const interactionResource = resources.find(resource => resource.name === "interaction");
  const actionCalls = [];
  const actionContext = {
    ...context, id: "haven.ranch.action-test",
    metadata: {
      actionSpec: {
        name: "haven.ranch.test-console",
        description: "Use the disposable ranch test console",
        params: {},
        run(params) { actionCalls.push(params.command); return "console:" + params.command; }
      }
    }
  };
  const interactionHandle = interactionResource.create(actionContext);
  assert.equal(f.registeredActions.has("haven.ranch.test-console"), true);
  assert.deepEqual(f.bridge.interactions.executeAction("haven.ranch.test-console", { command: "open" }), {
    ok: true, result: "console:open"
  });
  assert.deepEqual(actionCalls, ["open"]);
  interactionResource.dispose(interactionHandle);
  assert.equal(f.registeredActions.has("haven.ranch.test-console"), false);
  for (const item of handles.slice().reverse()) item.resource.dispose(item.handle);
  assert.equal(f.solidColliders.length, 0);
  assert.equal(f.walkableSurfaces.length, 0);
  assert.equal(f.worldEntities.size, 0);
  assert.equal(root.children.length, 0);
  f.scene.remove(root);
});


test("feature interaction publishes an executable action and removes it on lifecycle cleanup", () => {
  const f = fixture();
  const owner = object3D("disposable-platform");
  const calls = [];
  const actionSpec = {
    name: "m7.platform.activate",
    description: "Activate the disposable platform console",
    params: { mode: "string" },
    available: params => params.mode === "engage" ? true : "select engage mode",
    run: params => { calls.push(params.mode); return { activated: true, mode: params.mode }; }
  };
  const handle = f.bridge.interactions.register(owner, {
    id: "m7.platform:interaction", ownerId: "m7.platform", actionSpec
  });
  assert.equal(handle.actionName, actionSpec.name);
  assert.equal(f.registeredActions.has(actionSpec.name), true);
  assert.deepEqual(f.bridge.interactions.executeAction(actionSpec.name, { mode: "invalid" }), {
    ok: false, error: "UNAVAILABLE", reason: "select engage mode"
  });
  assert.deepEqual(f.bridge.interactions.executeAction(actionSpec.name, { mode: "engage" }), {
    ok: true, result: { activated: true, mode: "engage" }
  });
  assert.deepEqual(calls, ["engage"]);
  assert.equal(f.bridge.interactions.unregister(handle), true);
  assert.equal(f.registeredActions.has(actionSpec.name), false);
  assert.deepEqual(f.bridge.interactions.executeAction(actionSpec.name, { mode: "engage" }), {
    ok: false, error: "UNKNOWN_ACTION"
  });
  assert.equal(f.worldEntities.size, 0);
  assert.equal(owner.children.length, 0);
});

test("interaction action registration failure compensates marker and One World publication", () => {
  const f = fixture();
  const owner = object3D("failed-platform");
  assert.throws(() => f.bridge.interactions.register(owner, {
    id: "m7.failed:interaction", ownerId: "m7.failed",
    actionSpec: { name: "m7.failed.activate", run: null }
  }), /actionSpec.run must be a function/);
  assert.equal(f.worldEntities.size, 0);
  assert.equal(owner.children.length, 0);
  assert.equal(f.bridge.interactions.list().length, 0);
});
