"use strict";

function required(target, name, label) {
  if (!target || typeof target[name] !== "function") throw new TypeError(label + "." + name + " must be a function.");
  return target[name].bind(target);
}
function stableId(value, label) {
  const id = String(value || "").trim();
  if (!id) throw new TypeError(label + " requires a stable id.");
  return id;
}

function createWorldFeatureRuntimeBridge(options) {
  const config = options || {};
  const THREE = config.THREE;
  const scene = config.scene;
  if (!THREE || typeof THREE.Group !== "function") throw new TypeError("Runtime bridge requires THREE.Group.");
  if (!scene || typeof scene.add !== "function" || typeof scene.remove !== "function") throw new TypeError("Runtime bridge requires scene.add/remove.");
  const registerPhysical = required(config, "registerPhysicalWorldEntity", "runtime");
  const removeWorld = required(config, "removeWorldEntity", "runtime");
  const registerSupport = required(config, "registerWalkableSurface", "runtime");
  const solidColliders = config.solidColliders;
  const walkableSurfaces = config.walkableSurfaces;
  if (!Array.isArray(solidColliders) || !Array.isArray(walkableSurfaces)) throw new TypeError("Runtime bridge requires the authoritative solidColliders and walkableSurfaces arrays.");
  const invalidateCollision = typeof config.invalidateCollision === "function" ? config.invalidateCollision : () => {};
  const supports = new Map(), colliders = new Map(), navigation = new Map(), interactions = new Map();
  const actionRegistry = config.actions || null;
  function registerInteractionAction(profile, interactionId) {
    const spec = profile && profile.actionSpec;
    if (!spec) return null;
    if (!actionRegistry || typeof actionRegistry.register !== "function" ||
        typeof actionRegistry.unregister !== "function" || typeof actionRegistry.execute !== "function") {
      throw new TypeError("Executable interactions require actions.register/unregister/execute.");
    }
    if (typeof spec.run !== "function") throw new TypeError("Interaction actionSpec.run must be a function.");
    const name = stableId(spec.name || interactionId + ".activate", "Interaction action");
    actionRegistry.register(name, {
      description: spec.description || "Activate world feature interaction",
      params: spec.params || {},
      available: typeof spec.available === "function" ? spec.available : () => true,
      run: spec.run,
      source: "world-feature:" + String(profile.ownerId || "unknown")
    });
    return name;
  }

  function registerCollider(object, profile) {
    const p = profile || {};
    const id = stableId(p.id, "Collider registration");
    if (!object || object.isObject3D !== true) throw new TypeError("Collider registration requires a Three.js Object3D.");
    if (colliders.has(id)) throw new Error("Collider ID is already registered: " + id);
    object.userData = object.userData || {};
    object.userData.krSolidCollider = true;
    try {
      if (!solidColliders.includes(object)) solidColliders.push(object);
      invalidateCollision("register", object);
      registerPhysical(object, {
        id, kind: p.kind || "solid-collider", solid: true, parentId: p.ownerId || null,
        tags: ["world-feature", "physical", "solid", "collision", ...(Array.isArray(p.tags) ? p.tags : [])],
        metadata: { ...(p.metadata || {}), ownerId: p.ownerId || null }
      });
      const handle = Object.freeze({ id, object });
      colliders.set(id, handle);
      return handle;
    } catch (error) {
      const rollbackErrors = [];
      const index = solidColliders.indexOf(object);
      if (index >= 0) solidColliders.splice(index, 1);
      if (object.userData) delete object.userData.krSolidCollider;
      try { invalidateCollision("rollback", object); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
      try { removeWorld(id); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
      if (rollbackErrors.length) {
        const failure = new Error("Collider registration failed and runtime bridge compensation was incomplete.");
        failure.cause = error; failure.rollbackErrors = rollbackErrors; throw failure;
      }
      throw error;
    }
  }
  function unregisterCollider(handleOrId) {
    const id = stableId(typeof handleOrId === "string" ? handleOrId : handleOrId && handleOrId.id, "Collider removal");
    const handle = colliders.get(id);
    if (!handle) return false;
    removeWorld(id);
    const index = solidColliders.indexOf(handle.object);
    if (index >= 0) solidColliders.splice(index, 1);
    invalidateCollision("remove", handle.object);
    delete handle.object.userData.krSolidCollider;
    colliders.delete(id);
    return true;
  }

  function registerSupportSurface(object, idValue, ownerId) {
    const supportId = stableId(idValue, "Support registration");
    if (!object || object.isObject3D !== true) throw new TypeError("Support registration requires a Three.js Object3D.");
    if (supports.has(supportId)) throw new Error("Support ID is already registered: " + supportId);
    let registeredId;
    try { registeredId = registerSupport(object, supportId, ownerId || null); }
    catch (error) {
      const rollbackErrors = [];
      const worldId = object.userData && object.userData.krWorldId || "support:" + (object.userData && object.userData.krWalkableSurface || supportId);
      try { removeWorld(worldId); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
      const index = walkableSurfaces.indexOf(object);
      if (index >= 0) walkableSurfaces.splice(index, 1);
      if (rollbackErrors.length) {
        const failure = new Error("Support registration failed and partial runtime cleanup was incomplete.");
        failure.cause = error; failure.rollbackErrors = rollbackErrors; throw failure;
      }
      throw error;
    }
    const worldId = object.userData && object.userData.krWorldId || "support:" + registeredId;
    const handle = Object.freeze({ id: supportId, supportId: registeredId, worldId, object });
    supports.set(supportId, handle);
    return registeredId;
  }
  function unregisterSupportSurface(idValue, object) {
    const id = stableId(typeof idValue === "string" ? idValue : idValue && idValue.id, "Support removal");
    const handle = supports.get(id);
    const target = handle && handle.object || object;
    const worldId = handle && handle.worldId || target && target.userData && target.userData.krWorldId || "support:" + id;
    removeWorld(worldId);
    const index = walkableSurfaces.indexOf(target);
    if (index >= 0) walkableSurfaces.splice(index, 1);
    supports.delete(id);
    return !!handle || !!target;
  }

  function registerMarker(registry, object, profile, kind, tag) {
    const p = profile || {};
    const id = stableId(p.id, kind + " registration");
    if (!object || object.isObject3D !== true) throw new TypeError(kind + " registration requires an owner Object3D.");
    if (registry.has(id)) throw new Error(kind + " ID is already registered: " + id);
    const marker = new THREE.Group();
    marker.name = id;
    marker.userData = { ...(marker.userData || {}), worldFeatureOwnerId: p.ownerId || null, worldFeatureRole: kind };
    object.add(marker);
    try {
      registerPhysical(marker, {
        id, kind, parentId: p.ownerId || null,
        tags: ["world-feature", tag],
        metadata: { ...(p.metadata || {}), ownerId: p.ownerId || null }
      });
      let actionName = null;
      try {
        if (kind === "interactable") actionName = registerInteractionAction(p, id);
      } catch (error) {
        const rollbackErrors = [];
        try { removeWorld(id); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
        try { if (marker.parent) marker.parent.remove(marker); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
        if (rollbackErrors.length) { error.rollbackErrors = rollbackErrors; }
        throw error;
      }
      const handle = Object.freeze({ id, object, marker, actionName });
      registry.set(id, handle);
      return handle;
    } catch (error) {
      const rollbackErrors = [];
      try { removeWorld(id); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
      try { if (marker.parent) marker.parent.remove(marker); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
      if (rollbackErrors.length) {
        const failure = new Error(kind + " registration failed and marker cleanup was incomplete.");
        failure.cause = error; failure.rollbackErrors = rollbackErrors; throw failure;
      }
      throw error;
    }
  }
  function unregisterMarker(registry, handleOrId, kind) {
    const id = stableId(typeof handleOrId === "string" ? handleOrId : handleOrId && handleOrId.id, kind + " removal");
    const handle = registry.get(id);
    if (!handle) return false;
    if (kind === "interaction" && handle.actionName && actionRegistry) actionRegistry.unregister(handle.actionName);
    removeWorld(id);
    if (handle.marker.parent) handle.marker.parent.remove(handle.marker);
    registry.delete(id);
    return true;
  }
  const navigationApi = Object.freeze({
    register(object, profile) { return registerMarker(navigation, object, profile, "navigation-obstacle", "navigation-obstacle"); },
    unregister(handle) { return unregisterMarker(navigation, handle, "navigation"); },
    list() { return Array.from(navigation.values()).map(handle => ({ id: handle.id, ownerId: handle.object && handle.object.name })); }
  });
  const interactionApi = Object.freeze({
    register(object, profile) { return registerMarker(interactions, object, profile, "interactable", "interactable"); },
    unregister(handle) { return unregisterMarker(interactions, handle, "interaction"); },
    list() { return Array.from(interactions.values()).map(handle => ({ id: handle.id, actionName: handle.actionName })); },
    executeAction(actionName, params) {
      if (!actionRegistry || typeof actionRegistry.execute !== "function") throw new Error("Executable interaction action registry is unavailable.");
      return actionRegistry.execute(actionName, params || {});
    }
  });

  return Object.freeze({
    THREE, scene,
    world: Object.freeze({ remove: removeWorld }),
    physics: Object.freeze({ registerSupportSurface, unregisterSupportSurface }),
    colliders: Object.freeze({ register: registerCollider, unregister: unregisterCollider }),
    navigation: navigationApi,
    interactions: interactionApi,
    createGroup(name) { const group = new THREE.Group(); group.name = String(name || "world-feature"); return group; },
    diagnostics() {
      return {
        colliders: Array.from(colliders.keys()),
        supports: Array.from(supports.keys()),
        navigation: Array.from(navigation.keys()),
        interactions: Array.from(interactions.keys())
      };
    }
  });
}

module.exports = { createWorldFeatureRuntimeBridge };
