"use strict";

function requireMethod(target, name, label) {
  if (!target || typeof target[name] !== "function") throw new TypeError(label + "." + name + " must be a function.");
  return target[name].bind(target);
}
function assertObject3D(value, label) {
  if (!value || value.isObject3D !== true) throw new TypeError(label + " must return a Three.js Object3D.");
  return value;
}
function disposeObject3D(object, scene, owned) {
  if (!object) return;
  if (object.parent && typeof object.parent.remove === "function") object.parent.remove(object);
  else if (scene && typeof scene.remove === "function") scene.remove(object);
  if (!owned) return;
  const disposeMaterial = material => {
    if (!material) return;
    if (Array.isArray(material)) material.forEach(disposeMaterial);
    else if (typeof material.dispose === "function") material.dispose();
  };
  const visit = part => {
    if (part.geometry && typeof part.geometry.dispose === "function") part.geometry.dispose();
    disposeMaterial(part.material);
  };
  if (typeof object.traverse === "function") object.traverse(visit);
  else visit(object);
}
function attach(parent, object) {
  if (!object.parent) parent.add(object);
  return object;
}
function resourceId(context, role) {
  return String(context.id) + ":" + role + ":r" + String(context.revision || 1);
}

function createWorldFeatureRuntimeResources(options) {
  const config = options || {};
  const THREE = config.THREE;
  const scene = config.scene;
  if (!THREE || typeof THREE.Group !== "function") throw new TypeError("THREE.Group is required.");
  if (!scene || typeof scene.add !== "function" || typeof scene.remove !== "function") throw new TypeError("scene.add/remove are required.");
  const removeWorld = requireMethod(config.world, "remove", "world");
  const registerSupport = requireMethod(config.physics, "registerSupportSurface", "physics");
  const unregisterSupport = requireMethod(config.physics, "unregisterSupportSurface", "physics");
  const colliderRegister = requireMethod(config.colliders, "register", "colliders");
  const colliderUnregister = requireMethod(config.colliders, "unregister", "colliders");
  const navigationRegister = requireMethod(config.navigation, "register", "navigation");
  const navigationUnregister = requireMethod(config.navigation, "unregister", "navigation");
  const interactionRegister = requireMethod(config.interactions, "register", "interactions");
  const interactionUnregister = requireMethod(config.interactions, "unregister", "interactions");
  const createCollider = requireMethod(config, "createCollider", "config");
  const createSupportSurface = requireMethod(config, "createSupportSurface", "config");
  const createRenderObject = requireMethod(config, "createRenderObject", "config");

  const render = {
    name: "render",
    create(context) {
      if (!context.object || typeof context.object.add !== "function" || typeof context.object.remove !== "function") throw new TypeError("Feature root must support add/remove.");
      const object = assertObject3D(createRenderObject(context), "createRenderObject");
      const owned = true;
      const parent = context.object;
      if (!parent || typeof parent.add !== "function" || typeof parent.remove !== "function") throw new TypeError("Render resource parent must support add/remove.");
      attach(parent, object);
      const originalVisible = object.visible !== false;
      if (context.replacement) object.visible = false;
      const handle = { id: resourceId(context, "render"), object, parent, owned, originalVisible, active: !context.replacement, disposed: false };
      handle.activate = () => { if (handle.disposed) throw new Error("Cannot activate a disposed render resource."); object.visible = handle.originalVisible; handle.active = true; };
      handle.deactivate = () => { if (handle.disposed || !handle.active) return; object.visible = false; handle.active = false; };
      handle.dispose = () => {
        if (handle.disposed) return;
        handle.deactivate();
        disposeObject3D(object, parent, owned);
        handle.disposed = true;
      };
      return handle;
    },
    restore(context) { return this.create(context); },
    dispose(handle) { if (handle && typeof handle.dispose === "function") handle.dispose(); }
  };

  const collision = {
    name: "collision",
    create(context) {
      const object = assertObject3D(createCollider(context), "createCollider");
      object.userData = object.userData || {};
      object.userData.krSolidCollider = true;
      if (!context.object || typeof context.object.add !== "function" || typeof context.object.remove !== "function") throw new TypeError("Feature root must support add/remove.");
      attach(context.object, object);
      const id = resourceId(context, "collision");
      const originalVisible = object.visible !== false;
      if (context.replacement) object.visible = false;
      const handle = { id, object, parent: context.object, originalVisible, registration: null, active: false, disposed: false };
      handle.activate = () => {
        if (handle.disposed) throw new Error("Cannot activate a disposed collider.");
        if (handle.active) return;
        try {
          handle.registration = colliderRegister(object, { id, ownerId: context.id, definition: context.definition });
          object.visible = handle.originalVisible;
          handle.active = true;
        } catch (error) {
          try { colliderUnregister(id, object); } catch (rollbackError) { error.rollbackErrors = [rollbackError]; }
          throw error;
        }
      };
      handle.deactivate = () => {
        if (!handle.active) return;
        colliderUnregister(handle.registration || id, object);
        object.visible = false;
        handle.active = false;
        handle.registration = null;
      };
      handle.dispose = () => {
        if (handle.disposed) return;
        handle.deactivate();
        disposeObject3D(object, context.object, true);
        handle.disposed = true;
      };
      try { if (!context.replacement) handle.activate(); }
      catch (error) { try { handle.dispose(); } catch (rollbackError) { error.rollbackErrors = [rollbackError]; } throw error; }
      return handle;
    },
    restore(context) { return this.create(context); },
    dispose(handle) { if (handle && typeof handle.dispose === "function") handle.dispose(); }
  };

  const support = {
    name: "support",
    create(context) {
      const object = assertObject3D(createSupportSurface(context), "createSupportSurface");
      object.userData = object.userData || {};
      if (!context.object || typeof context.object.add !== "function" || typeof context.object.remove !== "function") throw new TypeError("Feature root must support add/remove.");
      attach(context.object, object);
      const id = resourceId(context, "support");
      const originalVisible = object.visible !== false;
      if (context.replacement) object.visible = false;
      const handle = { id, object, parent: context.object, originalVisible, supportId: null, worldId: null, active: false, disposed: false };
      handle.activate = () => {
        if (handle.disposed) throw new Error("Cannot activate a disposed support surface.");
        if (handle.active) return;
        try {
          handle.supportId = registerSupport(object, id, context.id);
          handle.worldId = object.userData.krWorldId || "support:" + handle.supportId;
          object.visible = handle.originalVisible;
          handle.active = true;
        } catch (error) {
          const partialId = object.userData.krWalkableSurface || id;
          const partialWorldId = object.userData.krWorldId || "support:" + partialId;
          const rollbackErrors = [];
          try { unregisterSupport(partialId, object); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
          try { removeWorld(partialWorldId); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
          if (rollbackErrors.length) error.rollbackErrors = rollbackErrors;
          throw error;
        }
      };
      handle.deactivate = () => {
        if (!handle.active) return;
        unregisterSupport(handle.supportId, object);
        if (handle.worldId) removeWorld(handle.worldId);
        object.visible = false;
        handle.active = false;
        handle.supportId = null;
        handle.worldId = null;
      };
      handle.dispose = () => {
        if (handle.disposed) return;
        handle.deactivate();
        disposeObject3D(object, handle.parent, true);
        handle.disposed = true;
      };
      try { if (!context.replacement) handle.activate(); }
      catch (error) { try { handle.dispose(); } catch (rollbackError) { error.rollbackErrors = [rollbackError]; } throw error; }
      return handle;
    },
    restore(context) { return this.create(context); },
    dispose(handle) { if (handle && typeof handle.dispose === "function") handle.dispose(); }
  };

  const navigation = {
    name: "navigation",
    create(context) {
      const id = resourceId(context, "navigation");
      const handle = { id, registration: null, active: false, disposed: false };
      handle.activate = () => {
        if (handle.disposed) throw new Error("Cannot activate a disposed navigation resource.");
        if (handle.active) return;
        try {
          handle.registration = navigationRegister(context.object, { id, ownerId: context.id, definition: context.definition });
          handle.active = true;
        } catch (error) {
          try { navigationUnregister(id); } catch (rollbackError) { error.rollbackErrors = [rollbackError]; }
          throw error;
        }
      };
      handle.deactivate = () => {
        if (!handle.active) return;
        navigationUnregister(handle.registration || id);
        handle.registration = null;
        handle.active = false;
      };
      handle.dispose = () => { if (handle.disposed) return; handle.deactivate(); handle.disposed = true; };
      try { if (!context.replacement) handle.activate(); }
      catch (error) { try { handle.dispose(); } catch (rollbackError) { error.rollbackErrors = [rollbackError]; } throw error; }
      return handle;
    },
    restore(context) { return this.create(context); },
    dispose(handle) { if (handle && typeof handle.dispose === "function") handle.dispose(); }
  };

  const interaction = {
    name: "interaction",
    create(context) {
      const id = resourceId(context, "interaction");
      const handle = { id, registration: null, active: false, disposed: false };
      handle.activate = () => {
        if (handle.disposed) throw new Error("Cannot activate a disposed interaction resource.");
        if (handle.active) return;
        try {
          handle.registration = interactionRegister(context.object, { id, ownerId: context.id, definition: context.definition, actionSpec: context.metadata && context.metadata.actionSpec });
          handle.active = true;
        } catch (error) {
          try { interactionUnregister(id); } catch (rollbackError) { error.rollbackErrors = [rollbackError]; }
          throw error;
        }
      };
      handle.deactivate = () => {
        if (!handle.active) return;
        interactionUnregister(handle.registration || id);
        handle.registration = null;
        handle.active = false;
      };
      handle.dispose = () => { if (handle.disposed) return; handle.deactivate(); handle.disposed = true; };
      try { if (!context.replacement) handle.activate(); }
      catch (error) { try { handle.dispose(); } catch (rollbackError) { error.rollbackErrors = [rollbackError]; } throw error; }
      return handle;
    },
    restore(context) { return this.create(context); },
    dispose(handle) { if (handle && typeof handle.dispose === "function") handle.dispose(); }
  };

  return Object.freeze([render, collision, support, navigation, interaction]);
}

function createAtomicWorldFeatureSwap() {
  function invokeSync(handle, method) {
    const result = handle[method]();
    if (result && typeof result.then === "function") throw new TypeError("Atomic runtime resource " + method + "() hooks must be synchronous.");
  }
  return function swapResources({ previous, replacement }) {
    const oldEntries = previous && Array.isArray(previous.resources) ? previous.resources : [];
    const newEntries = replacement && Array.isArray(replacement.resources) ? replacement.resources : [];
    const activated = [];
    const deactivated = [];
    try {
      for (const entry of newEntries) {
        if (!entry.handle || typeof entry.handle.activate !== "function") throw new TypeError("Replacement resource is missing activate().");
        invokeSync(entry.handle, "activate");
        activated.push(entry);
      }
      for (const entry of oldEntries.slice().reverse()) {
        if (!entry.handle || typeof entry.handle.deactivate !== "function") throw new TypeError("Previous resource is missing deactivate().");
        invokeSync(entry.handle, "deactivate");
        deactivated.push(entry);
      }
      return { state: "swapped", activated: activated.length, deactivated: deactivated.length };
    } catch (cause) {
      const rollbackErrors = [];
      for (const entry of deactivated.slice().reverse()) {
        try { invokeSync(entry.handle, "activate"); } catch (error) { rollbackErrors.push(error); }
      }
      for (const entry of activated.slice().reverse()) {
        try { invokeSync(entry.handle, "deactivate"); } catch (error) { rollbackErrors.push(error); }
      }
      if (rollbackErrors.length) {
        const failure = new Error("Atomic runtime resource swap failed and compensation was incomplete.");
        failure.cause = cause;
        failure.rollbackErrors = rollbackErrors;
        throw failure;
      }
      throw cause;
    }
  };
}

module.exports = { createWorldFeatureRuntimeResources, createAtomicWorldFeatureSwap };
