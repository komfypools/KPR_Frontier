#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { acceptCyTubeScriptPermission, validateTargetUrl } = require("../spacetool/capture-runner.cjs");
const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "artifacts", "m4-browser-lifecycle-acceptance");
const M3_OUT = path.join(ROOT, "artifacts", "m3-browser-acceptance");
const RELEASE = require(path.join(ROOT, "package.json")).version;
const RELEASE_FILE = path.join(ROOT, "v-0-6-XXX", `KEPLER-REACH_v${RELEASE}.js`);
const TARGET = validateTargetUrl(process.env.M4_TARGET_URL || "https://cytu.be/r/Kepler-Frontier");

function storageState() {
  const encoded = process.env.M4_STORAGE_STATE_B64;
  if (!encoded) return undefined;
  const state = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  if (!state || !Array.isArray(state.cookies) || !Array.isArray(state.origins)) throw new Error("Invalid Playwright storage state.");
  return state;
}
function assertPass(condition, message) {
  if (!condition) throw new Error(message);
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(M3_OUT, { recursive: true });
  const { chromium } = require("playwright");
  const report = {
    schema: "kepler-m4-browser-world-lifecycle-acceptance/1",
    startedAt: new Date().toISOString(),
    expectedRelease: RELEASE,
    targetOrigin: new URL(TARGET).origin,
    permission: null,
    runtimeInjection: null,
    checks: {},
    pageErrors: [],
    cleanup: { attempted: false, removed: [], remaining: [] }
  };
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader"] });
  let page;
  let fixtureIds = [];
  try {
    const context = await browser.newContext({
      ...(storageState() ? { storageState: storageState() } : {}),
      viewport: { width: 1440, height: 1000 }
    });
    page = await context.newPage();
    page.on("pageerror", error => report.pageErrors.push(String(error && error.message || error).slice(0, 500)));
    const response = await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 120000 });
    if (response && response.status() >= 400) throw new Error("CyTube returned HTTP " + response.status());
    report.permission = await acceptCyTubeScriptPermission(page);
    await page.waitForFunction(() => !!window.KeplerReach, undefined, { timeout: 120000 }).catch(() => {});
    const loadedVersion = await page.evaluate(() => window.KeplerReach && window.KeplerReach.version || null);
    // A version string is not proof that the browser is running this checkout:
    // jsDelivr/public-room caches can serve a different build with the same version.
    // Always replace the room runtime with the exact candidate file from this commit.
    report.runtimeInjection = {
      required: true,
      replacedVersion: loadedVersion,
      source: "exact checked-out candidate file; version equality is not source identity"
    };
    await page.evaluate(() => {
      if (window.KeplerReach && typeof window.KeplerReach.destroy === "function") window.KeplerReach.destroy();
    });
    await page.addScriptTag({ path: RELEASE_FILE });

    await page.waitForFunction(expected => {
      const api = window.KeplerReach;
      return !!(api && api.version === expected && api.world &&
        typeof api.world.acceptanceCheck === "function" &&
        typeof api.world.register === "function" && typeof api.world.get === "function" &&
        typeof api.world.remove === "function" && api.world.identity &&
        typeof api.world.identity.create === "function" && api.geography &&
        typeof api.geography.tangentFrame === "function");
    }, RELEASE, { timeout: 180000 });

    const lifecycleSource = fs.readFileSync(path.join(ROOT, "tools", "world-feature", "lifecycle-adapter.cjs"), "utf8");
    const journalSource = fs.readFileSync(path.join(ROOT, "tools", "world-feature", "lifecycle-journal.cjs"), "utf8");
    const resourceAdapterSource = fs.readFileSync(path.join(ROOT, "tools", "world-feature", "runtime-resource-adapters.cjs"), "utf8");
    const runtimeBridgeSource = fs.readFileSync(path.join(ROOT, "tools", "world-feature", "runtime-bridge.cjs"), "utf8");
    const browserBundle = "(function(){var module={exports:{}};\n" + lifecycleSource +
      "\n;window.__M4CreateWorldFeatureLifecycle=module.exports.createWorldFeatureLifecycle;})();" +
      "(function(){var module={exports:{}};\n" + journalSource +
      "\n;window.__M4CreateWorldFeatureLifecycleJournal=module.exports.createWorldFeatureLifecycleJournal;})();" +
      "(function(){var module={exports:{}};\n" + resourceAdapterSource +
      "\n;window.__M4CreateWorldFeatureRuntimeResources=module.exports.createWorldFeatureRuntimeResources;window.__M4CreateAtomicWorldFeatureSwap=module.exports.createAtomicWorldFeatureSwap;})();" +
      "(function(){var module={exports:{}};\n" + runtimeBridgeSource +
      "\n;window.__M5CreateWorldFeatureRuntimeBridge=module.exports.createWorldFeatureRuntimeBridge;})();";
    await page.addScriptTag({ content: browserBundle });

    // The runtime API can become ready before the asynchronous Haven world population finishes.
    // Capture the acceptance baseline only after the production One World registry is populated.
    await page.waitForFunction(() => {
      const api = window.KeplerReach;
      const snapshot = api && api.live && api.live.session && api.live.session.snapshot();
      const size = api && api.world && api.world.size;
      if (!snapshot || snapshot.ready !== true || !Number.isFinite(size) || size < 1000) return false;
      const now = Date.now();
      const previous = window.__m4WorldPopulationStability;
      if (!previous || previous.size !== size) {
        window.__m4WorldPopulationStability = { size, since: now };
        return false;
      }
      return now - previous.since >= 2000;
    }, undefined, { timeout: 120000 });

    report.checks.runtimeReady = await page.evaluate(() => ({
      pass: !!(window.KeplerReach.live && window.KeplerReach.live.session.snapshot().ready),
      version: window.KeplerReach.version,
      worldSizeBefore: window.KeplerReach.world.size,
      lifecycleFactory: typeof window.__M4CreateWorldFeatureLifecycle,
      atomicSwapFactory: typeof window.__M4CreateAtomicWorldFeatureSwap
    }));
    assertPass(report.checks.runtimeReady.pass && report.checks.runtimeReady.lifecycleFactory === "function" &&
      report.checks.runtimeReady.atomicSwapFactory === "function",
      "The current One World runtime or M4 lifecycle adapter did not initialize.");
    const baseline = report.checks.runtimeReady.worldSizeBefore;

    report.checks.runtimeBridgeAgainstProduction = await page.evaluate(() => {
      const api = window.KeplerReach;
      const ports = api.world.features.runtimePorts();
      const bridge = window.__M5CreateWorldFeatureRuntimeBridge(ports);
      const THREE = ports.THREE;
      const token = "m5-production-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
      const baselineWorldSize = api.world.size;
      const baselineDiagnostics = ports.diagnostics();
      const rootId = token + ":root";
      const root = new THREE.Group();
      root.name = rootId;
      ports.scene.add(root);
      api.world.register(root, { id: rootId, name: rootId, kind: "structure", persistence: "session" });

      const collider = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), new THREE.MeshBasicMaterial());
      collider.name = token + ":wall";
      root.add(collider);
      const colliderHandle = bridge.colliders.register(collider, { id: token + ":collision", ownerId: rootId });
      const colliderPublished = ports.solidColliders.includes(collider) &&
        !!api.world.get(colliderHandle.id) &&
        api.world.get(colliderHandle.id).tags.includes("collision");

      const support = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      support.name = token + ":deck";
      support.rotation.x = -Math.PI / 2;
      root.add(support);
      const supportId = bridge.physics.registerSupportSurface(support, token + ":support", rootId);
      root.updateWorldMatrix(true, true);
      const supportPublished = ports.walkableSurfaces.includes(support) &&
        !!api.world.get("support:" + supportId) &&
        api.world.get("support:" + supportId).tags.includes("walkable");
      const supportProbe = ports.sampleFootSupport(
        new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0), { maxRise: 2, maxDrop: 2 }
      );
      const supportConsumerPass = !!supportProbe && supportProbe.supportObject === support;
      const movementProbe = ports.evaluateActorPhysics({
        position: [-5, 0, 0], forward: [1, 0, 0], up: [0, 1, 0],
        height: 2, lookAhead: 10, includeSupport: false
      });
      const actorTraversal = api.world.simulation.resolveActorStep({
        from: [-5, 0, 0], to: [5, 0, 0], up: [0, 1, 0],
        radius: 0.5, height: 1.8, boundaries: false
      });
      const movementCollisionPass = !!(movementProbe.obstacle && movementProbe.obstacle.id === colliderHandle.id) &&
        actorTraversal.blocked === true && actorTraversal.resolved[0] < 0;

      const navigation = bridge.navigation.register(root, { id: token + ":navigation", ownerId: rootId });
      let actionExecutions = 0;
      const interactionActionName = token + ":activate";
      const interaction = bridge.interactions.register(root, {
        id: token + ":interaction", ownerId: rootId,
        actionSpec: {
          name: interactionActionName,
          description: "Activate the disposable M7 test console",
          params: {},
          run(params) { actionExecutions += 1; return { activated: true, command: params.command || "activate" }; }
        }
      });
      const markerActionDispatch = bridge.interactions.executeAction(interactionActionName, { command: "engage" });
      const executableInteractionPass = markerActionDispatch.ok === true &&
        markerActionDispatch.result.activated === true && markerActionDispatch.result.command === "engage" &&
        actionExecutions === 1;
      const markerPublished = !!api.world.get(navigation.id) && !!api.world.get(interaction.id) && interaction.actionName === interactionActionName;
      root.updateWorldMatrix(true, true);
      const centerVector = root.getWorldPosition(new THREE.Vector3());
      const center = [centerVector.x, centerVector.y, centerVector.z];
      const navigationMarkerDiscovery = api.world.query({ tag: "navigation-obstacle", limit: 5000 });
      const interactionDiscovery = api.world.interactions.query({ center, radius: 20, limit: 500 });
      const registeredColliderDiscovery = api.world.colliders({ limit: 5000 });
      const navigationConsumerPass = registeredColliderDiscovery.some(entity => entity.id === colliderHandle.id) &&
        api.navigation.describe().obstacleSource === "registered solid colliders only";
      const interactionConsumerPass = interactionDiscovery.entities.some(entity =>
        entity.id === interaction.id && entity.tags.includes("interactable"));
      const navigationMarkerPass = navigationMarkerDiscovery.some(entity =>
        entity.id === navigation.id && entity.tags.includes("navigation-obstacle"));

      bridge.navigation.unregister(navigation);
      bridge.interactions.unregister(interaction);
      bridge.colliders.unregister(colliderHandle);
      bridge.physics.unregisterSupportSurface(supportId, support);
      for (const object of [collider, support]) {
        if (object.parent) object.parent.remove(object);
        if (object.geometry && typeof object.geometry.dispose === "function") object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) if (material && typeof material.dispose === "function") material.dispose();
      }

      const resources = window.__M4CreateWorldFeatureRuntimeResources({
        ...ports,
        world: { remove: ports.removeWorldEntity },
        physics: bridge.physics,
        colliders: bridge.colliders,
        navigation: bridge.navigation,
        interactions: bridge.interactions,
        createRenderObject() { return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()); },
        createCollider() { return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()); },
        createSupportSurface() { return new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); }
      });
      const context = {
        id: token + ":feature", object: root, definition: { kind: "building" },
        metadata: {
          actionSpec: {
            description: "Activate the disposable feature test console",
            params: {},
            run(params) { return { featureActivated: true, command: params.command || "activate" }; }
          }
        }
      };
      const previous = resources.map(resource => ({ resource, handle: resource.create(context) }));
      const replacementContext = { ...context, revision: 2, replacement: true };
      const replacement = resources.map(resource => ({ resource, handle: resource.create(replacementContext) }));
      // Capture the active revision's action name before atomic swap deactivation
      // clears its registration handle; then read the staged revision after activation.
      const previousInteraction = previous.find(entry => entry.resource.name === "interaction");
      const previousActionName = previousInteraction && previousInteraction.handle.registration &&
        previousInteraction.handle.registration.actionName;
      const swapResult = window.__M4CreateAtomicWorldFeatureSwap()({ previous: { resources: previous }, replacement: { resources: replacement } });
      const atomicReplacement = swapResult.state === "swapped" &&
        replacement.every(entry => entry.handle.active) &&
        previous.every(entry => !entry.handle.active);
      const replacementInteraction = replacement.find(entry => entry.resource.name === "interaction");
      const actionNames = [
        previousActionName,
        replacementInteraction && replacementInteraction.handle.registration &&
          replacementInteraction.handle.registration.actionName
      ];
      const actionDispatch = ports.actions.execute(actionNames[1], { command: "engage" });
      const executableFeatureActionPass = actionNames.every(Boolean) &&
        actionDispatch.ok === true && actionDispatch.result.featureActivated === true &&
        actionDispatch.result.command === "engage";
      for (const entry of previous.slice().reverse()) entry.resource.dispose(entry.handle);
      for (const entry of replacement.slice().reverse()) entry.resource.dispose(entry.handle);
      const actionCleanupPass = actionNames.every(name => ports.actions.execute(name, {}).error === "UNKNOWN_ACTION");
      api.world.remove(rootId);
      if (root.parent) root.parent.remove(root);
      const after = ports.diagnostics();
      return {
        pass: colliderPublished && supportPublished && supportConsumerPass && movementCollisionPass && markerPublished && executableInteractionPass && executableFeatureActionPass && actionCleanupPass && navigationConsumerPass && interactionConsumerPass && navigationMarkerPass && atomicReplacement &&
          api.world.size === baselineWorldSize && after.colliderCount === baselineDiagnostics.colliderCount &&
          after.supportCount === baselineDiagnostics.supportCount && after.worldEntityCount === baselineWorldSize,
        colliderPublished, supportPublished, supportConsumerPass, movementCollisionPass, actorTraversal, markerPublished, executableInteractionPass, executableFeatureActionPass, actionCleanupPass, actionNames, markerActionDispatch, actionDispatch, navigationConsumerPass, interactionConsumerPass, navigationMarkerPass, atomicReplacement,
        swapResult, baselineWorldSize, baselineColliderCount: baselineDiagnostics.colliderCount,
        baselineSupportCount: baselineDiagnostics.supportCount, worldSizeAfter: api.world.size,
        diagnostics: after
      };
    });
    assertPass(report.checks.runtimeBridgeAgainstProduction.pass,
      "M5 production runtime bridge did not register, atomically replace, and clean up actual Three.js/One World resources.");

    // Persist a real feature's identity and resource manifest, reload the
    // browser/runtime, then reconstruct its production resources from journal.
    const reloadSeed = await page.evaluate(async () => {
      const api = window.KeplerReach;
      const ports = api.world.features.runtimePorts();
      const THREE = ports.THREE;
      const token = "m5-reload-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
      const identityStorageKey = token + ":identities";
      const journalStorageKey = token + ":journal";
      const seedStorageKey = token + ":seed";
      const identityAdapter = api.world.identity.create({ storage: window.localStorage, storageKey: identityStorageKey });
      const bodySpec = { bodyId: "haven", kind: "body", authoredKey: token + ":body", template: "m5-reload" };
      const bodyId = await identityAdapter.deterministicId(bodySpec);
      const featureSpec = { bodyId: "haven", kind: "building", authoredKey: token + ":building", template: "m5-reload", parentId: bodyId };
      const featureId = await identityAdapter.deterministicId(featureSpec);
      const makeDefinition = (id, kind, parentId, name) => ({
        schema: "kepler-world-feature/1", id, name, kind, version: 1, parentId,
        bodyId: "haven", coordinateFrame: "body-local", units: "m",
        transform: { frame: "body-local", positionM: [0, 0, 0], rotationQuaternion: [0, 0, 0, 1], scale: [1, 1, 1] },
        bounds: { frame: "body-local", aabb: { min: [-1, -1, -1], max: [1, 1, 1] } },
        physical: { collision: [], support: [], navigation: [], interactions: [] },
        lifecycle: { state: "active", removalPolicy: "reject-if-children" }
      });
      const bodyDefinition = makeDefinition(bodyId, "body", null, token + " body root");
      const featureDefinition = makeDefinition(featureId, "building", bodyId, token + " building");
      const bodyRoot = new THREE.Group();
      bodyRoot.name = bodyId;
      ports.scene.add(bodyRoot);
      await identityAdapter.register({ spec: bodySpec, object: bodyRoot, definition: bodyDefinition, name: bodyDefinition.name });
      const featureRoot = new THREE.Group();
      featureRoot.name = featureId;
      bodyRoot.add(featureRoot);
      const portsBridge = window.__M5CreateWorldFeatureRuntimeBridge(ports);
      const resources = window.__M4CreateWorldFeatureRuntimeResources({
        ...ports,
        world: { remove: ports.removeWorldEntity },
        physics: portsBridge.physics,
        colliders: portsBridge.colliders,
        navigation: portsBridge.navigation,
        interactions: portsBridge.interactions,
        createRenderObject() { return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()); },
        createCollider() { return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()); },
        createSupportSurface() { return new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); }
      });
      const specById = new Map([[featureId, featureSpec]]);
      const identity = {
        world: { remove: api.world.remove },
        registerFeature({ definition, object }) {
          const spec = specById.get(definition.id);
          if (!spec) throw new Error("No durable identity spec for " + definition.id);
          return identityAdapter.register({ spec, object, definition, name: definition.name });
        },
        lookup(id) { return identityAdapter.lookup(id); },
        getReservation(id) { return identityAdapter.getReservation(id); },
        rollbackRegistration(id) { return identityAdapter.remove(id); },
        markRetired(id) { return identityAdapter.retire(id); },
        list() { return identityAdapter.list(); }
      };
      const journal = window.__M4CreateWorldFeatureLifecycleJournal({ storage: window.localStorage, storageKey: journalStorageKey });
      const lifecycle = window.__M4CreateWorldFeatureLifecycle({ identity, resources, journal });
      const constructed = await lifecycle.construct({ definition: featureDefinition, object: featureRoot });
      const journalEntry = journal.get(featureId);
      const seed = {
        token, bodyId, featureId, bodySpec, featureSpec, bodyDefinition, featureDefinition,
        identityStorageKey, journalStorageKey, seedStorageKey
      };
      window.localStorage.setItem(seedStorageKey, JSON.stringify(seed));
      return {
        pass: constructed.state === "active" && journalEntry && journalEntry.state === "active" &&
          journalEntry.resourceNames.length === 5 && !!api.world.get(bodyId) && !!api.world.get(featureId),
        ...seed, resourceNames: journalEntry && journalEntry.resourceNames
      };
    });
    report.checks.productionReloadSeed = { pass: reloadSeed.pass, featureId: reloadSeed.featureId, resourceNames: reloadSeed.resourceNames };
    assertPass(reloadSeed.pass, "Could not create a durable production-resource feature before reload.");

    await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
    await acceptCyTubeScriptPermission(page);
    // CyTube may not reload its external script for this fresh browser page. Give the room a short opportunity to load it, then inject the exact checked-out candidate if absent or stale.
    await page.waitForFunction(() => !!window.KeplerReach, undefined, { timeout: 15000 }).catch(() => {});
    const afterReloadVersion = await page.evaluate(() => window.KeplerReach && window.KeplerReach.version || null);
    report.runtimeInjection.afterReloadReplacedVersion = afterReloadVersion;
    report.runtimeInjection.afterReloadSource = "exact checked-out candidate file; re-injected unconditionally after reload";
    await page.evaluate(() => {
      if (window.KeplerReach && typeof window.KeplerReach.destroy === "function") window.KeplerReach.destroy();
    });
    await page.addScriptTag({ path: RELEASE_FILE });
    await page.waitForFunction(expected => {
      const api = window.KeplerReach;
      return !!(api && api.version === expected && api.live && api.live.session.snapshot().ready &&
        api.world && api.world.features && typeof api.world.features.runtimePorts === "function");
    }, RELEASE, { timeout: 180000 });
    await page.addScriptTag({ content: browserBundle });

    report.checks.productionReloadRecovery = await page.evaluate(async seed => {
      const api = window.KeplerReach;
      const ports = api.world.features.runtimePorts();
      const THREE = ports.THREE;
      const baselineWorldSize = api.world.size;
      const baselineDiagnostics = ports.diagnostics();
      const identityAdapter = api.world.identity.create({ storage: window.localStorage, storageKey: seed.identityStorageKey });
      const bodyRoot = new THREE.Group();
      bodyRoot.name = seed.bodyId;
      ports.scene.add(bodyRoot);
      const featureRoot = new THREE.Group();
      featureRoot.name = seed.featureId;
      bodyRoot.add(featureRoot);
      const bridge = window.__M5CreateWorldFeatureRuntimeBridge(ports);
      const resources = window.__M4CreateWorldFeatureRuntimeResources({
        ...ports,
        world: { remove: ports.removeWorldEntity },
        physics: bridge.physics,
        colliders: bridge.colliders,
        navigation: bridge.navigation,
        interactions: bridge.interactions,
        createRenderObject() { return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()); },
        createCollider() { return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()); },
        createSupportSurface() { return new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); }
      });
      const specById = new Map([[seed.featureId, seed.featureSpec]]);
      const identity = {
        world: { remove: api.world.remove },
        registerFeature({ definition, object }) {
          const spec = specById.get(definition.id);
          if (!spec) throw new Error("No durable identity spec for " + definition.id);
          return identityAdapter.register({ spec, object, definition, name: definition.name });
        },
        lookup(id) { return identityAdapter.lookup(id); },
        getReservation(id) { return identityAdapter.getReservation(id); },
        rollbackRegistration(id) { return identityAdapter.remove(id); },
        markRetired(id) { return identityAdapter.retire(id); },
        list() { return identityAdapter.list(); }
      };
      const journal = window.__M4CreateWorldFeatureLifecycleJournal({ storage: window.localStorage, storageKey: seed.journalStorageKey });
      let recovery = null, lifecycle = null, cleanupError = null;
      try {
        await identityAdapter.register({ spec: seed.bodySpec, object: bodyRoot, definition: seed.bodyDefinition, name: seed.bodyDefinition.name });
        await identityAdapter.register({ spec: seed.featureSpec, object: featureRoot, definition: seed.featureDefinition, name: seed.featureDefinition.name });
        lifecycle = window.__M4CreateWorldFeatureLifecycle({ identity, resources, journal });
        recovery = await lifecycle.reconcile({ resolveObject() { return featureRoot; } });
        const collisionId = seed.featureId + ":collision:r1";
        const supportId = seed.featureId + ":support:r1";
        const navigationId = seed.featureId + ":navigation:r1";
        const interactionId = seed.featureId + ":interaction:r1";
        const restored = lifecycle.get(seed.featureId);
        const productionResourcesPresent = !!api.world.get(collisionId) &&
          ports.solidColliders.some(object => object.userData && object.userData.krWorldId === collisionId) &&
          !!api.world.get("support:" + supportId) &&
          ports.walkableSurfaces.some(object => object.userData && object.userData.krWalkableSurface === supportId) &&
          !!api.world.get(navigationId) && !!api.world.get(interactionId) &&
          featureRoot.children.length >= 5;
        const retired = await lifecycle.retire(seed.featureId);
        const bodyRetired = await identityAdapter.retire(seed.bodyId);
        if (bodyRoot.parent) bodyRoot.parent.remove(bodyRoot);
        const finalDiagnostics = ports.diagnostics();
        const journalRetired = journal.get(seed.featureId) && journal.get(seed.featureId).state === "retired";
        const pass = recovery && recovery.pass && restored && restored.state === "active" &&
          restored.resourceNames.length === 5 && productionResourcesPresent &&
          retired.state === "retired" && bodyRetired.status === "retired" && journalRetired &&
          api.world.size === baselineWorldSize &&
          finalDiagnostics.colliderCount === baselineDiagnostics.colliderCount &&
          finalDiagnostics.supportCount === baselineDiagnostics.supportCount &&
          finalDiagnostics.worldEntityCount === baselineWorldSize;
        window.localStorage.removeItem(seed.identityStorageKey);
        window.localStorage.removeItem(seed.journalStorageKey);
        window.localStorage.removeItem(seed.seedStorageKey);
        return {
          pass: !!pass, recovery, resourceNames: restored && restored.resourceNames,
          productionResourcesPresent, journalRetired, baselineWorldSize,
          worldSizeAfter: api.world.size, baselineColliderCount: baselineDiagnostics.colliderCount,
          baselineSupportCount: baselineDiagnostics.supportCount, diagnostics: finalDiagnostics
        };
      } catch (error) {
        cleanupError = String(error && error.message || error);
        try { if (lifecycle && lifecycle.get(seed.featureId)) await lifecycle.retire(seed.featureId); } catch (_) {}
        try { if (identityAdapter.getReservation(seed.featureId)?.status !== "retired") await identityAdapter.retire(seed.featureId); } catch (_) {}
        try { if (identityAdapter.getReservation(seed.bodyId)?.status !== "retired") await identityAdapter.retire(seed.bodyId); } catch (_) {}
        const owned = api.world.list({ limit: 5000 }).filter(entity =>
          entity.id === seed.bodyId || entity.id === seed.featureId ||
          entity.id.startsWith(seed.featureId + ":") || entity.id.startsWith("support:" + seed.featureId));
        for (const entity of owned) { try { api.world.remove(entity.id); } catch (_) {} }
        if (bodyRoot.parent) bodyRoot.parent.remove(bodyRoot);
        window.localStorage.removeItem(seed.identityStorageKey);
        window.localStorage.removeItem(seed.journalStorageKey);
        window.localStorage.removeItem(seed.seedStorageKey);
        return { pass: false, error: cleanupError, baselineWorldSize, worldSizeAfter: api.world.size, diagnostics: ports.diagnostics() };
      }
    }, reloadSeed);
    assertPass(report.checks.productionReloadRecovery.pass,
      "Production World Feature resources did not reconstruct from the durable identity/journal after an actual page reload.");


    report.checks.lifecycleAgainstOneWorld = await page.evaluate(async () => {
      const api = window.KeplerReach;
      const token = "m4-browser-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
      const records = new Map();
      const events = [];
      let failAt = null;
      let failDispose = null;
      let failRemove = false;
      let swapFails = false;
      let swapCount = 0;
      const world = {
        register: api.world.register,
        get: api.world.get,
        remove(id) {
          if (failRemove) { failRemove = false; throw new Error("injected browser One World removal failure"); }
          return api.world.remove(id);
        }
      };
      const identity = {
        world,
        registerFeature({ definition, object }) {
          if (definition.parentId !== null && !world.get(definition.parentId)) throw new Error("parent must exist before child");
          const entity = world.register(object, {
            id: definition.id, name: definition.name, kind: definition.kind,
            parentId: definition.parentId, persistence: "session",
            metadata: { m4BrowserFixture: token, logicalParentId: definition.parentId }
          });
          const reservation = { id: definition.id, parentId: definition.parentId, status: "registered" };
          records.set(definition.id, reservation);
          events.push("register:" + definition.id);
          return { entity, reservation };
        },
        lookup(id) { return world.get(id) || null; },
        getReservation(id) { return records.get(id) || null; },
        rollbackRegistration(id) {
          const record = records.get(id);
          if (world.get(id)) throw new Error("One World entity still exists");
          if (record) record.status = "reserved";
          events.push("reservation-reset:" + id);
          return record;
        },
        markRetired(id) {
          const record = records.get(id);
          if (world.get(id)) throw new Error("Cannot tombstone a live One World entity");
          if (recordsHasLiveChild(id)) throw new Error("Cannot retire a parent with active children");
          record.status = "retired";
          events.push("tombstone:" + id);
          return { ...record };
        },
        list() { return Array.from(records.values()).map(record => ({ ...record })); }
      };
      function recordsHasLiveChild(id) {
        return Array.from(records.values()).some(record => record.parentId === id && record.status !== "retired");
      }
      const resources = ["render", "collision", "support"].map(name => ({
        name,
        create(context) {
          const id = context.id + ":r" + (context.revision || 1);
          events.push("create:" + name + ":" + id);
          if (failAt === name) throw new Error("injected resource creation failure: " + name);
          const handle = { name, id, active: !context.replacement, disposed: false, token: Math.random().toString(36).slice(2, 8) };
          handle.activate = () => {
            if (handle.disposed) throw new Error("Cannot activate disposed test resource.");
            if (swapFails && context.replacement && name === "collision") throw new Error("injected atomic resource swap failure");
            if (!handle.active) { handle.active = true; events.push("activate:" + name + ":" + id); }
          };
          handle.deactivate = () => {
            if (handle.active) { handle.active = false; events.push("deactivate:" + name + ":" + id); }
          };
          handle.dispose = () => {
            events.push("dispose:" + name + ":" + id);
            if (failDispose === name) throw new Error("injected resource disposal failure: " + name);
            handle.deactivate();
            handle.disposed = true;
          };
          return handle;
        },
        dispose(handle) { handle.dispose(); }
      }));
      const storageKey = "m4-browser-lifecycle-journal-" + token;
      const journal = window.__M4CreateWorldFeatureLifecycleJournal({ storage: window.localStorage, storageKey });
      const lifecycle = window.__M4CreateWorldFeatureLifecycle({
        identity, resources, journal,
        swapResources(args) {
          events.push("swap:" + args.id);
          swapCount += 1;
          return window.__M4CreateAtomicWorldFeatureSwap()(args);
        }
      });
      const makeDefinition = (id, parentId = null, kind = parentId ? "room" : "building") => ({
        schema: "kepler-world-feature/1", id, name: id, kind, version: 1, parentId,
        bodyId: "haven", coordinateFrame: "body-local", units: "m",
        transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
        bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
        physical: { collision: [], support: [], navigation: [], interactions: [] },
        lifecycle: { state: "active", removalPolicy: "reject-if-children" }
      });
      const ids = {
        root: token + "-root",
        child: token + "-child",
        failed: token + "-failed",
        cleanup: token + "-cleanup",
        removal: token + "-removal"
      };
      try {
        const root = await lifecycle.construct({ definition: makeDefinition(ids.root), object: { name: ids.root } });
        const child = await lifecycle.construct({ definition: makeDefinition(ids.child, ids.root), object: { name: ids.child } });
        const rootEntity = api.world.get(ids.root);
        const childEntity = api.world.get(ids.child);
        const registrationPass = root.state === "active" && child.state === "active" &&
          !!rootEntity && !!childEntity && childEntity.parentId === ids.root &&
          lifecycle.get(ids.root).resourceNames.join(",") === "render,collision,support";

        const replacement = await lifecycle.replace(ids.root, { metadata: { browserReplacement: true } });
        const swapIndex = events.indexOf("swap:" + ids.root);
        const firstDispose = events.findIndex(event => event.startsWith("dispose:"));
        const replacementPass = replacement.revision === 2 && swapIndex >= 0 && firstDispose > swapIndex &&
          api.world.get(ids.root) !== null && journal.get(ids.root)?.state === "active" &&
          journal.get(ids.root)?.revision === 2;

        failAt = "collision";
        let stageFailure = false;
        try { await lifecycle.replace(ids.root); } catch (error) { stageFailure = /staging failed/.test(error.message); }
        failAt = null;
        const stageRollbackPass = stageFailure && lifecycle.get(ids.root).revision === 2 &&
          lifecycle.get(ids.root).cleanupPending === false && api.world.get(ids.root) !== null;

        swapFails = true;
        const swapFailureStart = events.length;
        let swapFailure = false;
        try { await lifecycle.replace(ids.root); } catch (error) { swapFailure = /swap failed/.test(error.message); }
        swapFails = false;
        const swapFailureEvents = events.slice(swapFailureStart);
        const swapRollbackPass = swapFailure && lifecycle.get(ids.root).revision === 2 &&
          api.world.get(ids.root) !== null &&
          swapFailureEvents.includes("deactivate:render:" + ids.root + ":r3") &&
          !swapFailureEvents.includes("deactivate:render:" + ids.root + ":r2");

        failAt = "render";
        failRemove = true;
        let removalFailure = false;
        try {
          await lifecycle.construct({ definition: makeDefinition(ids.removal), object: { name: ids.removal } });
        } catch (error) { removalFailure = error.name === "WorldFeatureLifecycleError"; }
        failAt = null;
        const removalPending = lifecycle.get(ids.removal)?.state === "cleanup-required" && api.world.get(ids.removal) !== null;
        const cleanupResult = await lifecycle.retryCleanup(ids.removal);
        const removalRetryPass = removalFailure && removalPending && cleanupResult.state === "reserved" &&
          api.world.get(ids.removal) === null && records.get(ids.removal).status === "reserved";

        failAt = "collision";
        failDispose = "render";
        let compensationFailure = false;
        try {
          await lifecycle.construct({ definition: makeDefinition(ids.cleanup), object: { name: ids.cleanup } });
        } catch (error) { compensationFailure = error.name === "WorldFeatureLifecycleError" && error.rollbackErrors.length > 0; }
        failAt = null;
        const cleanupPending = lifecycle.get(ids.cleanup)?.state === "cleanup-required" &&
          api.world.get(ids.cleanup) !== null;
        failDispose = null;
        const cleanupRetry = await lifecycle.retryCleanup(ids.cleanup);
        const compensationRetryPass = compensationFailure && cleanupPending &&
          cleanupRetry.state === "reserved" && api.world.get(ids.cleanup) === null;

        const reloadedJournal = window.__M4CreateWorldFeatureLifecycleJournal({ storage: window.localStorage, storageKey });
        const restoredLifecycle = window.__M4CreateWorldFeatureLifecycle({
          identity, resources, journal: reloadedJournal,
          swapResources(args) { events.push("restore-swap:" + args.id); return window.__M4CreateAtomicWorldFeatureSwap()(args); }
        });
        const recovery = await restoredLifecycle.reconcile({
          resolveObject(entry) { return { name: entry.id, restoredAfterReload: true }; }
        });
        const reloadRecoveryPass = recovery.pass &&
          restoredLifecycle.get(ids.root)?.revision === 2 &&
          restoredLifecycle.get(ids.child)?.state === "active" &&
          reloadedJournal.get(ids.root)?.state === "active";

        let parentReject = false;
        try { await restoredLifecycle.retire(ids.root); } catch (error) { parentReject = /active children/.test(error.message); }
        const cascade = await restoredLifecycle.retire(ids.root, { removalPolicy: "cascade" });
        const retirementPass = parentReject && cascade.state === "retired" &&
          cascade.retired.map(item => item.id).join(",") === ids.child + "," + ids.root &&
          api.world.get(ids.root) === null && api.world.get(ids.child) === null &&
          records.get(ids.root).status === "retired" && records.get(ids.child).status === "retired" &&
          reloadedJournal.get(ids.root)?.state === "retired" && reloadedJournal.get(ids.child)?.state === "retired";

        return {
          pass: registrationPass && replacementPass && stageRollbackPass && swapRollbackPass &&
            removalRetryPass && compensationRetryPass && reloadRecoveryPass && retirementPass,
          ids, registrationPass, replacementPass, stageRollbackPass, swapRollbackPass,
          removalRetryPass, compensationRetryPass, reloadRecoveryPass, retirementPass, swapCount,
          events, remainingOwnedEntities: [ids.root,ids.child,ids.failed,ids.cleanup,ids.removal].filter(id => !!api.world.get(id))
        };
      } finally {
        for (const id of [ids.child,ids.root,ids.failed,ids.cleanup,ids.removal]) {
          try { api.world.remove(id); } catch (_) {}
        }
      }
    });
    fixtureIds = report.checks.lifecycleAgainstOneWorld.ids
      ? Object.values(report.checks.lifecycleAgainstOneWorld.ids)
      : [];
    assertPass(report.checks.lifecycleAgainstOneWorld.pass,
      "M4 lifecycle integration failed against the actual One World browser registry.");

    report.checks.worldRegistryRestored = await page.evaluate(baselineSize => ({
      pass: window.KeplerReach.world.size === baselineSize,
      baselineSize, finalSize: window.KeplerReach.world.size
    }), baseline);
    assertPass(report.checks.worldRegistryRestored.pass, "M4 browser fixtures did not restore the original One World entity count.");
  } catch (error) {
    report.error = String(error && error.stack || error);
  } finally {
    if (page) {
      try {
        report.cleanup.attempted = true;
        report.cleanup.worldSizeBefore = await page.evaluate(() => window.KeplerReach && window.KeplerReach.world
          ? window.KeplerReach.world.size : null);
        report.cleanup.remaining = await page.evaluate(() => {
          const api = window.KeplerReach;
          return api ? api.world.list({ limit: 5000 }).filter(entity => entity.metadata && entity.metadata.m4BrowserFixture).map(entity => entity.id) : [];
        });
        for (const id of report.cleanup.remaining) {
          const removed = await page.evaluate(value => window.KeplerReach.world.remove(value) === true, id);
          if (removed) report.cleanup.removed.push(id);
        }
        report.cleanup.remaining = await page.evaluate(() => {
          const api = window.KeplerReach;
          return api ? api.world.list({ limit: 5000 }).filter(entity => entity.metadata && entity.metadata.m4BrowserFixture).map(entity => entity.id) : [];
        });
        report.cleanup.worldSizeAfter = await page.evaluate(() => window.KeplerReach && window.KeplerReach.world
          ? window.KeplerReach.world.size : null);
        const baselineSize = report.checks.runtimeReady
          ? report.checks.runtimeReady.worldSizeBefore
          : report.cleanup.worldSizeBefore;
        report.cleanup.pass = report.cleanup.remaining.length === 0 &&
          (typeof baselineSize !== "number" || report.cleanup.worldSizeAfter === baselineSize);
      } catch (error) {
        report.cleanup.errors = [String(error && error.message || error)];
        report.cleanup.pass = false;
      }
      try { await page.screenshot({ path: path.join(OUT, "m4-runtime.png"), fullPage: false }); } catch (_) {}
    } else report.cleanup.pass = false;
    report.finishedAt = new Date().toISOString();
    report.pass = !report.error && Object.values(report.checks).every(check => check && check.pass === true) &&
      report.cleanup.pass && report.pageErrors.length === 0;
    fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
    fs.copyFileSync(path.join(OUT, "report.json"), path.join(M3_OUT, "m4-lifecycle-report.json"));
    try { fs.copyFileSync(path.join(OUT, "m4-runtime.png"), path.join(M3_OUT, "m4-runtime.png")); } catch (_) {}
    await browser.close();
  }
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  if (!report.pass) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
