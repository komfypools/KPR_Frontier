"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {
  RUNTIME_RELEASE, loadCalibration, poseDifference
} = require("./camera-presets.cjs");
const { validateTargetUrl, acceptCyTubeScriptPermission, screenshotTimeoutMs } = require("./capture-runner.cjs");

const ROOT = path.resolve(__dirname, "../..");

function envNumber(name, fallback, min, max) {
  const value = process.env[name] === undefined ? fallback : Number(process.env[name]);
  if (!Number.isFinite(value) || value < min || value > max) throw new Error(name + " must be between " + min + " and " + max + ".");
  return value;
}

function storageStateFromEnvironment() {
  const file = process.env.SPACETOOL_STORAGE_STATE_PATH;
  if (!file) return undefined;
  if (!path.isAbsolute(file)) throw new Error("SPACETOOL_STORAGE_STATE_PATH must be an absolute path.");
  const state = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!state || typeof state !== "object" || !Array.isArray(state.cookies) || !Array.isArray(state.origins)) {
    throw new Error("Playwright storage state file has an invalid shape.");
  }
  return state;
}

function createAdapter(options = {}) {
  const requireCalibration = options.requireCalibration !== false;

  async function connect({ targetUrl, campaignId, plan }) {
    const validatedUrl = validateTargetUrl(targetUrl);
    let playwright = options.playwright;
    if (!playwright) {
      try { playwright = require("playwright"); }
      catch (_) { throw new Error("Playwright is not installed. Run npm install --no-save playwright && npx playwright install chromium."); }
    }
    const headless = String(process.env.SPACETOOL_HEADLESS || "false").toLowerCase() === "true";
    const timeoutMs = envNumber("SPACETOOL_WAIT_TIMEOUT_MS", 180000, 15000, 600000);
    const storageState = storageStateFromEnvironment();
    const browser = await playwright.chromium.launch({
      headless,
      args: ["--no-sandbox", "--disable-dev-shm-usage", ...(headless ? ["--use-gl=angle", "--use-angle=swiftshader"] : [])]
    });
    let context;
    try {
      context = await browser.newContext({
        ...(storageState ? { storageState } : {}),
        acceptDownloads: false,
        viewport: { width: 1440, height: 1000 }
      });
      const page = await context.newPage();
      const pageErrors = [];
      page.on("pageerror", error => pageErrors.push(String(error && error.message || error).slice(0, 300)));
      const response = await page.goto(validatedUrl, { waitUntil: "domcontentloaded", timeout: timeoutMs });
      if (response && response.status() >= 400) throw new Error("CyTube returned HTTP " + response.status() + ".");
      // Reuse the narrowly scoped, previously operator-authorized CyTube room-script
      // permission handler. It only accepts the exact prompt and remembers the choice.
      const permission = await acceptCyTubeScriptPermission(page);
      if (!headless) {
        process.stderr.write("[SpaceTool] Browser opened. If CyTube asks permission to run the room's game script, approve it in that browser window. This adapter does not auto-accept script permissions.\n");
      }
      await page.waitForFunction(expected => {
        const api = window.KeplerReach;
        return !!(api && api.version === expected && api.cameraNavigation
          && typeof api.cameraNavigation.navigate === "function"
          && api.spatialInspection && typeof api.spatialInspection.inspect === "function");
      }, RUNTIME_RELEASE, { timeout: timeoutMs });
      const landed = new URL(page.url());
      const requested = new URL(validatedUrl);
      if (landed.origin !== requested.origin || landed.pathname.replace(/\/$/, "") !== requested.pathname.replace(/\/$/, "")) {
        throw new Error("Browser did not remain in the requested CyTube room. Check authentication and room access.");
      }
      const session = {
        browser, context, page, targetUrl: validatedUrl, campaignId,
        browserMode: headless ? "Chromium headless (SwiftShader requested)" : "Chromium headed",
        permission,
        pageErrors
      };
      if (requireCalibration) {
        const calibrationPath = process.env.SPACETOOL_CAMERA_PRESETS;
        if (!calibrationPath) throw new Error("Set SPACETOOL_CAMERA_PRESETS to the approved camera-presets.json created by spacetool:calibrate.");
        const absolute = path.isAbsolute(calibrationPath) ? calibrationPath : path.resolve(ROOT, calibrationPath);
        session.calibration = loadCalibration(absolute, { repositoryRoot: ROOT, plan, targetUrl: validatedUrl });
      }
      return session;
    } catch (error) {
      if (context) { try { await context.close(); } catch (_) {} }
      try { await browser.close(); } catch (_) {}
      throw error;
    }
  }

  async function navigateToViewpoint(viewpoint, { session }) {
    if (!session || !session.page || !session.calibration) throw new Error("A connected session with validated camera presets is required.");
    const preset = session.calibration.viewpoints.find(item => item.id === viewpoint.id);
    if (!preset) throw new Error("No calibrated camera preset exists for " + viewpoint.id + ".");
    const durationMs = envNumber("SPACETOOL_CAMERA_MOVE_DURATION_MS", 1400, 0, 60000);
    const navigation = await session.page.evaluate(async ({ pose, durationMs }) => {
      const api = window.KeplerReach && window.KeplerReach.cameraNavigation;
      if (!api) throw new Error("CAMERA_NAVIGATION_UNAVAILABLE");
      return await api.navigate({ ...pose, durationMs, easing: "smooth" });
    }, { pose: preset.pose, durationMs });
    if (!navigation || navigation.ok !== true || navigation.status !== "COMPLETE") {
      throw new Error("Camera navigation did not complete: " + JSON.stringify(navigation));
    }
    const measuredPose = await session.page.evaluate(() => window.KeplerReach.cameraNavigation.snapshot());
    const delta = poseDifference(measuredPose, preset.pose);
    const positionToleranceM = envNumber("SPACETOOL_CAMERA_POSITION_TOLERANCE_M", 0.15, 0.01, 5);
    const angleToleranceDeg = envNumber("SPACETOOL_CAMERA_ANGLE_TOLERANCE_DEG", 0.75, 0.05, 10);
    const projection = await session.page.evaluate(pointsM =>
      window.KeplerReach.cameraNavigation.verifyFraming({ pointsM, margin: 0.9 }),
    preset.framing.landmarks);
    const poseVerified = delta.positionM <= positionToleranceM && delta.angleDeg <= angleToleranceDeg;
    const framingVerified = preset.framing.operatorApproved === true && poseVerified && projection && projection.ok === true;
    return {
      status: framingVerified ? "PASS" : "FAIL",
      framingVerified,
      viewport: session.page.viewportSize(),
      framing: {
        operatorApproved: preset.framing.operatorApproved === true,
        approvalNote: preset.framing.approvalNote,
        projection,
        poseDelta: { positionM: Number(delta.positionM.toFixed(5)), angleDeg: Number(delta.angleDeg.toFixed(5)) },
        tolerances: { positionM: positionToleranceM, angleDeg: angleToleranceDeg }
      },
      measuredPose
    };
  }

  async function inspect({ session }) {
    return session.page.evaluate(() => {
      const api = window.KeplerReach && window.KeplerReach.spatialInspection;
      if (!api || typeof api.inspect !== "function") throw new Error("SPATIAL_INSPECTION_UNAVAILABLE");
      const report = api.inspect();
      if (report && typeof report.then === "function") throw new Error("Asynchronous spatialInspection.inspect() is unsupported.");
      return report;
    });
  }

  async function screenshot({ session }) {
    await session.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))));
    return session.page.screenshot({
      type: "png",
      fullPage: false,
      animations: "disabled",
      timeout: screenshotTimeoutMs(process.env.SPACETOOL_SCREENSHOT_TIMEOUT_MS)
    });
  }

  async function close({ session }) {
    if (!session) return;
    if (session.context) { try { await session.context.close(); } catch (_) {} }
    if (session.browser) { try { await session.browser.close(); } catch (_) {} }
  }

  return Object.freeze({ connect, navigateToViewpoint, inspect, screenshot, close });
}

module.exports = { createAdapter, storageStateFromEnvironment, envNumber };
