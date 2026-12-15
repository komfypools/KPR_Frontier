"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createWorldFeatureRuntimeResources } = require("../tools/world-feature/runtime-resource-adapters.cjs");

function object3D(name) {
  return {
    isObject3D: true, name, parent: null, userData: {},
    geometry: { disposed: false, dispose() { this.disposed = true; } },
    material: { disposed: false, dispose() { this.disposed = true; } },
    traverse(callback) { callback(this); }
  };
}
function runtimeFixture() {
  const events = [];
  const scene = {
    children: [],
    add(object) { if (object.parent) object.parent.remove(object); this.children.push(object); object.parent = this; events.push("scene:add:" + object.name); },
    remove(object) { this.children = this.children.filter(item => item !== object); object.parent = null; events.push("scene:remove:" + object.name); }
  };
  const world = { remove(id) { events.push("world:remove:" + id); return true; } };
  const physics = {
    registerSupportSurface(object, id) {
      object.userData.krWalkableSurface = id;
      object.userData.krWorldId = "support:" + id;
      events.push("support:register:" + id);
      return id;
    },
    unregisterSupportSurface(id) { events.push("support:unregister:" + id); return true; }
  };
  const registry = name => ({
    register(object, options) { events.push(name + ":register:" + options.id); return { id: options.id, object }; },
    unregister(handle) { events.push(name + ":unregister:" + handle.id); }
  });
  const THREE = { Group: function Group() {} };
  const resources = createWorldFeatureRuntimeResources({
    THREE, scene, world, physics,
    colliders: registry("collision"),
    navigation: registry("navigation"),
    interactions: registry("interaction"),
    createCollider(context) { return object3D(context.id + "-collider"); },
    createSupportSurface(context) { return object3D(context.id + "-support"); }
  });
  return { resources, scene, events };
}

test("runtime adapters attach render objects and register collision, support, navigation and interaction resources", () => {
  const f = runtimeFixture();
  const context = { id: "haven.building.adapter", object: object3D("building-root"), definition: { kind: "building" } };
  const handles = f.resources.map(resource => ({ resource, handle: resource.create(context) }));
  assert.deepEqual(f.resources.map(resource => resource.name), ["render", "collision", "support", "navigation", "interaction"]);
  assert.equal(context.object.parent, f.scene);
  assert.equal(f.scene.children.length, 3);
  assert.ok(f.events.includes("collision:register:haven.building.adapter:collision"));
  assert.ok(f.events.includes("support:register:haven.building.adapter:support"));
  assert.ok(f.events.includes("navigation:register:haven.building.adapter:navigation"));
  assert.ok(f.events.includes("interaction:register:haven.building.adapter:interaction"));
  for (const item of handles.slice().reverse()) item.resource.dispose(item.handle);
  assert.equal(f.scene.children.length, 0);
  assert.ok(f.events.includes("world:remove:support:haven.building.adapter:support"));
  assert.ok(f.events.includes("collision:unregister:haven.building.adapter:collision"));
  assert.ok(f.events.includes("navigation:unregister:haven.building.adapter:navigation"));
  assert.ok(f.events.includes("interaction:unregister:haven.building.adapter:interaction"));
});

test("runtime resource disposal is idempotent and does not destroy caller-owned render objects", () => {
  const f = runtimeFixture();
  const root = object3D("caller-owned-root");
  const render = f.resources[0];
  const handle = render.create({ id: "haven.building.owned", object: root });
  render.dispose(handle);
  render.dispose(handle);
  assert.equal(root.geometry.disposed, false);
  assert.equal(root.material.disposed, false);
  assert.equal(root.parent, null);
  assert.equal(f.events.filter(event => event === "scene:remove:caller-owned-root").length, 1);
});

test("support registration failure removes its partially published One World entity and owned mesh", () => {
  const f = runtimeFixture();
  const THREE = { Group: function Group() {} };
  const scene = f.scene;
  const removed = [];
  const events = [];
  const resources = createWorldFeatureRuntimeResources({
    THREE, scene,
    world: { remove(id) { removed.push(id); return true; } },
    physics: {
      registerSupportSurface(object, id) { object.userData.krWalkableSurface = id; object.userData.krWorldId = "support:" + id; throw new Error("injected support publication failure"); },
      unregisterSupportSurface(id) { events.push("support:unregister:" + id); }
    },
    colliders: { register() {}, unregister() {} },
    navigation: { register() {}, unregister() {} },
    interactions: { register() {}, unregister() {} },
    createCollider() { return object3D("unused-collider"); },
    createSupportSurface(context) { return object3D(context.id + "-support-fault"); }
  });
  assert.throws(() => resources[2].create({ id: "haven.building.support-fault", object: object3D("root") }), /support publication failure/);
  assert.deepEqual(removed, ["support:haven.building.support-fault:support"]);
  assert.deepEqual(events, ["support:unregister:haven.building.support-fault:support"]);
  assert.equal(scene.children.length, 0);
});


test("collider teardown remains retryable when the runtime registry temporarily refuses removal", () => {
  const f = runtimeFixture();
  let failures = 1;
  const events = [];
  const THREE = { Group: function Group() {} };
  const scene = f.scene;
  const resources = createWorldFeatureRuntimeResources({
    THREE, scene,
    world: { remove() { return true; } },
    physics: { registerSupportSurface(object, id) { object.userData.krWalkableSurface = id; return id; }, unregisterSupportSurface() {} },
    colliders: {
      register(object, options) { return { id: options.id, object }; },
      unregister(handle) { events.push("unregister:" + handle.id); if (failures-- > 0) throw new Error("injected collider teardown refusal"); }
    },
    navigation: { register() { return "nav"; }, unregister() {} },
    interactions: { register() { return "interaction"; }, unregister() {} },
    createCollider(context) { return object3D(context.id + "-retry-collider"); },
    createSupportSurface(context) { return object3D(context.id + "-retry-support"); }
  });
  const handle = resources[1].create({ id: "haven.building.retry-collider", object: object3D("root") });
  assert.throws(() => resources[1].dispose(handle), /teardown refusal/);
  assert.equal(handle.disposed, false);
  assert.ok(handle.object.parent === scene);
  resources[1].dispose(handle);
  assert.equal(handle.disposed, true);
  assert.equal(handle.object.parent, null);
  assert.equal(handle.object.geometry.disposed, true);
  assert.deepEqual(events, ["unregister:haven.building.retry-collider:collision", "unregister:haven.building.retry-collider:collision"]);
});
