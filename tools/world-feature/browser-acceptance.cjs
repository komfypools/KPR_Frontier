#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { acceptCyTubeScriptPermission, validateTargetUrl } = require("../spacetool/capture-runner.cjs");
const { deterministicFeatureId } = require("./identity-adapter.cjs");
const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "artifacts", "m3-browser-acceptance");
const RELEASE = "0.6.193";
const TARGET = validateTargetUrl(process.env.M3_TARGET_URL || "https://cytu.be/r/Kepler-Frontier");
function storageState() {
  const encoded = process.env.M3_STORAGE_STATE_B64;
  if (!encoded) return undefined;
  const state = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  if (!state || !Array.isArray(state.cookies) || !Array.isArray(state.origins)) throw new Error("Invalid Playwright storage state.");
  return state;
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { chromium } = require("playwright");
  const report = { schema: "kepler-m3-browser-runtime-acceptance/1", startedAt: new Date().toISOString(), expectedRelease: RELEASE, targetOrigin: new URL(TARGET).origin, checks: {}, pageErrors: [], cleanup: { attempted: false, removed: [], remaining: [] } };
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader"] });
  let page;
  let fixtureIds = [];
  try {
    const context = await browser.newContext({ ...(storageState() ? { storageState: storageState() } : {}), viewport: { width: 1440, height: 1000 } });
    page = await context.newPage();
    page.on("pageerror", error => report.pageErrors.push(String(error && error.message || error).slice(0, 500)));
    const response = await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 120000 });
    if (response && response.status() >= 400) throw new Error("CyTube returned HTTP " + response.status());
    report.permission = await acceptCyTubeScriptPermission(page);
    await page.waitForFunction(() => !!window.KeplerReach, undefined, { timeout: 120000 }).catch(() => {});
    const loadedVersion = await page.evaluate(() => window.KeplerReach && window.KeplerReach.version || null);
    const acceptanceApiReady = await page.evaluate(() => !!(window.KeplerReach && window.KeplerReach.world &&
      typeof window.KeplerReach.world.acceptanceCheck === "function" && window.KeplerReach.geography &&
      typeof window.KeplerReach.geography.tangentFrame === "function" && window.KeplerReach.world.identity &&
      typeof window.KeplerReach.world.identity.create === "function"));
    if (loadedVersion !== RELEASE || !acceptanceApiReady) {
      report.runtimeInjection = { required: true, replacedVersion: loadedVersion, source: "checked-out canonical v0.6.193 release" };
      await page.evaluate(() => { if (window.KeplerReach && typeof window.KeplerReach.destroy === "function") window.KeplerReach.destroy(); });
      await page.addScriptTag({ path: path.join(ROOT, "v-0-6-XXX", "KEPLER-REACH_v0.6.193.js") });
    } else report.runtimeInjection = { required: false, source: "room already loaded v0.6.193" };

    await page.waitForFunction(expected => {
      const api = window.KeplerReach;
      return !!(api && api.version === expected && api.world &&
        typeof api.world.register === "function" && typeof api.world.get === "function" &&
        typeof api.world.remove === "function" && api.geography && api.geography.model &&
        typeof api.geography.model.directionFromLatLon === "function" && api.world.identity &&
        typeof api.world.identity.create === "function");
    }, RELEASE, { timeout: 180000 });

    report.checks.runtimeReady = await page.evaluate(() => ({
      pass: !!(window.KeplerReach.live && window.KeplerReach.live.session.snapshot().ready),
      version: window.KeplerReach.version,
      worldSizeBefore: window.KeplerReach.world.size,
      publicRemove: typeof window.KeplerReach.world.remove
    }));
    if (!report.checks.runtimeReady.pass) throw new Error("Runtime API exists but the live game session is not ready.");

    report.checks.threeObjectTransformHierarchy = await page.evaluate(() => window.KeplerReach.world.acceptanceCheck());
    if (!report.checks.threeObjectTransformHierarchy.pass) throw new Error("Disposable Three.js nested transform acceptance failed.");

    report.checks.geographicAxes = await page.evaluate(() => {
      const model = window.KeplerReach.geography.model;
      const east = model.directionFromLatLon(0, 90);
      const origin = model.directionFromLatLon(0, 0);
      const roundTrip = model.latLonFromDirection(model.directionFromLatLon(37.25, -122.5));
      const close = (a, b) => Math.abs(a - b) < 1e-9;
      return { pass: close(east[0], 0) && close(east[1], 0) && close(east[2], 1) &&
        close(origin[0], 1) && close(origin[1], 0) && close(origin[2], 0) &&
        close(roundTrip.latitudeDegrees, 37.25) && close(roundTrip.longitudeDegrees, -122.5),
        eastAtPrimeMeridian: east, primeMeridian: origin, roundTrip };
    });
    if (!report.checks.geographicAxes.pass) throw new Error("Live geographic model failed axis or round-trip assertions.");

    report.checks.geographicTangentFrame = await page.evaluate(() => {
      const frame = window.KeplerReach.geography.tangentFrame([1, 0, 0]);
      const close = (a, b) => Math.abs(a - b) < 1e-9;
      const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
      return {
        pass: close(frame.east[0], 0) && close(frame.east[1], 0) && close(frame.east[2], 1) &&
          close(frame.north[0], 0) && close(frame.north[1], 1) && close(frame.north[2], 0) &&
          close(frame.up[0], 1) && close(frame.up[1], 0) && close(frame.up[2], 0) &&
          close(dot(frame.east, frame.north), 0) && close(dot(frame.east, frame.up), 0) &&
          close(dot(frame.north, frame.up), 0) &&
          [ [0,0,0], [NaN,0,1], [Infinity,0,0] ].every(value => {
            try { window.KeplerReach.geography.tangentFrame(value); return false; }
            catch (_) { return true; }
          }),
        invalidDirectionsRejected: true,
        primeMeridianFrame: frame
      };
    });
    if (!report.checks.geographicTangentFrame.pass) throw new Error("Body-local tangent frame does not agree with east-positive geographic coordinates.");

    report.checks.geographicBoundaries = await page.evaluate(() => {
      const model = window.KeplerReach.geography.model;
      const northPole = model.directionFromLatLon(90, 123);
      const southPole = model.directionFromLatLon(-90, -45);
      const wrapped = model.directionFromLatLon(0, 540);
      let rejectedLatitude = false;
      try { model.directionFromLatLon(90.001, 0); } catch (_) { rejectedLatitude = true; }
      const close = (a, b) => Math.abs(a - b) < 1e-9;
      return {
        pass: close(northPole[0], 0) && close(northPole[1], 1) && close(northPole[2], 0) &&
          close(southPole[0], 0) && close(southPole[1], -1) && close(southPole[2], 0) &&
          close(wrapped[0], -1) && close(wrapped[1], 0) && close(wrapped[2], 0) && rejectedLatitude,
        northPole, southPole, longitude540: wrapped, rejectedLatitude
      };
    });
    if (!report.checks.geographicBoundaries.pass) throw new Error("Geographic pole, longitude-wrap, or latitude-range assertion failed.");

    const identityToken = "m3-browser-identity-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
    const identityStorageKey = "__m3_identity_acceptance_" + identityToken;
    const rootSpec = { bodyId: "haven", kind: "body", authoredKey: identityToken + "-root", template: "world-root", parentId: null };
    const childSpec = { bodyId: "haven", kind: "district", authoredKey: identityToken + "-child", template: "district-v1", parentId: deterministicFeatureId(rootSpec) };
    const expectedRootId = deterministicFeatureId(rootSpec), expectedChildId = deterministicFeatureId(childSpec);
    report.checks.browserIdentityReload = await page.evaluate(async ({ rootSpec, childSpec, storageKey, expectedRootId, expectedChildId }) => {
      const api = window.KeplerReach, adapter = api.world.identity.create({ storageKey });
      const rootObject = { name: "M3 identity persistence root", uuid: storageKey + "-root" };
      const childObject = { name: "M3 identity persistence child", uuid: storageKey + "-child" };
      const makeSemanticFeature = (id, kind, parentId) => ({
  schema: "kepler-world-feature/1", id, name: id, kind, version: 1, parentId, bodyId: "haven",
  coordinateFrame: "body-local", units: "m",
  transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
  bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
  physical: { collision: [], support: [], navigation: [], interactions: [] },
  lifecycle: { state: "active", removalPolicy: "cascade" }
});
      const rootDefinition = makeSemanticFeature(expectedRootId, "body", null);
      const childDefinition = makeSemanticFeature(expectedChildId, "district", expectedRootId);
      #!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { acceptCyTubeScriptPermission, validateTargetUrl } = require("../spacetool/capture-runner.cjs");
const { deterministicFeatureId } = require("./identity-adapter.cjs");
const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "artifacts", "m3-browser-acceptance");
const RELEASE = "0.6.193";
const TARGET = validateTargetUrl(process.env.M3_TARGET_URL || "https://cytu.be/r/Kepler-Frontier");
function storageState() {
  const encoded = process.env.M3_STORAGE_STATE_B64;
  if (!encoded) return undefined;
  const state = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  if (!state || !Array.isArray(state.cookies) || !Array.isArray(state.origins)) throw new Error("Invalid Playwright storage state.");
  return state;
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const { chromium } = require("playwright");
  const report = { schema: "kepler-m3-browser-runtime-acceptance/1", startedAt: new Date().toISOString(), expectedRelease: RELEASE, targetOrigin: new URL(TARGET).origin, checks: {}, pageErrors: [], cleanup: { attempted: false, removed: [], remaining: [] } };
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader"] });
  let page;
  let fixtureIds = [];
  try {
    const context = await browser.newContext({ ...(storageState() ? { storageState: storageState() } : {}), viewport: { width: 1440, height: 1000 } });
    page = await context.newPage();
    page.on("pageerror", error => report.pageErrors.push(String(error && error.message || error).slice(0, 500)));
    const response = await page.goto(TARGET, { waitUntil: "domcontentloaded", timeout: 120000 });
    if (response && response.status() >= 400) throw new Error("CyTube returned HTTP " + response.status());
    report.permission = await acceptCyTubeScriptPermission(page);
    await page.waitForFunction(() => !!window.KeplerReach, undefined, { timeout: 120000 }).catch(() => {});
    const loadedVersion = await page.evaluate(() => window.KeplerReach && window.KeplerReach.version || null);
    const acceptanceApiReady = await page.evaluate(() => !!(window.KeplerReach && window.KeplerReach.world &&
      typeof window.KeplerReach.world.acceptanceCheck === "function" && window.KeplerReach.geography &&
      typeof window.KeplerReach.geography.tangentFrame === "function" && window.KeplerReach.world.identity &&
      typeof window.KeplerReach.world.identity.create === "function"));
    if (loadedVersion !== RELEASE || !acceptanceApiReady) {
      report.runtimeInjection = { required: true, replacedVersion: loadedVersion, source: "checked-out canonical v0.6.193 release" };
      await page.evaluate(() => { if (window.KeplerReach && typeof window.KeplerReach.destroy === "function") window.KeplerReach.destroy(); });
      await page.addScriptTag({ path: path.join(ROOT, "v-0-6-XXX", "KEPLER-REACH_v0.6.193.js") });
    } else report.runtimeInjection = { required: false, source: "room already loaded v0.6.193" };

    await page.waitForFunction(expected => {
      const api = window.KeplerReach;
      return !!(api && api.version === expected && api.world &&
        typeof api.world.register === "function" && typeof api.world.get === "function" &&
        typeof api.world.remove === "function" && api.geography && api.geography.model &&
        typeof api.geography.model.directionFromLatLon === "function" && api.world.identity &&
        typeof api.world.identity.create === "function");
    }, RELEASE, { timeout: 180000 });

    report.checks.runtimeReady = await page.evaluate(() => ({
      pass: !!(window.KeplerReach.live && window.KeplerReach.live.session.snapshot().ready),
      version: window.KeplerReach.version,
      worldSizeBefore: window.KeplerReach.world.size,
      publicRemove: typeof window.KeplerReach.world.remove
    }));
    if (!report.checks.runtimeReady.pass) throw new Error("Runtime API exists but the live game session is not ready.");

    report.checks.threeObjectTransformHierarchy = await page.evaluate(() => window.KeplerReach.world.acceptanceCheck());
    if (!report.checks.threeObjectTransformHierarchy.pass) throw new Error("Disposable Three.js nested transform acceptance failed.");

    report.checks.geographicAxes = await page.evaluate(() => {
      const model = window.KeplerReach.geography.model;
      const east = model.directionFromLatLon(0, 90);
      const origin = model.directionFromLatLon(0, 0);
      const roundTrip = model.latLonFromDirection(model.directionFromLatLon(37.25, -122.5));
      const close = (a, b) => Math.abs(a - b) < 1e-9;
      return { pass: close(east[0], 0) && close(east[1], 0) && close(east[2], 1) &&
        close(origin[0], 1) && close(origin[1], 0) && close(origin[2], 0) &&
        close(roundTrip.latitudeDegrees, 37.25) && close(roundTrip.longitudeDegrees, -122.5),
        eastAtPrimeMeridian: east, primeMeridian: origin, roundTrip };
    });
    if (!report.checks.geographicAxes.pass) throw new Error("Live geographic model failed axis or round-trip assertions.");

    report.checks.geographicTangentFrame = await page.evaluate(() => {
      const frame = window.KeplerReach.geography.tangentFrame([1, 0, 0]);
      const close = (a, b) => Math.abs(a - b) < 1e-9;
      const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
      return {
        pass: close(frame.east[0], 0) && close(frame.east[1], 0) && close(frame.east[2], 1) &&
          close(frame.north[0], 0) && close(frame.north[1], 1) && close(frame.north[2], 0) &&
          close(frame.up[0], 1) && close(frame.up[1], 0) && close(frame.up[2], 0) &&
          close(dot(frame.east, frame.north), 0) && close(dot(frame.east, frame.up), 0) &&
          close(dot(frame.north, frame.up), 0) &&
          [ [0,0,0], [NaN,0,1], [Infinity,0,0] ].every(value => {
            try { window.KeplerReach.geography.tangentFrame(value); return false; }
            catch (_) { return true; }
          }),
        invalidDirectionsRejected: true,
        primeMeridianFrame: frame
      };
    });
    if (!report.checks.geographicTangentFrame.pass) throw new Error("Body-local tangent frame does not agree with east-positive geographic coordinates.");

    report.checks.geographicBoundaries = await page.evaluate(() => {
      const model = window.KeplerReach.geography.model;
      const northPole = model.directionFromLatLon(90, 123);
      const southPole = model.directionFromLatLon(-90, -45);
      const wrapped = model.directionFromLatLon(0, 540);
      let rejectedLatitude = false;
      try { model.directionFromLatLon(90.001, 0); } catch (_) { rejectedLatitude = true; }
      const close = (a, b) => Math.abs(a - b) < 1e-9;
      return {
        pass: close(northPole[0], 0) && close(northPole[1], 1) && close(northPole[2], 0) &&
          close(southPole[0], 0) && close(southPole[1], -1) && close(southPole[2], 0) &&
          close(wrapped[0], -1) && close(wrapped[1], 0) && close(wrapped[2], 0) && rejectedLatitude,
        northPole, southPole, longitude540: wrapped, rejectedLatitude
      };
    });
    if (!report.checks.geographicBoundaries.pass) throw new Error("Geographic pole, longitude-wrap, or latitude-range assertion failed.");

    const identityToken = "m3-browser-identity-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
    const identityStorageKey = "__m3_identity_acceptance_" + identityToken;
    const rootSpec = { bodyId: "haven", kind: "body", authoredKey: identityToken + "-root", template: "world-root", parentId: null };
    const childSpec = { bodyId: "haven", kind: "district", authoredKey: identityToken + "-child", template: "district-v1", parentId: deterministicFeatureId(rootSpec) };
    const expectedRootId = deterministicFeatureId(rootSpec), expectedChildId = deterministicFeatureId(childSpec);
    report.checks.browserIdentityReload = await page.evaluate(async ({ rootSpec, childSpec, storageKey, expectedRootId, expectedChildId }) => {
      const api = window.KeplerReach, adapter = api.world.identity.create({ storageKey });
      const rootObject = { name: "M3 identity persistence root", uuid: storageKey + "-root" };
      const childObject = { name: "M3 identity persistence child", uuid: storageKey + "-child" };
      const makeSemanticFeature = (id, kind, parentId) => ({
  schema: "kepler-world-feature/1", id, name: id, kind, version: 1, parentId, bodyId: "haven",
  coordinateFrame: "body-local", units: "m",
  transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
  bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
  physical: { collision: [], support: [], navigation: [], interactions: [] },
  lifecycle: { state: "active", removalPolicy: "cascade" }
});
      const rootDefinition = makeSemanticFeature(expectedRootId, "body", null);
      const childDefinition = makeSemanticFeature(expectedChildId, "district", expectedRootId);
      const root = await adapter.register({ spec: guardRootSpec, object: rootObject, definition: rootDefinition });
      const child = await adapter.register({ spec: childSpec, object: childObject, definition: childDefinition });
      const catalog = JSON.parse(localStorage.getItem(storageKey));
      return { pass: root.entity.id === expectedRootId && child.entity.id === expectedChildId &&
        child.entity.parentId === expectedRootId && child.entity.logicalParentId === expectedRootId &&
        root.reservation.status === "registered" && child.reservation.status === "registered" &&
        catalog.records.length === 2 && catalog.records.every(record => record.status === "registered"),
        rootId: root.entity.id, childId: child.entity.id, logicalParentId: child.entity.parentId,
        renderParentId: child.entity.renderParentId, catalogCount: catalog.records.length };
    }, { rootSpec, childSpec, storageKey: identityStorageKey, expectedRootId, expectedChildId });
    if (!report.checks.browserIdentityReload.pass) throw new Error("Browser identity adapter failed initial One World registration or durable reservation.");

    await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForFunction(() => !!window.KeplerReach, undefined, { timeout: 120000 }).catch(() => {});
    const reloadedIdentityReady = await page.evaluate(() => !!(window.KeplerReach && window.KeplerReach.world &&
      window.KeplerReach.world.identity && typeof window.KeplerReach.world.identity.create === "function"));
    if (!reloadedIdentityReady) {
      await page.evaluate(() => { if (window.KeplerReach && typeof window.KeplerReach.destroy === "function") window.KeplerReach.destroy(); });
      await page.addScriptTag({ path: path.join(ROOT, "v-0-6-XXX", "KEPLER-REACH_v0.6.193.js") });
    }
    await page.waitForFunction(() => !!(window.KeplerReach && window.KeplerReach.world &&
      window.KeplerReach.world.identity && typeof window.KeplerReach.world.identity.create === "function"), undefined, { timeout: 180000 });
    const reloadedIdentity = await page.evaluate(async ({ rootSpec, childSpec, storageKey, expectedRootId, expectedChildId }) => {
      const api = window.KeplerReach, adapter = api.world.identity.create({ storageKey });
      const before = adapter.list();
      const rootObject = { name: "M3 identity persistence root after reload", uuid: storageKey + "-root-reloaded" };
      const childObject = { name: "M3 identity persistence child after reload", uuid: storageKey + "-child-reloaded" };
      const makeFeature = (id, kind, parentId) => ({
        schema: "kepler-world-feature/1", id, name: id, kind, version: 1, parentId, bodyId: "haven",
        coordinateFrame: "body-local", units: "m",
        transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
        bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
        physical: { collision: [], support: [], navigation: [], interactions: [] },
        lifecycle: { state: "active", removalPolicy: "cascade" }
      });
      const root = await adapter.register({ spec: rootSpec, object: rootObject, definition: makeFeature(expectedRootId, "body", null) });
      const child = await adapter.register({ spec: childSpec, object: childObject, definition: makeFeature(expectedChildId, "district", expectedRootId) });
      const rootFound = adapter.lookup(expectedRootId), childFound = adapter.lookup(expectedChildId);
      const removedChild = adapter.remove(expectedChildId), removedRoot = adapter.remove(expectedRootId);
      localStorage.removeItem(storageKey);
      return { pass: before.length === 2 && root.reservation.reused && child.reservation.reused &&
        root.entity.id === expectedRootId && child.entity.id === expectedChildId &&
        rootFound && childFound && childFound.parentId === expectedRootId &&
        removedChild && removedRoot && adapter.lookup(expectedRootId) === null &&
        localStorage.getItem(storageKey) === null,
        reservationsRecovered: before.length, rootReused: root.reservation.reused,
        childReused: child.reservation.reused, parentId: childFound && childFound.parentId,
        removedChild, removedRoot, storageClean: localStorage.getItem(storageKey) === null,
        worldSizeAfterCleanup: api.world.size };
    }, { rootSpec, childSpec, storageKey: identityStorageKey, expectedRootId, expectedChildId });
    report.checks.browserIdentityReload = { ...report.checks.browserIdentityReload, ...reloadedIdentity,
      pass: report.checks.browserIdentityReload.pass && reloadedIdentity.pass };
    if (!report.checks.browserIdentityReload.pass) throw new Error("Browser identity reservations did not survive reload and re-register through One World.");

    report.checks.browserSemanticValidator = await page.evaluate(() => {
      const adapter = window.KeplerReach.world.identity.create({ storageKey: "__m3_semantic_validator_probe__" });
      const makeFeature = (id, kind, parentId) => ({
        schema: "kepler-world-feature/1", id, name: id, kind, version: 1, parentId, bodyId: "haven",
        coordinateFrame: "body-local", units: "m",
        transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
        bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
        physical: { collision: [], support: [], navigation: [], interactions: [] },
        lifecycle: { state: "active", removalPolicy: "cascade" }
      });
      const root = makeFeature("haven.body.root", "body", null);
      const child = makeFeature("haven.district.child", "district", root.id);
      const valid = adapter.validateCatalog([root, child]);
      const badFrame = makeFeature("haven.district.badframe", "district", root.id);
      badFrame.coordinateFrame = "galactic";
      const badQuaternion = makeFeature("haven.district.badquat", "district", root.id);
      badQuaternion.transform.rotationQuaternion = [0,0,0,2];
      const missingParent = makeFeature("haven.district.orphan", "district", "haven.region.missing");
      const badBounds = makeFeature("haven.district.badbounds", "district", root.id);
      badBounds.bounds.aabb.min = [2,2,2];
      badBounds.bounds.aabb.max = [1,1,1];
      const invalidCases = [
        adapter.validateCatalog([root, badFrame]),
        adapter.validateCatalog([root, badQuaternion]),
        adapter.validateCatalog([root, missingParent]),
        adapter.validateCatalog([root, badBounds])
      ];
      return {
        pass: valid.valid && valid.featureCount === 2 && invalidCases.every(result => !result.valid) &&
          invalidCases.every(result => result.errors.length > 0),
        validFeatureCount: valid.featureCount,
        validErrors: valid.errors,
        invalidCaseErrorCounts: invalidCases.map(result => result.errors.length),
        ruleIds: invalidCases.map(result => result.errors.map(error => error.ruleId))
      };
    });
    if (!report.checks.browserSemanticValidator.pass) throw new Error("Browser semantic validator accepted an invalid feature catalog or rejected a valid root/child catalog.");

    const guardRootSpec = { bodyId: "haven", kind: "body", authoredKey: "guard-root", template: "world-root", parentId: null };
    const guardRootId = deterministicFeatureId(guardRootSpec);
    const guardChildSpec = { bodyId: "haven", kind: "district", authoredKey: "guard-child", template: "district-v1", parentId: guardRootId };
    const guardChildId = deterministicFeatureId(guardChildSpec);
    report.checks.browserSemanticRegistrationGuard = await page.evaluate(async ({ guardRootSpec, guardRootId, guardChildSpec, guardChildId }) => {
      const api = window.KeplerReach;
      const storageKey = "__m3_semantic_registration_guard__";
      localStorage.removeItem(storageKey);
      const adapter = api.world.identity.create({ storageKey });
      const makeFeature = (id, kind, parentId) => ({
        schema: "kepler-world-feature/1", id, name: id, kind, version: 1, parentId, bodyId: "haven",
        coordinateFrame: "body-local", units: "m",
        transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
        bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
        physical: { collision: [], support: [], navigation: [], interactions: [] },
        lifecycle: { state: "active", removalPolicy: "cascade" }
      });
      const rootDefinition = makeFeature(guardRootId, "body", null);
      const rootObject = { name: "semantic guard root", uuid: storageKey + "-root" };
      const root = await adapter.register({ spec: guardRootSpec, object: rootObject, definition: rootDefinition });
      const badDefinition = makeFeature(guardChildId, "district", guardRootId);
      badDefinition.transform.rotationQuaternion = [0, 0, 0, 2];
      const beforeCatalog = JSON.stringify(adapter.list());
      const beforeWorldSize = api.world.size;
      let invalidRejected = false, mismatchRejected = false;
      try {
        await adapter.register({ spec: guardChildSpec, object: { name: "invalid child", uuid: storageKey + "-invalid" }, definition: badDefinition });
      } catch (_) { invalidRejected = true; }
      const afterInvalidCatalog = JSON.stringify(adapter.list());
      const afterInvalidWorldSize = api.world.size;
      const mismatchDefinition = makeFeature("haven.district.wrong-id", "district", guardRootId);
      try {
        await adapter.register({ spec: guardChildSpec, object: { name: "mismatched child", uuid: storageKey + "-mismatch" }, definition: mismatchDefinition });
      } catch (_) { mismatchRejected = true; }
      const afterMismatchCatalog = JSON.stringify(adapter.list());
      const afterMismatchWorldSize = api.world.size;
      const rootRemoved = adapter.remove(guardRootId);
      localStorage.removeItem(storageKey);
      return {
        pass: root.reservation.status === "registered" && invalidRejected && mismatchRejected &&
          beforeCatalog === afterInvalidCatalog && afterInvalidCatalog === afterMismatchCatalog &&
          beforeWorldSize === afterInvalidWorldSize && afterInvalidWorldSize === afterMismatchWorldSize &&
          adapter.lookup(guardChildId) === null && rootRemoved && localStorage.getItem(storageKey) === null,
        invalidRejected, mismatchRejected,
        invalidCatalogUnchanged: beforeCatalog === afterInvalidCatalog,
        mismatchCatalogUnchanged: afterInvalidCatalog === afterMismatchCatalog,
        invalidWorldUnchanged: beforeWorldSize === afterInvalidWorldSize,
        mismatchWorldUnchanged: afterInvalidWorldSize === afterMismatchWorldSize,
        childAbsent: adapter.lookup(guardChildId) === null, rootRemoved,
        storageClean: localStorage.getItem(storageKey) === null
      };
    }, { guardRootSpec, guardRootId, guardChildSpec, guardChildId });
    if (!report.checks.browserSemanticRegistrationGuard.pass) throw new Error("Invalid semantic registration mutated persistent identity state or One World.");
    
    const fixture = await page.evaluate(() => {
      const api = window.KeplerReach;
      const token = "m3-browser-acceptance-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
      const parentId = token + "-parent";
      const childId = token + "-child";
      api.world.register({ name: parentId, uuid: token + "-parent-object" }, {
        id: parentId, kind: "m3-acceptance-fixture", persistence: "session",
        metadata: { m3AcceptanceFixture: true, role: "parent" }
      });
      api.world.register({ name: childId, uuid: token + "-child-object" }, {
        id: childId, kind: "m3-acceptance-fixture", parentId, persistence: "session",
        metadata: { m3AcceptanceFixture: true, role: "child", logicalParentId: parentId }
      });
      return { parentId, childId, parent: api.world.get(parentId), child: api.world.get(childId), worldSizeAfter: api.world.size };
    });
    fixtureIds = [fixture.childId, fixture.parentId];
    report.checks.oneWorldRegistration = {
      pass: fixture.parent && fixture.parent.id === fixture.parentId && fixture.child &&
        fixture.child.id === fixture.childId && fixture.child.parentId === fixture.parentId &&
        fixture.child.logicalParentId === fixture.parentId,
      parent: fixture.parent, child: fixture.child
    };
    if (!report.checks.oneWorldRegistration.pass) throw new Error("Disposable fixtures did not round-trip through One World.");

    report.checks.duplicateIdentityRejected = await page.evaluate(parentId => {
      try {
        window.KeplerReach.world.register({ name: parentId, uuid: "different-object" }, { id: parentId, kind: "m3-acceptance-fixture", persistence: "session" });
        return { pass: false, error: "duplicate ID was accepted" };
      } catch (error) {
        return { pass: String(error && error.message || error).includes("already owned by a different object"), message: String(error && error.message || error) };
      }
    }, fixture.parentId);
    if (!report.checks.duplicateIdentityRejected.pass) throw new Error("One World accepted a duplicate ID bound to a different object.");

    report.checks.logicalParentSurvivesReadback = await page.evaluate(childId => {
      const child = window.KeplerReach.world.get(childId);
      return { pass: child.parentId === child.logicalParentId && child.parentId !== child.renderParentId,
        parentId: child.parentId, logicalParentId: child.logicalParentId, renderParentId: child.renderParentId };
    }, fixture.childId);
    if (!report.checks.logicalParentSurvivesReadback.pass) throw new Error("Logical parentage did not remain distinct from render parentage.");

    report.checks.repeatedRegistrationCleanup = await page.evaluate(() => {
      const api = window.KeplerReach;
      const initialSize = api.world.size;
      const cycles = [];
      for (let index = 0; index < 3; index++) {
        const token = "m3-repeat-" + Date.now().toString(36) + "-" + index + "-" + Math.random().toString(36).slice(2, 7);
        const id = token + "-entity";
        const object = { name: id, uuid: token + "-uuid" };
        api.world.register(object, { id, kind: "m3-acceptance-repeat", persistence: "session", metadata: { m3AcceptanceFixture: true } });
        const found = api.world.get(id);
        const duplicateSameObject = api.world.register(object, { id, kind: "m3-acceptance-repeat", persistence: "session" });
        const duplicateRejected = (() => {
          try {
            api.world.register({ name: id, uuid: token + "-other" }, { id, kind: "m3-acceptance-repeat", persistence: "session" });
            return false;
          } catch (_) { return true; }
        })();
        const removed = api.world.remove(id);
        const absent = api.world.get(id) === null;
        cycles.push({ pass: !!found && !!duplicateSameObject && duplicateRejected && removed && absent, id, duplicateRejected, removed, absent });
      }
      return { pass: cycles.every(cycle => cycle.pass) && api.world.size === initialSize, initialSize, finalSize: api.world.size, cycles };
    });
    if (!report.checks.repeatedRegistrationCleanup.pass) throw new Error("Repeated registration/duplicate rejection/cleanup did not restore the original One World entity count.");
  } catch (error) {
    report.error = String(error && error.stack || error);
  } finally {
    if (page && fixtureIds.length) {
      report.cleanup.attempted = true;
      for (const id of fixtureIds) {
        try {
          const removed = await page.evaluate(value => window.KeplerReach && window.KeplerReach.world.remove(value) === true, id);
          if (removed) report.cleanup.removed.push(id);
        } catch (error) { report.cleanup.errors = (report.cleanup.errors || []).concat(String(error && error.message || error)); }
      }
      try {
        report.cleanup.remaining = await page.evaluate(ids => ids.filter(id => !!window.KeplerReach.world.get(id)), fixtureIds);
        report.cleanup.worldSizeAfter = await page.evaluate(() => window.KeplerReach.world.size);
      } catch (error) { report.cleanup.errors = (report.cleanup.errors || []).concat(String(error && error.message || error)); }
      report.cleanup.pass = report.cleanup.remaining.length === 0 && report.cleanup.removed.length === fixtureIds.length && report.cleanup.worldSizeAfter === report.checks.runtimeReady.worldSizeBefore;
    } else report.cleanup.pass = fixtureIds.length === 0;
    if (page) {
      try {
        report.checks.browserIdentityCatalogIntegrity = await page.evaluate(() => {
          const api = window.KeplerReach;
          const makeStorage = raw => ({ getItem() { return raw; }, setItem() { throw new Error("unexpected write"); } });
          const rejects = (raw, key) => {
            try { api.world.identity.create({ storageKey: key, storage: makeStorage(raw) }).list(); return false; }
            catch (_) { return true; }
          };
          const cycle = JSON.stringify({ schema: "kepler-world-identity-reservations/1", records: [
            { id: "haven.body.root", key: "root", bodyId: "haven", kind: "body", authoredKey: "root", template: "world-root", parentId: null, status: "reserved" },
            { id: "haven.district.child", key: "child", bodyId: "haven", kind: "district", authoredKey: "child", template: "district-v1", parentId: "haven.district.child", status: "reserved" }
          ] });
          const crossBody = JSON.stringify({ schema: "kepler-world-identity-reservations/1", records: [
            { id: "haven.body.root", key: "root", bodyId: "haven", kind: "body", authoredKey: "root", template: "world-root", parentId: null, status: "reserved" },
            { id: "luna.district.child", key: "child", bodyId: "luna", kind: "district", authoredKey: "child", template: "district-v1", parentId: "haven.body.root", status: "reserved" }
          ] });
          const malformedRejected = rejects("{", "m3-invalid-json");
          const cycleRejected = rejects(cycle, "m3-parent-cycle");
          const crossBodyRejected = rejects(crossBody, "m3-cross-body");
          return { pass: malformedRejected && cycleRejected && crossBodyRejected, malformedRejected, cycleRejected, crossBodyRejected };
        });
      } catch (error) {
        report.checks.browserIdentityCatalogIntegrity = { pass: false, error: String(error && error.message || error) };
      }
      try { await page.screenshot({ path: path.join(OUT, "m3-runtime.png"), fullPage: false }); } catch (_) {}
      try {
        const key = "__m3_browser_storage_probe_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
        const value = JSON.stringify({ schema: "kepler-m3-browser-storage-probe/1", token: key });
        await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key, value });
        await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
        const observed = await page.evaluate(key => {
          const value = localStorage.getItem(key);
          localStorage.removeItem(key);
          return value;
        }, key);
        report.checks.browserStorageReload = {
          pass: observed === value,
          storage: "origin localStorage",
          survivedReload: observed === value,
          cleanup: await page.evaluate(key => localStorage.getItem(key) === null, key)
        };
        report.checks.browserStorageReload.pass = report.checks.browserStorageReload.pass && report.checks.browserStorageReload.cleanup;
      } catch (error) {
        report.checks.browserStorageReload = { pass: false, error: String(error && error.message || error) };
      }
    } else report.checks.browserStorageReload = { pass: false, error: "Browser page unavailable." };
    report.finishedAt = new Date().toISOString();
    report.pass = !report.error && Object.values(report.checks).every(check => check && check.pass === true) &&
      report.cleanup.pass && report.pageErrors.length === 0;
    fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
    await browser.close();
  }
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  if (!report.pass) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
