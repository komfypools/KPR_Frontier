"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { loadPlan } = require("../tools/spacetool/viewpoint-coverage.cjs");
const { fingerprintPlan, RUNTIME_RELEASE, PRESET_SCHEMA } = require("../tools/spacetool/camera-presets.cjs");
const { createAdapter } = require("../tools/spacetool/playwright-bridge-adapter.cjs");

const ROOT = path.resolve(__dirname, "..");
const targetUrl = "https://cytu.be/r/Kepler-Frontier";

function mockPlaywright(snapshot) {
  const state = { launched: false, contextClosed: false, browserClosed: false, navigated: false, expectedRuntime: null };
  const page = {
    on() {},
    async goto(url) { state.navigated = url; return { status: () => 200 }; },
    async waitForFunction(_predicate, expectedRuntime) { state.expectedRuntime = expectedRuntime; },
    url() { return targetUrl; },
    viewportSize() { return { width: 1440, height: 1000 }; },
    async evaluate(fn, arg) {
      const source = String(fn);
      if (source.includes("api.navigate({ ...pose, durationMs, easing: \"smooth\" })")) return { ok: true, status: "COMPLETE", navigationId: "mock-nav" };
      if (source.includes("cameraNavigation.snapshot")) return snapshot;
      if (source.includes("cameraNavigation.verifyFraming")) return { ok: true, status: "PASS", occlusionChecked: false, points: [{ inFrustum: true }] };
      if (source.includes("spatialInspection.inspect")) return { schema: "kepler-spatial-inspection/2", status: "OK", viewpoint: { available: true, positionM: snapshot.positionM, quaternion: snapshot.quaternion }, findings: [], counts: { inspected: 1 } };
      return true;
    },
    async screenshot() { return Buffer.from("campaign screenshot"); }
  };
  const context = {
    async newPage() { return page; },
    async close() { state.contextClosed = true; }
  };
  const browser = {
    async newContext() { return context; },
    async close() { state.browserClosed = true; }
  };
  return {
    state,
    playwright: {
      chromium: {
        async launch() { state.launched = true; return browser; }
      }
    }
  };
}

test("Playwright adapter validates calibration, navigates, checks framing and closes one browser session", async t => {
  const plan = loadPlan();
  const temp = fs.mkdtempSync(path.join(ROOT, ".tmp-spacetool-adapter-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const prior = process.env.SPACETOOL_CAMERA_PRESETS;
  const priorHeadless = process.env.SPACETOOL_HEADLESS;
  const priorStorage = process.env.SPACETOOL_STORAGE_STATE_PATH;
  t.after(() => {
    if (prior === undefined) delete process.env.SPACETOOL_CAMERA_PRESETS; else process.env.SPACETOOL_CAMERA_PRESETS = prior;
    if (priorHeadless === undefined) delete process.env.SPACETOOL_HEADLESS; else process.env.SPACETOOL_HEADLESS = priorHeadless;
    if (priorStorage === undefined) delete process.env.SPACETOOL_STORAGE_STATE_PATH; else process.env.SPACETOOL_STORAGE_STATE_PATH = priorStorage;
  });
  delete process.env.SPACETOOL_STORAGE_STATE_PATH;
  process.env.SPACETOOL_HEADLESS = "true";

  const snapshot = {
    schema: "kepler-camera-pose/1",
    positionM: [0, 0, 10],
    targetM: [0, 0, 0],
    upM: [0, 1, 0],
    forwardM: [0, 0, -1],
    quaternion: [0, 0, 0, 1],
    mode: "ship",
    navigating: false,
    held: true
  };
  const viewpoints = [];
  for (const viewpoint of plan.viewpoints.slice().sort((a,b)=>a.sequence-b.sequence)) {
    const name = String(viewpoint.sequence).padStart(2, "0") + "-" + viewpoint.id + ".png";
    const file = path.join(temp, name);
    const bytes = Buffer.from("calibration-" + viewpoint.id);
    fs.writeFileSync(file, bytes);
    viewpoints.push({
      id: viewpoint.id,
      pose: { positionM: snapshot.positionM, targetM: snapshot.targetM, upM: snapshot.upM, quaternion: snapshot.quaternion },
      framing: { operatorApproved: true, approvalNote: "Operator approved the visible scene framing.", landmarks: [{ label: "focus", positionM: snapshot.targetM }] },
      evidence: {
        screenshotPath: path.relative(ROOT, file).split(path.sep).join("/"),
        screenshotSha256: crypto.createHash("sha256").update(bytes).digest("hex")
      }
    });
  }
  const calibrationPath = path.join(temp, "camera-presets.json");
  fs.writeFileSync(calibrationPath, JSON.stringify({
    schema: PRESET_SCHEMA, runtimeRelease: RUNTIME_RELEASE, targetUrl,
    planSha256: fingerprintPlan(plan), viewpoints
  }));
  process.env.SPACETOOL_CAMERA_PRESETS = path.relative(ROOT, calibrationPath);
  const mock = mockPlaywright(snapshot);
  const adapter = createAdapter({ playwright: mock.playwright });
  const session = await adapter.connect({ targetUrl, campaignId: "adapter-test", plan });
  assert.equal(mock.state.launched, true);
  assert.equal(mock.state.navigated, targetUrl);
  assert.equal(mock.state.expectedRuntime, "0.6.179");
  assert.equal(session.browserMode, "Chromium headless (SwiftShader requested)");

  const navigation = await adapter.navigateToViewpoint(plan.viewpoints[0], { session, campaignId: "adapter-test" });
  assert.equal(navigation.status, "PASS");
  assert.equal(navigation.framingVerified, true);
  assert.equal(navigation.framing.projection.occlusionChecked, false);

  const report = await adapter.inspect({ session });
  assert.equal(report.schema, "kepler-spatial-inspection/2");
  const screenshot = await adapter.screenshot({ session });
  assert.ok(Buffer.isBuffer(screenshot));
  await adapter.close({ session });
  assert.equal(mock.state.contextClosed, true);
  assert.equal(mock.state.browserClosed, true);
});
