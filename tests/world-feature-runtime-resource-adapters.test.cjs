"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createWorldFeatureRuntimeResources, createAtomicWorldFeatureSwap } = require("../tools/world-feature/runtime-resource-adapters.cjs");

function object3D(name) {
  return {
    isObject3D: true, name, parent: null, userData: {}, children: [], visible: true,
    add(child) { if (child.parent) child.parent.remove(child); this.children.push(child); child.parent = this; },
    remove(child) { this.children = this.children.filter(item => item !== child); child.parent = null; },
    geometry: { disposed: false, dispose() { this.disposed = true; } },
    material: { disposed: false, dispose() { this.disposed = true; } },
    traverse(callback) { callback(this); for (const child of this.children) child.traverse ? child.traverse(callback) : callback(child); }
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
    registerSupportSurface(object, id, ownerId) {
      object.userData.krWalkableSurface = id;
      object.userData.krWorldId = "support:" + id;
      events.push("support:register:" + id + ":" + ownerId);
      return id;
    },
    unregisterSupportSurface(id) { events.push("support:unregister:" + id); return true; }
  };
  const registry = name => ({
    register(object, options) { events.push(name + ":register:" + options.id); return { id: options.id, object }; },
    unregister(handle) { events.push(name + ":unregister:" + (typeof handle === "string" ? handle : handle.id)); }
  });
  const THREE = { Group: function Group() { return object3D("bridge-group"); } };
  const resources = createWorldFeatureRuntimeResources({
    THREE, scene, world, physics,
    colliders: registry("collision"),
    navigation: registry("navigation"),
    interactions: registry("interaction"),
    createRenderObject(context) { return object3D(context.id + "-render-r" + (context.revision || 1)); },
    createCollider(context) { return object3D(context.id + "-collider-r" + (context.revision || 1)); },
    createSupportSurface(context) { return object3D(context.id + "-support-r" + (context.revision || 1)); }
  });
  return { resources, scene, events };
}
function entries(resources, context) {
  return resources.map(resource => ({ resource, handle: resource.create(context), disposed: false }));
}

test("runtime adapters attach feature-owned render/collider/support resources and register navigation/interaction", () => {
  const f = runtimeFixture();
  const context = { id: "haven.building.adapter", revision: 1, object: object3D("building-root"), definition: { kind: "building" } };
  const handles = entries(f.resources, context);
  assert.deepEqual(f.resources.map(resource => resource.name), ["render", "collision", "support", "navigation", "interaction"]);
  assert.equal(context.object.children.length, 3);
  assert.ok(f.events.includes("collision:register:haven.building.adapter:collision:r1"));
  assert.ok(f.events.includes("support:register:haven.building.adapter:support:r1:haven.building.adapter"));
  assert.ok(f.events.includes("navigation:register:haven.building.adapter:navigation:r1"));
  assert.ok(f.events.includes("interaction:register:haven.building.adapter:interaction:r1"));
  for (const item of handles.slice().reverse()) item.resource.dispose(item.handle);
  assert.equal(context.object.children.length, 0);
  assert.ok(f.events.includes("world:remove:support:haven.building.adapter:support:r1"));
  assert.ok(f.events.includes("collision:unregister:haven.building.adapter:collision:r1"));
  assert.ok(f.events.includes("navigation:unregister:haven.building.adapter:navigation:r1"));
  assert.ok(f.events.includes("interaction:unregister:haven.building.adapter:interaction:r1"));
});

test("runtime resource disposal is idempotent and preserves caller-owned feature roots", () => {
  const f = runtimeFixture();
  const root = object3D("caller-owned-root");
  const render = f.resources[0];
  const handle = render.create({ id: "haven.building.owned", revision: 1, object: root });
  render.dispose(handle);
  render.dispose(handle);
  assert.equal(root.geometry.disposed, false);
  assert.equal(root.material.disposed, false);
  assert.equal(root.children.length, 0);
  assert.equal(handle.object.geometry.disposed, true);
});

test("support registration failure compensates partial support publication and owned mesh", () => {
  const f = runtimeFixture();
  const removed = [];
  const events = [];
  const resources = createWorldFeatureRuntimeResources({
    THREE: { Group: function Group() { return object3D("bridge-group"); } },
    scene: f.scene,
    world: { remove(id) { removed.push(id); return true; } },
    physics: {
      registerSupportSurface(object, id) { object.userData.krWalkableSurface = id; object.userData.krWorldId = "support:" + id; throw new Error("injected support publication failure"); },
      unregisterSupportSurface(id) { events.push("support:unregister:" + id); }
    },
    colliders: { register() {}, unregister() {} },
    navigation: { register() {}, unregister() {} },
    interactions: { register() {}, unregister() {} },
    createRenderObject(context) { return object3D(context.id + "-render"); },
    createCollider(context) { return object3D(context.id + "-collider"); },
    createSupportSurface(context) { return object3D(context.id + "-support-fault"); }
  });
  const root = object3D("root");
  assert.throws(() => resources[2].create({ id: "haven.building.support-fault", revision: 1, object: root }), /support publication failure/);
  assert.deepEqual(removed, ["support:haven.building.support-fault:support:r1"]);
  assert.deepEqual(events, ["support:unregister:haven.building.support-fault:support:r1"]);
  assert.equal(root.children.length, 0);
});

test("collider teardown remains retryable when the runtime registry temporarily refuses removal", () => {
  let failures = 1;
  const events = [];
  const f = runtimeFixture();
  const resources = createWorldFeatureRuntimeResources({
    THREE: { Group: function Group() { return object3D("bridge-group"); } },
    scene: f.scene,
    world: { remove() { return true; } },
    physics: { registerSupportSurface(object, id) { object.userData.krWalkableSurface = id; return id; }, unregisterSupportSurface() {} },
    colliders: {
      register(object, options) { return { id: options.id, object }; },
      unregister(handle) { events.push("unregister:" + (typeof handle === "string" ? handle : handle.id)); if (failures-- > 0) throw new Error("injected collider teardown refusal"); }
    },
    navigation: { register() { return "nav"; }, unregister() {} },
    interactions: { register() { return "interaction"; }, unregister() {} },
    createRenderObject(context) { return object3D(context.id + "-render"); },
    createCollider(context) { return object3D(context.id + "-retry-collider"); },
    createSupportSurface(context) { return object3D(context.id + "-retry-support"); }
  });
  const root = object3D("root");
  const handle = resources[1].create({ id: "haven.building.retry-collider", revision: 1, object: root });
  assert.throws(() => resources[1].dispose(handle), /teardown refusal/);
  assert.equal(handle.disposed, false);
  assert.equal(handle.object.parent, root);
  resources[1].dispose(handle);
  assert.equal(handle.disposed, true);
  assert.equal(handle.object.parent, null);
  assert.equal(handle.object.geometry.disposed, true);
  assert.deepEqual(events, ["unregister:haven.building.retry-collider:collision:r1", "unregister:haven.building.retry-collider:collision:r1"]);
});

test("staged replacement activates new resources before deactivating old resources", async () => {
  const f = runtimeFixture();
  const root = object3D("replaceable-building");
  const previousContext = { id: "haven.building.swap", revision: 1, object: root, definition: { kind: "building" } };
  const replacementContext = { ...previousContext, revision: 2, replacement: true };
  const previous = { resources: entries(f.resources, previousContext) };
  const replacement = { resources: entries(f.resources, replacementContext) };
  const oldRender = previous.resources[0].handle;
  const newRender = replacement.resources[0].handle;
  assert.equal(newRender.object.visible, false);
  assert.equal(f.events.filter(event => event.startsWith("collision:register:")).length, 1);
  assert.equal(f.events.filter(event => event.startsWith("support:register:")).length, 1);
  const result = await createAtomicWorldFeatureSwap()({ previous, replacement });
  assert.equal(result.state, "swapped");
  assert.equal(oldRender.active, false);
  assert.equal(newRender.active, true);
  assert.equal(oldRender.object.visible, false);
  assert.equal(newRender.object.visible, true);
  assert.equal(f.events.filter(event => event.startsWith("collision:register:")).length, 2);
  assert.equal(f.events.filter(event => event.startsWith("collision:unregister:")).length, 1);
  assert.equal(f.events.filter(event => event.startsWith("support:register:")).length, 2);
  assert.equal(f.events.filter(event => event.startsWith("support:unregister:")).length, 1);
  for (const item of previous.resources.slice().reverse()) item.resource.dispose(item.handle);
  assert.equal(root.children.length, 3);
  for (const item of replacement.resources.slice().reverse()) item.resource.dispose(item.handle);
  assert.equal(root.children.length, 0);
});

test("failed staged activation rolls back new resources and leaves old resources active", async () => {
  const f = runtimeFixture();
  let failNavigation = false;
  const navigation = {
    register(object, options) { if (failNavigation && options.id.endsWith(":navigation:r2")) throw new Error("injected navigation activation failure"); return { id: options.id, object }; },
    unregister(handle) { f.events.push("navigation:unregister:" + handle.id); }
  };
  const resources = createWorldFeatureRuntimeResources({
    THREE: { Group: function Group() { return object3D("bridge-group"); } },
    scene: f.scene,
    world: { remove(id) { f.events.push("world:remove:" + id); return true; } },
    physics: {
      registerSupportSurface(object, id) { object.userData.krWalkableSurface = id; object.userData.krWorldId = "support:" + id; f.events.push("support:register:" + id); return id; },
      unregisterSupportSurface(id) { f.events.push("support:unregister:" + id); }
    },
    colliders: {
      register(object, options) { f.events.push("collision:register:" + options.id); return { id: options.id, object }; },
      unregister(handle) { f.events.push("collision:unregister:" + handle.id); }
    },
    navigation,
    interactions: {
      register(object, options) { return { id: options.id, object }; },
      unregister() {}
    },
    createRenderObject(context) { return object3D(context.id + "-render-r" + context.revision); },
    createCollider(context) { return object3D(context.id + "-collider-r" + context.revision); },
    createSupportSurface(context) { return object3D(context.id + "-support-r" + context.revision); }
  });
  const root = object3D("swap-failure-root");
  const previous = { resources: entries(resources, { id: "haven.building.swap-fail", revision: 1, object: root }) };
  const replacement = { resources: entries(resources, { id: "haven.building.swap-fail", revision: 2, replacement: true, object: root }) };
  failNavigation = true;
  await assert.rejects(createAtomicWorldFeatureSwap()({ previous, replacement }), /navigation activation failure/);
  assert.ok(previous.resources.every(item => item.handle.active));
  assert.ok(replacement.resources.every(item => !item.handle.active));
  assert.equal(f.events.filter(event => event.startsWith("collision:register:")).length, 2);
  assert.equal(f.events.filter(event => event.startsWith("collision:unregister:")).length, 1);
  for (const item of replacement.resources.slice().reverse()) item.resource.dispose(item.handle);
  assert.equal(root.children.length, 3);
  for (const item of previous.resources.slice().reverse()) item.resource.dispose(item.handle);
  assert.equal(root.children.length, 0);
});


test("failed old-resource deactivation restores the old set and deactivates the staged set", async () => {
  const events = [];
  let refuseOldCollisionRemoval = true;
  const registry = {
    register(object, options) { return { id: options.id, object }; },
    unregister(handle) {
      events.push("unregister:" + handle.id);
      if (handle.id.endsWith(":collision:r1") && refuseOldCollisionRemoval) {
        refuseOldCollisionRemoval = false;
        throw new Error("injected old collider removal failure");
      }
    }
  };
  const f = runtimeFixture();
  const resources = createWorldFeatureRuntimeResources({
    THREE: { Group: function Group() { return object3D("group"); } },
    scene: f.scene,
    world: { remove(id) { events.push("world:remove:" + id); return true; } },
    physics: {
      registerSupportSurface(object, id) { object.userData.krWalkableSurface = id; object.userData.krWorldId = "support:" + id; return id; },
      unregisterSupportSurface(id) { events.push("support:unregister:" + id); }
    },
    colliders: registry,
    navigation: {
      register(object, options) { return { id: options.id, object }; },
      unregister(handle) { events.push("navigation:unregister:" + handle.id); }
    },
    interactions: {
      register(object, options) { return { id: options.id, object }; },
      unregister(handle) { events.push("interaction:unregister:" + handle.id); }
    },
    createRenderObject(context) { return object3D(context.id + "-render-r" + context.revision); },
    createCollider(context) { return object3D(context.id + "-collider-r" + context.revision); },
    createSupportSurface(context) { return object3D(context.id + "-support-r" + context.revision); }
  });
  const root = object3D("old-set-root");
  const previous = { resources: entries(resources, { id: "haven.building.old-set", revision: 1, object: root }) };
  const replacement = { resources: entries(resources, { id: "haven.building.old-set", revision: 2, replacement: true, object: root }) };
  await assert.rejects(createAtomicWorldFeatureSwap()({ previous, replacement }), /old collider removal failure/);
  assert.ok(previous.resources.every(item => item.handle.active));
  assert.ok(replacement.resources.every(item => !item.handle.active));
  assert.equal(root.children.filter(child => child.visible !== false).length, 3);
  for (const item of replacement.resources.slice().reverse()) item.resource.dispose(item.handle);
  for (const item of previous.resources.slice().reverse()) item.resource.dispose(item.handle);
  assert.equal(root.children.length, 0);
});
