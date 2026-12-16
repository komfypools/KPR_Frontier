#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { acceptCyTubeScriptPermission, validateTargetUrl } = require("./capture-runner.cjs");
const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "artifacts", "surveyor-acceptance");
const RELEASE = require(path.join(ROOT, "package.json")).version;
const RELEASE_FILE = path.join(ROOT, "v-0-6-XXX", `KEPLER-REACH_v${RELEASE}.js`);
const NAVIGATION_TIMEOUT_MS = Math.max(30000, Number(process.env.SPACETOOL_NAVIGATION_TIMEOUT_MS) || 90000);
const RECOVERY_NAVIGATION_TIMEOUT_MS = Math.max(NAVIGATION_TIMEOUT_MS, Number(process.env.SPACETOOL_RECOVERY_TIMEOUT_MS) || 180000);
const targetUrl = validateTargetUrl(process.env.SPACETOOL_TARGET_URL || "https://cytu.be/r/Kepler-Frontier");
function storageState() {
  const encoded = process.env.SPACETOOL_STORAGE_STATE_B64;
  if (!encoded) return undefined;
  const state = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  if (!state || !Array.isArray(state.cookies) || !Array.isArray(state.origins)) throw new Error("Invalid Playwright storage state.");
  return state;
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const playwright = require("playwright");
  const browser = await playwright.chromium.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader"] });
  const report = { schema: "kepler-surveyor-browser-acceptance/1", startedAt: new Date().toISOString(), runtimeExpected: RELEASE, targetOrigin: new URL(targetUrl).origin, checks: {}, pageErrors: [] };
  let context;
  try {
    const state = storageState();
    context = await browser.newContext({ ...(state ? { storageState: state } : {}), acceptDownloads: true, viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    page.on("pageerror", error => report.pageErrors.push(String(error && error.message || error).slice(0, 400)));
    const response = await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    if (response && response.status() >= 400) throw new Error("CyTube returned HTTP " + response.status());
    report.permission = await acceptCyTubeScriptPermission(page);
    await page.waitForFunction(() => !!window.KeplerReach, undefined, { timeout: 90000 }).catch(() => {});
    const existingVersion = await page.evaluate(() => window.KeplerReach && window.KeplerReach.version || null);
    // Always inject the checked-out candidate, even when the room reports the
    // same version string. A CDN-cached or manually deployed build can share the
    // version while containing older code; version equality is not source identity.
    report.runtimeInjection = { required: true, replacedExistingRuntime: existingVersion, source: `checked-out v${RELEASE} release file forcibly injected into the live CyTube page by Playwright` };
    await page.evaluate(() => { if (window.KeplerReach && typeof window.KeplerReach.destroy === "function") window.KeplerReach.destroy(); });
    await page.addScriptTag({ path: RELEASE_FILE });
    await page.waitForFunction(expected => {
      const api = window.KeplerReach;
      return !!(api && api.version === expected && api.cameraNavigation && typeof api.cameraNavigation.navigate === "function" && api.spatialInspection && typeof api.spatialInspection.inspect === "function");
    }, RELEASE, { timeout: 180000 });
    report.checks.runtimeLoaded = { pass: true, version: await page.evaluate(() => window.KeplerReach.version) };
    const lifecycleSource = fs.readFileSync(path.join(ROOT, "tools", "world-feature", "lifecycle-adapter.cjs"), "utf8");
    const journalSource = fs.readFileSync(path.join(ROOT, "tools", "world-feature", "lifecycle-journal.cjs"), "utf8");
    const resourceAdapterSource = fs.readFileSync(path.join(ROOT, "tools", "world-feature", "runtime-resource-adapters.cjs"), "utf8");
    const runtimeBridgeSource = fs.readFileSync(path.join(ROOT, "tools", "world-feature", "runtime-bridge.cjs"), "utf8");
    const browserBundle = "(function(){var module={exports:{}};\n" + lifecycleSource +
      "\n;window.__M7CreateWorldFeatureLifecycle=module.exports.createWorldFeatureLifecycle;})();" +
      "(function(){var module={exports:{}};\n" + journalSource +
      "\n;window.__M7CreateWorldFeatureLifecycleJournal=module.exports.createWorldFeatureLifecycleJournal;})();" +
      "(function(){var module={exports:{}};\n" + resourceAdapterSource +
      "\n;window.__M7CreateWorldFeatureRuntimeResources=module.exports.createWorldFeatureRuntimeResources;})();" +
      "(function(){var module={exports:{}};\n" + runtimeBridgeSource +
      "\n;window.__M7CreateWorldFeatureRuntimeBridge=module.exports.createWorldFeatureRuntimeBridge;})();";
    await page.addScriptTag({ content: browserBundle });
    const toggleSelector = 'button[aria-label="Open SpaceTool navigation and spatial inspection"]';
    // The top-bar button is created early, but remains hidden until the renderer
    // and world initialization finish and createWorldInfoPanel() attaches the panel.
    await page.waitForSelector("#kr-world-info", { state: "attached", timeout: 180000 });
    const toggle = page.locator(toggleSelector);
    report.toggleDiagnostic = await toggle.evaluate(button => {
      const chain = [];
      for (let node = button; node && chain.length < 12; node = node.parentElement) {
        const style = getComputedStyle(node), rect = node.getBoundingClientRect();
        chain.push({ tag: node.tagName, id: node.id || null, className: String(node.className || "").slice(0, 120), display: style.display, visibility: style.visibility, opacity: style.opacity, overflowX: style.overflowX, rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height } });
      }
      return { button: button.outerHTML, chain, buttonStyle: button.getAttribute("style"), rootExists: !!document.querySelector("#kr-root"), canvasCount: document.querySelectorAll("canvas").length, worldPanelExists: !!document.querySelector("#kr-world-info"), panelStyle: document.querySelector("#kr-world-info") && document.querySelector("#kr-world-info").getAttribute("style") };
    });
    await page.screenshot({ path: path.join(OUT, "before-panel-open.png"), fullPage: false, animations: "disabled" });
    if (!(await toggle.isVisible())) throw new Error("SpaceTool button is still hidden after the diagnostic panel was created: " + JSON.stringify(report.toggleDiagnostic));
    await toggle.click();
    await page.waitForSelector("#kr-world-info", { state: "visible", timeout: 30000 });
    await page.waitForSelector("#kr-surveyor-location", { state: "visible", timeout: 30000 });
    for (const selector of ["#kr-surveyor-body", "#kr-surveyor-latitude", "#kr-surveyor-longitude", "#kr-surveyor-altitude", "#kr-surveyor-go-to", "#kr-surveyor-identify", "#kr-surveyor-measure", "#kr-surveyor-measure-status", "#kr-surveyor-notes", "#kr-surveyor-export", "#kr-surveyor-use-current", "#kr-surveyor-reset"]) {
      if (await page.locator(selector).count() !== 1) throw new Error("Surveyor control missing or duplicated: " + selector);
    }
    report.checks.panelAndControls = { pass: true, expanded: await page.locator("#kr-world-info").isVisible() };
    await page.waitForSelector("#kr-surveyor-nearby", { state: "attached", timeout: 10000 });
    report.checks.nearbyListMounted = { pass: true };
    await page.waitForFunction(() => {
      const readout = document.querySelector("#kr-surveyor-location");
      const value = readout && readout.textContent || "";
      return /^(HAVEN|LUNA)\s/.test(value) && value.includes("BODY-LOCAL XYZ") && value.includes("100 m BODY-LOCAL CELL");
    }, undefined, { timeout: 15000 });
    const liveLocationText = await page.locator("#kr-surveyor-location").innerText();
    report.checks.liveLocation = { pass: true, text: liveLocationText };
    await page.bringToFront();
    await page.evaluate(() => {
      window.__surveyorAcceptanceRafTicks = 0;
      const tick = () => { window.__surveyorAcceptanceRafTicks++; requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    const goToStatusLocator = page.locator("#kr-surveyor-go-to-status");
    await page.locator("#kr-surveyor-latitude").fill("");
    await page.locator("#kr-surveyor-go-to").click();
    const blankCoordinateStatus = await goToStatusLocator.innerText();
    if (!blankCoordinateStatus.includes("blank fields are not treated as zero")) throw new Error("Blank coordinates were not rejected: " + blankCoordinateStatus);
    report.checks.blankCoordinateRejected = { pass: true, status: blankCoordinateStatus };
    await page.locator("#kr-surveyor-body").selectOption("haven");
    await page.locator("#kr-surveyor-latitude").fill("91");
    await page.locator("#kr-surveyor-longitude").fill("0");
    await page.locator("#kr-surveyor-altitude").fill("25");
    await page.locator("#kr-surveyor-go-to").click();
    const invalidLatitudeStatus = await goToStatusLocator.innerText();
    if (!invalidLatitudeStatus.includes("Latitude must be between")) throw new Error("Out-of-range latitude was not rejected: " + invalidLatitudeStatus);
    report.checks.invalidLatitudeRejected = { pass: true, status: invalidLatitudeStatus };
    await page.locator("#kr-surveyor-use-current").click();
    const destination = await page.evaluate(() => ({
      body: document.querySelector("#kr-surveyor-body").value,
      latitudeDegrees: Number(document.querySelector("#kr-surveyor-latitude").value),
      longitudeDegrees: Number(document.querySelector("#kr-surveyor-longitude").value),
      altitudeM: Number(document.querySelector("#kr-surveyor-altitude").value)
    }));
    if (!["haven","luna"].includes(destination.body) || ![destination.latitudeDegrees,destination.longitudeDegrees,destination.altitudeM].every(Number.isFinite)) {
      throw new Error("USE MY LOCATION did not provide a valid live destination: " + JSON.stringify(destination));
    }
    report.checks.useCurrentLocation = { pass: true, destination };
    const navigationSeries = [];
    for (let seriesIndex = 0; seriesIndex < 3; seriesIndex++) {
      const initial = await goToStatusLocator.innerText();
      await page.locator("#kr-surveyor-go-to").click();
      await page.waitForFunction((previous) => {
        const node = document.querySelector("#kr-surveyor-go-to-status");
        return !!node && node.textContent !== previous;
      }, initial, { timeout: 8000 }).catch(() => {});
      await page.waitForFunction(() => {
        const node = document.querySelector("#kr-surveyor-go-to-status");
        return !!node && /ARRIVED|GO TO FAILED/.test(node.textContent || "");
      }, undefined, { timeout: NAVIGATION_TIMEOUT_MS }).catch(() => {});
      const status = await goToStatusLocator.innerText();
      const diagnostic = await page.evaluate(() => ({
        visibilityState: document.visibilityState,
        rafTicks: window.__surveyorAcceptanceRafTicks || 0,
        cameraNavigation: window.KeplerReach && window.KeplerReach.cameraNavigation && typeof window.KeplerReach.cameraNavigation.snapshot === "function"
          ? window.KeplerReach.cameraNavigation.snapshot() : null,
        performanceNow: performance.now()
      }));
      navigationSeries.push({ series: seriesIndex + 1, pass: status.includes("ARRIVED"), status, diagnostic });
      if (!status.includes("ARRIVED")) {
        report.checks.coordinateNavigationSeries = { pass: false, attempts: navigationSeries };
        throw new Error("Coordinate navigation series " + (seriesIndex + 1) + " failed: " + status + "; diagnostics=" + JSON.stringify(diagnostic));
      }
    }
    report.checks.coordinateNavigationSeries = { pass: true, attempts: navigationSeries };
    report.checks.coordinateGoTo = { pass: true, destination, status: navigationSeries[2].status };
    report.checks.nearbyEntityDiscovery = { pass: true, status: await page.locator("#kr-surveyor-nearby-status").innerText(), count: await page.locator("#kr-surveyor-nearby button").count() };
    await page.locator("#kr-surveyor-identify").click();
    const canvas = page.locator("canvas").first();
    const canvasBox = await canvas.boundingBox();
    if (!canvasBox) throw new Error("Game canvas is not visible.");
    await page.mouse.click(canvasBox.x + canvasBox.width / 2, canvasBox.y + canvasBox.height / 2);
    await page.waitForFunction(() => {
      const status = document.querySelector("#kr-surveyor-identify-status");
      const value = status && status.textContent || "";
      return value.includes("NO PICKABLE OBJECT") || value.includes("ID: ");
    }, undefined, { timeout: 10000 });
    report.checks.identifyClick = { pass: true, status: await page.locator("#kr-surveyor-identify-status").innerText() };
    const m7Fixture = await page.evaluate(async () => {
      const api = window.KeplerReach;
      const ports = api.world.features.runtimePorts();
      const THREE = ports.THREE;
      const playerEntity = api.world.get("player");
      // One World intentionally returns an immutable entity snapshot, not its
      // private Object3D. Resolve the scene object by the snapshot UUID when
      // available; otherwise use the snapshot's authoritative world transform.
      const playerObject = playerEntity && playerEntity.objectUuid
        ? ports.scene.getObjectByProperty("uuid", playerEntity.objectUuid)
        : null;
      let anchor = null;
      if (playerObject && playerObject.isObject3D === true) {
        playerObject.updateWorldMatrix(true, false);
        anchor = playerObject.getWorldPosition(new THREE.Vector3());
      } else {
        const position = playerEntity && playerEntity.transform && playerEntity.transform.position;
        if (Array.isArray(position) && position.length === 3 && position.every(Number.isFinite)) {
          anchor = new THREE.Vector3(position[0], position[1], position[2]);
        }
      }
      if (!anchor) throw new Error("Could not resolve the live player world position from the One World entity snapshot.");
      const token = "m7-surveyor-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
      const identityStorageKey = token + ":identities";
      const journalStorageKey = token + ":journal";
      const identityAdapter = api.world.identity.create({ storage: window.localStorage, storageKey: identityStorageKey });
      const baseline = { world: api.world.size, diagnostics: ports.diagnostics() };
      const bodySpec = { bodyId: "haven", kind: "body", authoredKey: token + ":body", template: "m7-surveyor" };
      const bodyId = await identityAdapter.deterministicId(bodySpec);
      const featureSpec = { bodyId: "haven", kind: "platform", authoredKey: token + ":platform", template: "m7-surveyor", parentId: bodyId };
      const featureId = await identityAdapter.deterministicId(featureSpec);
      const definition = (id, name, kind, parentId, positionM) => ({
        schema: "kepler-world-feature/1", id, name, kind, version: 1, parentId,
        bodyId: "haven", coordinateFrame: "body-local", units: "m",
        transform: { frame: "body-local", positionM, rotationQuaternion: [0, 0, 0, 1], scale: [1, 1, 1] },
        bounds: { frame: "body-local", aabb: { min: [-2, -0.2, -2], max: [2, 0.2, 2] } },
        physical: { collision: [], support: [], navigation: [], interactions: [] },
        lifecycle: { state: "defined", removalPolicy: "reject-if-children" }
      });
      const bodyDefinition = definition(bodyId, "M7 Surveyor Fixture Body Root", "body", null, [0, 0, 0]);
      const featureDefinition = definition(featureId, "M7 Surveyor Probe", "platform", bodyId, [4, 0, 0]);
      const bodyRoot = new THREE.Group();
      bodyRoot.name = bodyId;
      bodyRoot.position.copy(anchor);
      ports.scene.add(bodyRoot);
      await identityAdapter.register({ spec: bodySpec, object: bodyRoot, definition: bodyDefinition, name: bodyDefinition.name });
      const featureRoot = new THREE.Group();
      featureRoot.name = featureId;
      featureRoot.position.set(4, 0, 0);
      bodyRoot.add(featureRoot);
      const bridge = window.__M7CreateWorldFeatureRuntimeBridge(ports);
      const resources = window.__M7CreateWorldFeatureRuntimeResources({
        ...ports,
        world: { remove: ports.removeWorldEntity },
        physics: bridge.physics,
        colliders: bridge.colliders,
        navigation: bridge.navigation,
        interactions: bridge.interactions,
        createRenderObject() { return new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, 4), new THREE.MeshBasicMaterial()); },
        createCollider() { return new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, 4), new THREE.MeshBasicMaterial()); },
        createSupportSurface() { return new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); }
      });
      const identity = {
        world: { remove: api.world.remove },
        registerFeature({ definition, object }) {
          if (definition.id !== featureId) throw new Error("Unexpected M7 fixture identity.");
          return identityAdapter.register({ spec: featureSpec, object, definition, name: definition.name });
        },
        lookup(id) { return identityAdapter.lookup(id); },
        getReservation(id) { return identityAdapter.getReservation(id); },
        rollbackRegistration(id) { return identityAdapter.remove(id); },
        markRetired(id) { return identityAdapter.retire(id); },
        list() { return identityAdapter.list(); }
      };
      const journal = window.__M7CreateWorldFeatureLifecycleJournal({ storage: window.localStorage, storageKey: journalStorageKey });
      const lifecycle = window.__M7CreateWorldFeatureLifecycle({ identity, resources, journal });
      const constructed = await lifecycle.construct({
        definition: featureDefinition, object: featureRoot,
        metadata: { actionSpec: { description: "Disposable M7 Surveyor evidence probe", params: {}, run(params) { return { inspected: true, command: params.command || "inspect" }; } } }
      });
      if (constructed.state !== "active" || !api.world.get(featureId)) throw new Error("M7 Surveyor fixture did not become an active One World feature.");
      window.__M7SurveyorFixture = { token, bodyId, featureId, bodyRoot, featureRoot, identityAdapter, lifecycle, identityStorageKey, journalStorageKey, baseline };
      return { pass: true, featureId, bodyId, name: featureDefinition.name, worldBaseline: baseline.world, colliderBaseline: baseline.diagnostics.colliderCount, supportBaseline: baseline.diagnostics.supportCount };
    });
    report.checks.m7DisposableFixtureCreated = m7Fixture;
    const nearbyButtonsAfterIdentify = page.locator("#kr-surveyor-nearby button");
    const nearbyCountAfterIdentify = await nearbyButtonsAfterIdentify.count();
    if (nearbyCountAfterIdentify < 1) throw new Error("No registered nearby objects were available to select at the inspection coordinate.");
    await nearbyButtonsAfterIdentify.first().click();
    const m7ProbeButton = page.locator("#kr-surveyor-nearby button").filter({ hasText: "M7 Surveyor Probe" });
    await page.waitForFunction(() => Array.from(document.querySelectorAll("#kr-surveyor-nearby button")).some(button => button.textContent.includes("M7 Surveyor Probe")), undefined, { timeout: 10000 });
    if (await m7ProbeButton.count() !== 1) throw new Error("The exact disposable M7 feature was not discoverable in Surveyor's nearby registered-object list.");
    await m7ProbeButton.click();
    await page.waitForFunction(expected => (document.querySelector("#kr-surveyor-identify-status")?.textContent || "").includes("ID: " + expected), m7Fixture.featureId, { timeout: 5000 });
    const m7SelectionStatus = await page.locator("#kr-surveyor-identify-status").innerText();
    if (!m7SelectionStatus.includes(m7Fixture.featureId) || !m7SelectionStatus.includes("M7 Surveyor Probe")) throw new Error("Surveyor did not select the exact M7 fixture identity: " + m7SelectionStatus);
    report.checks.m7FixtureSelected = { pass: true, featureId: m7Fixture.featureId, status: m7SelectionStatus };
    await page.waitForFunction(() => (document.querySelector("#kr-surveyor-identify-status")?.textContent || "").includes("NEARBY REGISTERED ENTITY"), undefined, { timeout: 5000 });
    const nearbySelectionStatus = await page.locator("#kr-surveyor-identify-status").innerText();
    if (!nearbySelectionStatus.includes("\nIDENTITY:")) throw new Error("Nearby registered-object status is not formatted as multiline text.");
    report.checks.nearbyObjectSelection = { pass: true, status: nearbySelectionStatus };
    await page.locator("#kr-surveyor-measure").click();
    await page.waitForFunction(() => document.pointerLockElement === null, undefined, { timeout: 5000 });
    report.checks.pointerLockReleased = { pass: true };
    const measureX = canvasBox.x + canvasBox.width / 2, measureY = canvasBox.y + canvasBox.height / 2;
    const dispatchMeasurementPoint = async (x,y) => page.evaluate(({x,y}) => {
      const canvas=document.querySelector("canvas");
      if(!canvas)throw new Error("Surveyor canvas not found for measurement probe.");
      canvas.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,cancelable:true,clientX:x,clientY:y,pointerId:17,pointerType:"mouse",isPrimary:true,button:0,buttons:1}));
    },{x,y});
    await dispatchMeasurementPoint(measureX, measureY);
    let measurementStatusText = await page.locator("#kr-surveyor-measure-status").innerText();
    // A one-pixel offset can hit the same triangle at effectively the same
    // world point. Use progressively wider, still in-canvas offsets so the
    // acceptance test validates a meaningful physical span rather than merely
    // two distinct pointer rays.
    const measurementOffsets = [32, -32, 64, -64, 96, -96, 128, -128, 160, -160];
    for (const offset of measurementOffsets) {
      if (measurementStatusText.includes("MEASURED DISTANCE")) break;
      await dispatchMeasurementPoint(measureX + offset, measureY);
      measurementStatusText = await page.locator("#kr-surveyor-measure-status").innerText();
    }
    if (!measurementStatusText.includes("MEASURED DISTANCE")) throw new Error("Could not acquire two distinct visible measurement points: " + measurementStatusText);
    report.checks.twoPointMeasurement = { pass: true, status: measurementStatusText };
    await page.locator("#kr-surveyor-latitude").fill(String(destination.latitudeDegrees));
    await page.locator("#kr-surveyor-longitude").fill(String(destination.longitudeDegrees));
    await page.locator("#kr-surveyor-altitude").fill(String(destination.altitudeM));
    const correctedInputsStatus = await page.locator("#kr-surveyor-go-to-status").innerText();
    report.checks.validationRecovery = { pass: !correctedInputsStatus.includes("GO TO FAILED"), status: correctedInputsStatus };
    if (!report.checks.validationRecovery.pass) throw new Error("Coordinate validation error did not clear after correcting the inputs: " + correctedInputsStatus);
    await page.locator("#kr-surveyor-go-to").click();
    try {
      // Require the new request to enter its navigating state first. The terminal
      // ARRIVED text can legitimately be identical to the previous successful run.
      await page.waitForFunction(() => {
        const value = document.querySelector("#kr-surveyor-go-to-status")?.textContent || "";
        return value.startsWith("Navigating inspection camera to ");
      }, undefined, { timeout: 8000 });
      await page.waitForFunction(() => {
        const value = document.querySelector("#kr-surveyor-go-to-status")?.textContent || "";
        return /^(ARRIVED|GO TO FAILED):?/.test(value);
      }, undefined, { timeout: RECOVERY_NAVIGATION_TIMEOUT_MS });
    } catch (error) {
      const recoveryDiagnostic = await page.evaluate(() => ({
        status: document.querySelector("#kr-surveyor-go-to-status")?.textContent || null,
        visibilityState: document.visibilityState,
        rafTicks: window.__surveyorAcceptanceRafTicks || 0,
        cameraNavigation: window.KeplerReach?.cameraNavigation && typeof window.KeplerReach.cameraNavigation.snapshot === "function"
          ? window.KeplerReach.cameraNavigation.snapshot() : null,
        performanceNow: performance.now()
      }));
      report.checks.navigationAfterValidationRecovery = { pass: false, diagnostic: recoveryDiagnostic };
      throw new Error("Navigation recovery did not reach ARRIVED/GO TO FAILED within " + RECOVERY_NAVIGATION_TIMEOUT_MS + " ms: " + JSON.stringify(recoveryDiagnostic) + "; " + String(error && error.message || error));
    }
    const recoveryFinal = await page.locator("#kr-surveyor-go-to-status").innerText();
    if (!recoveryFinal.includes("ARRIVED")) throw new Error("Navigation did not recover after correcting coordinate inputs: " + recoveryFinal);
    report.checks.navigationAfterValidationRecovery = { pass: true, status: recoveryFinal };
    const acceptanceNote = "Automated browser acceptance: three coordinate navigation passes, identification and non-zero two-point measurement checked.";
    await page.locator("#kr-surveyor-notes").fill(acceptanceNote);
    await toggle.click();
    await page.waitForFunction(() => {
      const panel = document.querySelector("#kr-world-info");
      const button = document.querySelector('button[aria-label="Open SpaceTool navigation and spatial inspection"]');
      return !!panel && panel.style.display === "none" && !!button && button.getAttribute("aria-expanded") === "false";
    }, undefined, { timeout: 10000 });
    // The panel overlays the top-right toolbar in some viewport/render states.
    // Reopen through the same DOM click handler rather than relying on a
    // pointer hit-test against a potentially occluded toolbar button.
    await toggle.evaluate(button => button.click());
    await page.waitForFunction(() => {
      const panel = document.querySelector("#kr-world-info");
      const button = document.querySelector('button[aria-label="Open SpaceTool navigation and spatial inspection"]');
      return !!panel && panel.style.display === "block" && !!button && button.getAttribute("aria-expanded") === "true";
    }, undefined, { timeout: 10000 });
    if (await page.locator("#kr-surveyor-notes").inputValue() !== acceptanceNote) throw new Error("Field notes did not persist after closing and reopening Surveyor.");
    report.checks.notesPersistedAfterPanelToggle = { pass: true, reopenMethod: "same DOM click handler; pointer hit-test bypassed after close" };
    const downloadPromise = page.waitForEvent("download", { timeout: 15000 });
    await page.locator("#kr-surveyor-export").click();
    const download = await downloadPromise;
    const jsonPath = path.join(OUT, "survey-export.json");
    await download.saveAs(jsonPath);
    const exported = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    if (exported.schema !== "kepler-haven-survey-record/4") throw new Error("Unexpected survey export schema.");
    if (!exported.featureIdentity || exported.featureIdentity.id !== "kepler.feature.haven-surveyor" || exported.featureIdentity.type !== "world-inspection-tool") throw new Error("Survey export is missing stable Surveyor feature identity.");
    if (!exported.coordinateFrame || exported.coordinateFrame.schema !== "kepler-coordinate-frame/1" || !exported.coordinateFrame.geographic || exported.coordinateFrame.geographic.latitudeType !== "geocentric" || exported.coordinateFrame.geographic.longitudeConvention !== "east-positive" || exported.coordinateFrame.geographic.altitudeReference !== "deterministic-terrain" || exported.coordinateFrame.bodyLocal.frame !== "rotating-body-local" || exported.coordinateFrame.world.frame !== "runtime-world") throw new Error("Survey export is missing explicit coordinate-frame metadata.");
    if (exported.notes !== acceptanceNote) throw new Error("Survey notes did not survive export.");
    if (!exported.playerLocation || !Object.prototype.hasOwnProperty.call(exported, "selectedObject")) throw new Error("Survey export is missing expected fields.");
    if (!exported.coverage || !exported.coverage.bodyAssignment || !exported.coverage.identityConfidence) throw new Error("Survey export is missing accuracy/coverage declarations.");
    if (!Array.isArray(exported.nearbyEntities) || exported.nearbyEntities.length < 1) throw new Error("Survey export is missing nearby registered-object evidence.");
    if (!exported.selectedObject || !exported.selectedObject.stableId || exported.selectedObject.identityResolution !== "nearby-registered-entity") throw new Error("Survey export did not preserve the selected nearby registered object identity.");
    if (!Array.isArray(exported.measurements) || exported.measurements.length !== 1 || !Number.isFinite(exported.measurements[0].distanceM)) throw new Error("Survey export is missing the measured two-point distance.");
    if (exported.measurements[0].distanceM <= 0.01) throw new Error("Two-point measurement did not produce a meaningful non-zero distance.");
    const measurement = exported.measurements[0];
    if (!measurement.pointA.normalizedScreenPoint || !measurement.pointB.normalizedScreenPoint || measurement.pointA.normalizedScreenPoint.every((value,index)=>Math.abs(value-measurement.pointB.normalizedScreenPoint[index])<1e-6)) throw new Error("The two measurement anchors did not use distinct canvas pointer coordinates.");
    if (!measurement.pointA.rayDirection || !measurement.pointB.rayDirection || measurement.pointA.rayDirection.every((value,index)=>Math.abs(value-measurement.pointB.rayDirection[index])<1e-6)) throw new Error("The two measurement rays were identical.");
    if (measurement.pointA.pointerLocked || measurement.pointB.pointerLocked) throw new Error("Pointer lock was active during Surveyor measurement.");
    if (!exported.inspectionTarget || !exported.cameraPose) throw new Error("Survey export is missing target coordinates or camera pose.");
    if (exported.inspectionTarget.body !== destination.body || exported.inspectionTarget.latitudeDegrees !== destination.latitudeDegrees || exported.inspectionTarget.longitudeDegrees !== destination.longitudeDegrees || exported.inspectionTarget.altitudeM !== destination.altitudeM) throw new Error("Inspection target coordinates do not match the live USE MY LOCATION inputs: " + JSON.stringify({ expected: destination, actual: exported.inspectionTarget }));
    if (exported.selectedObject && (!exported.selectedObject.identityResolution || !Object.prototype.hasOwnProperty.call(exported.selectedObject, "identityConfidence"))) throw new Error("Selected object export is missing identity resolution/confidence.");
    if (!exported.selectedObject || exported.selectedObject.stableId !== m7Fixture.featureId) throw new Error("Surveyor export does not reference the exact disposable M7 feature: " + JSON.stringify(exported.selectedObject));
    if (exported.selectedObject.identityStatus !== "registered-world-entity" || exported.selectedObject.identityConfidence !== "high") throw new Error("M7 feature export lacks high-confidence registered identity evidence.");
    report.checks.m7FixtureSurveyExport = { pass: true, featureId: exported.selectedObject.stableId, identityResolution: exported.selectedObject.identityResolution, identityConfidence: exported.selectedObject.identityConfidence, bodyId: exported.coordinateFrame.bodyId, measurements: exported.measurements.length, notesPreserved: exported.notes === acceptanceNote };
    const m7Cleanup = await page.evaluate(async () => {
      const fixture = window.__M7SurveyorFixture;
      if (!fixture) throw new Error("Disposable M7 Surveyor fixture handle was lost before cleanup.");
      const retired = await fixture.lifecycle.retire(fixture.featureId);
      const bodyRetired = await fixture.identityAdapter.retire(fixture.bodyId);
      if (fixture.featureRoot.parent) fixture.featureRoot.parent.remove(fixture.featureRoot);
      if (fixture.bodyRoot.parent) fixture.bodyRoot.parent.remove(fixture.bodyRoot);
      window.localStorage.removeItem(fixture.identityStorageKey);
      window.localStorage.removeItem(fixture.journalStorageKey);
      const api = window.KeplerReach;
      const diagnostics = api.world.features.runtimePorts().diagnostics();
      const pass = retired.state === "retired" && bodyRetired.status === "retired" &&
        !api.world.get(fixture.featureId) && !api.world.get(fixture.bodyId) &&
        api.world.size === fixture.baseline.world &&
        diagnostics.colliderCount === fixture.baseline.diagnostics.colliderCount &&
        diagnostics.supportCount === fixture.baseline.diagnostics.supportCount;
      delete window.__M7SurveyorFixture;
      return { pass, featureId: fixture.featureId, featureState: retired.state, bodyState: bodyRetired.status, worldBaseline: fixture.baseline.world, worldAfter: api.world.size, colliderBaseline: fixture.baseline.diagnostics.colliderCount, colliderAfter: diagnostics.colliderCount, supportBaseline: fixture.baseline.diagnostics.supportCount, supportAfter: diagnostics.supportCount };
    });
    if (!m7Cleanup.pass) throw new Error("M7 Surveyor fixture did not retire and restore runtime baselines: " + JSON.stringify(m7Cleanup));
    report.checks.m7FixtureRetiredAfterExport = m7Cleanup;
    report.checks.jsonExport = { pass: true, schema: exported.schema, featureIdentity: exported.featureIdentity, coordinateFrame: exported.coordinateFrame, hasPlayerLocation: true, hasSelectedObjectField: true, notesPreserved: true, accuracyMetadata: true, measurements: exported.measurements.length, targetCoordinates: true, cameraPose: true, selectedIdentityResolution: exported.selectedObject && exported.selectedObject.identityResolution || null, selectedStableId: exported.selectedObject && exported.selectedObject.stableId || null, nearbyEntities: exported.nearbyEntities.length, bytes: fs.statSync(jsonPath).size };
    page.once("dialog", dialog => dialog.accept());
    await page.locator("#kr-surveyor-reset").click();
    await page.waitForFunction(() => {
      const notes = document.querySelector("#kr-surveyor-notes");
      const identify = document.querySelector("#kr-surveyor-identify-status");
      const measure = document.querySelector("#kr-surveyor-measure-status");
      const nearby = document.querySelector("#kr-surveyor-nearby");
      return !!notes && notes.value === "" && !!identify && identify.textContent.includes("Inspection reset")
        && !!measure && measure.textContent.includes("Inspection reset") && !!nearby && nearby.children.length === 0;
    }, undefined, { timeout: 10000 });
    const resetStorage = await page.evaluate(() => localStorage.getItem("kr-surveyor-field-notes-v1"));
    if (resetStorage !== null) throw new Error("Reset did not clear the browser-persisted field notes.");
    const resetDownloadPromise = page.waitForEvent("download", { timeout: 15000 });
    await page.locator("#kr-surveyor-export").click();
    const resetDownload = await resetDownloadPromise;
    const resetJsonPath = path.join(OUT, "survey-export-after-reset.json");
    await resetDownload.saveAs(resetJsonPath);
    const resetExport = JSON.parse(fs.readFileSync(resetJsonPath, "utf8"));
    if (resetExport.selectedObject !== null || resetExport.measurements.length !== 0 || resetExport.nearbyEntities.length !== 0 || resetExport.notes !== "") {
      throw new Error("Reset export still contains working inspection data: " + JSON.stringify({ selectedObject: resetExport.selectedObject, measurements: resetExport.measurements.length, nearbyEntities: resetExport.nearbyEntities.length, notes: resetExport.notes }));
    }
    report.checks.resetInspection = { pass: true, notesCleared: true, localStorageCleared: true, selectionAndNearbyCleared: true, measurementsCleared: true, resetExportVerified: true, previousExportPreserved: fs.existsSync(jsonPath) };
    // Reproducible frame-pacing comparison: same live page, viewport and scene;
    // compare the Surveyor panel collapsed vs expanded in alternating rounds.
    const performanceSamples = { durationMs: 2500, rounds: 3, panelCollapsedFps: [], panelExpandedFps: [] };
    const measureFramePacing = async () => page.evaluate(async durationMs => {
      let frames = 0, start = performance.now(), end = start;
      await new Promise(resolve => {
        const tick = now => {
          frames++;
          end = now;
          if (now - start >= durationMs) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      return { durationMs: end - start, frames, fps: frames / ((end - start) / 1000) };
    }, performanceSamples.durationMs);
    const toggleSurveyorPanel = page.locator(toggleSelector);
    for (let round = 0; round < performanceSamples.rounds; round++) {
      await toggleSurveyorPanel.click(); // collapsed = Surveyor UI off
      performanceSamples.panelCollapsedFps.push(await measureFramePacing());
      await toggleSurveyorPanel.click(); // expanded = Surveyor UI on
      performanceSamples.panelExpandedFps.push(await measureFramePacing());
    }
    const median = values => {
      const sorted = values.slice().sort((a,b) => a-b);
      return sorted[Math.floor(sorted.length / 2)];
    };
    const collapsedMedianFps = median(performanceSamples.panelCollapsedFps.map(sample => sample.fps));
    const expandedMedianFps = median(performanceSamples.panelExpandedFps.map(sample => sample.fps));
    performanceSamples.summary = {
      collapsedMedianFps,
      expandedMedianFps,
      frameRateDeltaPercent: collapsedMedianFps > 0 ? Number(((expandedMedianFps - collapsedMedianFps) / collapsedMedianFps * 100).toFixed(2)) : null,
      interpretation: "same-session requestAnimationFrame pacing proxy; not a direct CPU, GPU, memory or input-latency measurement"
    };
    if (![collapsedMedianFps, expandedMedianFps].every(Number.isFinite) || collapsedMedianFps <= 0 || expandedMedianFps <= 0) {
      throw new Error("Surveyor performance comparison did not produce valid frame-pacing samples: " + JSON.stringify(performanceSamples));
    }
    report.checks.performanceComparison = { pass: true, ...performanceSamples };
    const spatialInventoryJson = await page.evaluate(() => {
      const api = window.KeplerReach && window.KeplerReach.spatialInspection;
      if (!api || typeof api.exportJSON !== "function") throw new Error("Current runtime spatialInspection.exportJSON() is unavailable.");
      return api.exportJSON();
    });
    const spatialInventoryPath = path.join(OUT, "haven-spatial-inspection.json");
    fs.writeFileSync(spatialInventoryPath, spatialInventoryJson);
    const spatialInventory = JSON.parse(fs.readFileSync(spatialInventoryPath, "utf8"));
    if (spatialInventory.schema !== "kepler-spatial-inspection/2") throw new Error("Unexpected live spatial inventory schema: " + spatialInventory.schema);
    if (!spatialInventory.counts || !spatialInventory.inventoryReconciliation || !spatialInventory.meshInventory) throw new Error("Live spatial inventory is missing count reconciliation or scene-mesh inventory.");
    if (spatialInventory.inventoryReconciliation.accountingComplete !== true) throw new Error("Live spatial inventory candidate accounting is incomplete: " + JSON.stringify(spatialInventory.inventoryReconciliation));
    if (spatialInventory.inventoryReconciliation.totalInspectedEntries !== spatialInventory.counts.inspected || spatialInventory.objects.length !== spatialInventory.counts.inspected) throw new Error("Live spatial inventory count totals do not reconcile.");
    report.checks.liveSpatialInventory = {
      pass: true,
      schema: spatialInventory.schema,
      generatedAt: spatialInventory.generatedAt || null,
      counts: spatialInventory.counts,
      inventoryReconciliation: spatialInventory.inventoryReconciliation,
      meshTotals: spatialInventory.meshInventory.totals,
      meshInventoryTruncated: spatialInventory.meshInventory.truncated,
      file: "haven-spatial-inspection.json",
      bytes: fs.statSync(spatialInventoryPath).size
    };
    try {
      await page.screenshot({ path: path.join(OUT, "surveyor-panel.png"), fullPage: false, animations: "allow", timeout: 120000 });
      report.screenshotEvidence = { captured: true, path: "surveyor-panel.png" };
    } catch (error) {
      // Screenshot is supplemental evidence. A slow WebGL renderer must not
      // turn successful navigation, selection and export checks into a failure.
      report.screenshotEvidence = { captured: false, warning: String(error && error.message || error).slice(0, 500) };
    }
    report.pageErrors = report.pageErrors.slice(0, 20);
    report.checks.noUncaughtPageErrors = {
      pass: report.pageErrors.length === 0,
      count: report.pageErrors.length,
      errors: report.pageErrors
    };
    if (report.pageErrors.length) {
      throw new Error("Browser acceptance observed uncaught page errors: " + JSON.stringify(report.checks.noUncaughtPageErrors));
    }
    report.finishedAt = new Date().toISOString();
    report.status = "PASS";
    fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2) + "\n");
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } catch (error) {
    report.status = "FAIL";
    report.error = String(error && error.stack || error).slice(0, 5000);
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2) + "\n");
    throw error;
  } finally {
    if (context) await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}
main().catch(error => { process.stderr.write("Surveyor browser acceptance failed: " + String(error && error.stack || error) + "\n"); process.exitCode = 1; });
