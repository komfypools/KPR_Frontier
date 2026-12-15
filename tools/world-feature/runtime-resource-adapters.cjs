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
function attach(scene, object) {
  if (!object.parent) scene.add(object);
  return object;
}

function createWorldFeatureRuntimeResources(options) {
  const config = options || {};
  const THREE = config.THREE;
  const scene = config.scene;
  if (!THREE || typeof THREE.Group !== "function") throw new TypeError("THREE.Group is required.");
  if (!scene || typeof scene.add !== "function" || typeof scene.remove !== "function") throw new TypeError("scene.add/remove are required.");
  const removeWorld = requireMethod(config.world, "remove", "world");
  const registerSupport = requireMethod(config.physics, "registerSupportSurface", "physics");
  const colliderRegister = requireMethod(config.colliders, "register", "colliders");
  const colliderUnregister = requireMethod(config.colliders, "unregister", "colliders");
  const navigationRegister = requireMethod(config.navigation, "register", "navigation");
  const navigationUnregister = requireMethod(config.navigation, "unregister", "navigation");
  const interactionRegister = requireMethod(config.interactions, "register", "interactions");
  const interactionUnregister = requireMethod(config.interactions, "unregister", "interactions");
  const createCollider = requireMethod(config, "createCollider", "config");
  const createSupportSurface = requireMethod(config, "createSupportSurface", "config");

  const render = {
    name: "render",
    create(context) {
      const object = assertObject3D(context.object, "feature object");
      const attachedByAdapter = !object.parent;
      attach(scene, object);
      return { object, attachedByAdapter, disposed: false };
    },
    restore(context) { return this.create(context); },
    dispose(handle) {
      if (!handle || handle.disposed) return;
      handle.disposed = true;
      if (handle.attachedByAdapter && handle.object.parent === scene) scene.remove(handle.object);
    }
  };

  const collision = {
    name: "collision",
    create(context) {
      const object = assertObject3D(createCollider(context), "createCollider");
      object.userData = object.userData || {};
      object.userData.krSolidCollider = true;
      const attachedByAdapter = !object.parent;
      attach(scene, object);
      let registration;
      try { registration = colliderRegister(object, { id: context.id + ":collision", ownerId: context.id, definition: context.definition }); }
      catch (error) {
        if (attachedByAdapter && object.parent === scene) scene.remove(object);
        disposeObject3D(object, scene, true);
        throw error;
      }
      return { object, registration, attachedByAdapter, disposed: false };
    },
    restore(context) { return this.create(context); },
    dispose(handle) {
      if (!handle || handle.disposed) return;
      handle.disposed = true;
      colliderUnregister(handle.registration, handle.object);
      disposeObject3D(handle.object, scene, true);
    }
  };

  const support = {
    name: "support",
    create(context) {
      const object = assertObject3D(createSupportSurface(context), "createSupportSurface");
      object.userData = object.userData || {};
      const attachedByAdapter = !object.parent;
      attach(scene, object);
      let supportId;
      try { supportId = registerSupport(object, context.id + ":support"); }
      catch (error) {
        const partialSupportId = object.userData.krWalkableSurface;
        const partialWorldId = object.userData.krWorldId || (partialSupportId ? "support:" + partialSupportId : null);
        const rollbackErrors = [];
        if (partialWorldId) {
          try { removeWorld(partialWorldId); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
        }
        if (attachedByAdapter && object.parent === scene) scene.remove(object);
        disposeObject3D(object, scene, true);
        if (rollbackErrors.length) {
          const failure = new Error("Support resource registration failed and partial publication cleanup also failed.");
          failure.cause = error;
          failure.rollbackErrors = rollbackErrors;
          throw failure;
        }
        throw error;
      }
      const worldId = object.userData.krWorldId || "support:" + supportId;
      return { object, supportId, worldId, disposed: false };
    },
    restore(context) { return this.create(context); },
    dispose(handle) {
      if (!handle || handle.disposed) return;
      handle.disposed = true;
      removeWorld(handle.worldId);
      disposeObject3D(handle.object, scene, true);
    }
  };

  const navigation = {
    name: "navigation",
    create(context) {
      const registration = navigationRegister(context.object, { id: context.id + ":navigation", ownerId: context.id, definition: context.definition });
      return { registration, disposed: false };
    },
    restore(context) { return this.create(context); },
    dispose(handle) {
      if (!handle || handle.disposed) return;
      handle.disposed = true;
      navigationUnregister(handle.registration);
    }
  };

  const interaction = {
    name: "interaction",
    create(context) {
      const registration = interactionRegister(context.object, { id: context.id + ":interaction", ownerId: context.id, definition: context.definition });
      return { registration, disposed: false };
    },
    restore(context) { return this.create(context); },
    dispose(handle) {
      if (!handle || handle.disposed) return;
      handle.disposed = true;
      interactionUnregister(handle.registration);
    }
  };

  return Object.freeze([render, collision, support, navigation, interaction]);
}

module.exports = { createWorldFeatureRuntimeResources };
