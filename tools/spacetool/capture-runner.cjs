#!/usr/bin/env node
"use strict";

// Opt-in Playwright capture of the actual in-page SpaceTool API.
// No login credentials are accepted on the command line or written to artifacts.
const fs = require("node:fs");
const path = require("node:path");
const { validate } = require("./report-tool.cjs");
const { preflightCapture } = require("./capture-preflight.cjs");
const { poseOf, poseDifference } = require("./viewpoint-coverage.cjs");
const MAX_CAPTURE_POSE_DRIFT_M = 0.1;
const MAX_CAPTURE_POSE_DRIFT_DEG = 0.5;
function cameraPoseStability(beforeReport, afterReport) {
  const before = poseOf(beforeReport), after = poseOf(afterReport);
  if (!before || !after) return { stable: false, status: "UNVERIFIABLE", beforeAvailable: !!before, afterAvailable: !!after };
  const delta = poseDifference(before, after);
  const stable = delta.positionM <= MAX_CAPTURE_POSE_DRIFT_M && delta.angleDeg <= MAX_CAPTURE_POSE_DRIFT_DEG;
  return { stable, status: stable ? "STABLE" : "UNSTABLE", positionDeltaM: Number(delta.positionM.toFixed(5)), orientationDeltaDeg: Number(delta.angleDeg.toFixed(5)), maximumPositionDriftM: MAX_CAPTURE_POSE_DRIFT_M, maximumOrientationDriftDeg: MAX_CAPTURE_POSE_DRIFT_DEG };
}

const ROOT = path.resolve(__dirname, "../..");
const REPORT_DIR = path.join(ROOT, "docs/reports/spatial");
const RELEASE = "0.6.176";
const VIEWPOINT_PLAN_PATH = path.join(ROOT, "docs/spacetool/guided-viewpoints-v2.json");
const CAPTURE_RUNNER = "spacetool-playwright-capture/3";

function allowedHosts(value) {
  return String(value || "cytu.be").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
}
function validateTargetUrl(value, hosts = allowedHosts(process.env.SPACETOOL_ALLOWED_HOSTS)) {
  let url;
  try { url = new URL(value); } catch (_) { throw new Error("SPACETOOL_TARGET_URL must be an absolute HTTPS URL."); }
  if (url.protocol !== "https:") throw new Error("Target URL must use HTTPS.");
  if (url.username || url.password) throw new Error("Credentials must not be embedded in the target URL.");
  if (url.port && url.port !== "443") throw new Error("Non-standard target ports are not permitted.");
  const host = url.hostname.toLowerCase();
  if (!hosts.some(allowed => host === allowed || host.endsWith("." + allowed))) {
    throw new Error("Target host is not allowed. Configure SPACETOOL_ALLOWED_HOSTS with an explicit comma-separated host allowlist.");
  }
  url.hash = "";
  return url.toString();
}
function loadGuidedViewpoint(id, planPath = VIEWPOINT_PLAN_PATH) {
  if (!id) return null;
  const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
  if (plan.schema !== "spacetool-guided-viewpoints/2" || !Array.isArray(plan.viewpoints)) throw new Error("Guided viewpoint plan has an unsupported schema.");
  const viewpoint = plan.viewpoints.find(item => item.id === id);
  if (!viewpoint) throw new Error("Unknown guided viewpoint ID: " + id);
  return { planSchema: plan.schema, planTitle: plan.title, id: viewpoint.id, name: viewpoint.name, sequence: viewpoint.sequence, purpose: viewpoint.purpose, focus: viewpoint.focus, navigation: viewpoint.navigation, evidenceChecks: viewpoint.evidenceChecks, limitations: viewpoint.limitations };
}
function screenshotTimeoutMs(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return 90000;
  return Math.max(30000, Math.min(Math.floor(parsed), 180000));
}
function reportFilename(date = new Date()) {
  const stamp = date.toISOString().replace(/[:.]/g, "-");
  return "haven-spatial-" + stamp + ".json";
}

async function acceptCyTubeScriptPermission(page) {
  // The user explicitly authorized accepting this exact CyTube third-party-script
  // prompt and enabling its per-channel remembered-choice checkbox.
  await page.waitForFunction(() => {
    const text = document.body && document.body.innerText || "";
    const api = window.KeplerReach && window.KeplerReach.spatialInspection;
    return /This channel has special features that require your permission to run/i.test(text)
      || !!(api && typeof api.inspect === "function");
  }, undefined, { timeout: 12000 }).catch(() => {});
  const result = await page.evaluate(() => {
    const text = document.body && document.body.innerText || "";
    const prompt = /This channel has special features that require your permission to run/i.test(text)
      && /third-party website/i.test(text);
    if (!prompt) return { promptDetected: false, remembered: false, clickedAllow: false };

    const visible = el => !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));
    const labels = Array.from(document.querySelectorAll("label")).filter(visible);
    const rememberLabel = labels.find(el => /Remember my choice for this channel/i.test(el.innerText || el.textContent || ""));
    let checkbox = rememberLabel && (rememberLabel.querySelector('input[type="checkbox"]')
      || (rememberLabel.htmlFor && document.getElementById(rememberLabel.htmlFor)));
    if (!checkbox) {
      const containers = Array.from(document.querySelectorAll('[role="dialog"], .modal, .modal-dialog, .modal-content')).filter(visible);
      for (const container of containers) {
        const matching = Array.from(container.querySelectorAll('input[type="checkbox"]')).find(input => {
          const label = input.id && document.querySelector('label[for="' + CSS.escape(input.id) + '"]');
          return /Remember my choice for this channel/i.test((label && label.innerText) || input.parentElement?.innerText || "");
        });
        if (matching) { checkbox = matching; break; }
      }
    }
    if (!checkbox) return { promptDetected: true, remembered: false, clickedAllow: false, error: "Remember-choice checkbox not found." };
    if (!checkbox.checked) {
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event("input", { bubbles: true }));
      checkbox.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const controls = Array.from(document.querySelectorAll('button, input[type="button"], input[type="submit"], a, [role="button"]')).filter(visible);
    const allow = controls.find(el => /^Allow$/i.test((el.innerText || el.value || el.getAttribute("aria-label") || "").trim()));
    if (!allow) return { promptDetected: true, remembered: !!checkbox.checked, clickedAllow: false, error: "Allow control not found." };
    allow.click();
    return { promptDetected: true, remembered: !!checkbox.checked, clickedAllow: true };
  });
  if (result.error) throw new Error("CyTube script permission prompt detected, but could not safely complete it: " + result.error);
  if (result.promptDetected && (!result.remembered || !result.clickedAllow)) {
    throw new Error("CyTube script permission prompt was not fully accepted.");
  }
  if (result.clickedAllow) await page.waitForTimeout(1500);
  return result;
}

function attachCaptureMetadata(report, targetUrl, capturedAt, evidence = null, guidedViewpoint = null, preflight = null, cameraSampling = null) {
  if (!report || typeof report !== "object" || Array.isArray(report)) throw new Error("SpaceTool returned no JSON report object.");
  return {
    ...report,
    capture: {
      ...(report.capture && typeof report.capture === "object" ? report.capture : {}),
      capturedAt,
      targetOrigin: new URL(targetUrl).origin,
      runner: CAPTURE_RUNNER,
      guidedViewpoint,
      preflight,
      cameraSampling,
      release: RELEASE,
      browser: evidence && evidence.browser ? evidence.browser : "Chromium (headless; SwiftShader requested)",
      evidence: evidence ? { screenshotPath: evidence.screenshotPath, screenshotSha256: evidence.screenshotSha256, screenshotBytes: evidence.screenshotBytes, viewport: evidence.viewport || null } : null
    }
  };
}
async function capture(options = {}) {
  const targetUrl = validateTargetUrl(options.targetUrl || process.env.SPACETOOL_TARGET_URL);
  const guidedViewpoint = loadGuidedViewpoint(options.viewpointId || process.env.SPACETOOL_VIEWPOINT_ID || "");
  const timeoutMs = Math.max(15000, Math.min(Number(options.timeoutMs || process.env.SPACETOOL_WAIT_TIMEOUT_MS || 120000), 300000));
  let playwright;
  try { playwright = require("playwright"); }
  catch (_) { throw new Error("Playwright is not installed. Run npm install --no-save playwright and install its Chromium browser."); }

  let storageState;
  const encodedState = options.storageStateB64 || process.env.SPACETOOL_STORAGE_STATE_B64;
  if (encodedState) {
    try { storageState = JSON.parse(Buffer.from(encodedState, "base64").toString("utf8")); }
    catch (_) { throw new Error("SPACETOOL_STORAGE_STATE_B64 is not valid base64-encoded Playwright storage-state JSON."); }
  }

  const browser = await playwright.chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader"]
  });
  try {
    const context = await browser.newContext({
      ...(storageState ? { storageState } : {}),
      acceptDownloads: false,
      viewport: { width: 1440, height: 1000 }
    });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(String(error && error.message || error).slice(0, 300)));
    const response = await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: timeoutMs });
    if (response && response.status() >= 400) throw new Error("CyTube page returned HTTP " + response.status() + ".");
    const permission = await acceptCyTubeScriptPermission(page);
    await page.waitForFunction(() => {
      const api = window.KeplerReach && window.KeplerReach.spatialInspection;
      return !!(api && typeof api.inspect === "function");
    }, undefined, { timeout: timeoutMs });

    const capturedAt = new Date().toISOString();
    const raw = await page.evaluate(() => {
      const api = window.KeplerReach.spatialInspection;
      const report = api.inspect();
      if (report && typeof report.then === "function") throw new Error("Asynchronous inspect() is not supported by this capture runner.");
      return report;
    });
    const preflight = preflightCapture(raw, guidedViewpoint);
    if (preflight.status === "BLOCKED") throw new Error("Capture preflight blocked this archive: " + preflight.reason);
    fs.mkdirSync(REPORT_DIR, { recursive: true });
    const filename = reportFilename(new Date(capturedAt));
    const outputPath = path.join(REPORT_DIR, filename);
    const evidenceDir = path.join(REPORT_DIR, "evidence");
    fs.mkdirSync(evidenceDir, { recursive: true });
    const screenshotName = filename.replace(/^haven-spatial-/, "haven-evidence-").replace(/\.json$/, ".png");
    const screenshotPath = path.join(evidenceDir, screenshotName);
    const screenshot = await page.screenshot({ type: "png", fullPage: false, animations: "disabled", timeout: screenshotTimeoutMs(options.screenshotTimeoutMs || process.env.SPACETOOL_SCREENSHOT_TIMEOUT_MS) });
    // Pose samples bracket the screenshot; this is a stability check, not an atomic capture.
    const afterScreenshot = await page.evaluate(() => {
      const api = window.KeplerReach && window.KeplerReach.spatialInspection;
      if (!api || typeof api.inspect !== "function") throw new Error("SpaceTool inspect() became unavailable after screenshot capture.");
      const report = api.inspect();
      if (report && typeof report.then === "function") throw new Error("Asynchronous post-screenshot inspect() is not supported.");
      return report;
    });
    const cameraSampling = {
      sampledBeforeScreenshot: raw.viewpoint || null,
      sampledAfterScreenshot: afterScreenshot && afterScreenshot.viewpoint || null,
      stability: cameraPoseStability(raw, afterScreenshot),
      screenshotInterval: "Screenshot rendered between first and second inspect() samples; not atomic."
    };
    if (guidedViewpoint && cameraSampling.stability.status !== "STABLE") throw new Error("Capture rejected: camera pose stability is " + cameraSampling.stability.status + ".");
    if (cameraSampling.stability.status === "UNSTABLE") throw new Error("Capture rejected: camera moved during screenshot capture (" + cameraSampling.stability.positionDeltaM + " m, " + cameraSampling.stability.orientationDeltaDeg + " degrees).");
    const screenshotSha256 = require("node:crypto").createHash("sha256").update(screenshot).digest("hex");
    const relativeScreenshotPath = path.relative(ROOT, screenshotPath).split(path.sep).join("/");
    const evidence = { screenshotPath: relativeScreenshotPath, screenshotSha256, screenshotBytes: screenshot.length, viewport: page.viewportSize() };
    const report = attachCaptureMetadata(raw, targetUrl, capturedAt, evidence, guidedViewpoint, preflight, cameraSampling);
    const errors = validate(report);
    if (errors.length) throw new Error("Live report failed contract validation: " + errors.join("; "));

    const json = JSON.stringify(report, null, 2) + "\n";
    const screenshotFd = fs.openSync(screenshotPath, "wx");
    try { fs.writeFileSync(screenshotFd, screenshot); } finally { fs.closeSync(screenshotFd); }
    const fd = fs.openSync(outputPath, "wx");
    try { fs.writeFileSync(fd, json, "utf8"); } finally { fs.closeSync(fd); }
    return {
      ok: true,
      outputPath: path.relative(ROOT, outputPath).split(path.sep).join("/"),
      screenshotPath: relativeScreenshotPath,
      screenshotSha256,
      screenshotBytes: screenshot.length,
      bytes: Buffer.byteLength(json),
      capturedAt,
      status: report.status,
      inspected: report.counts.inspected,
      findings: report.findings.length,
      meshInventory: report.meshInventory ? report.meshInventory.totals : null,
      viewpoint: report.viewpoint || null,
      guidedViewpoint,
      preflight,
      cameraSampling,
      coverage: report.coverage,
      permission,
      pageErrors: pageErrors.slice(0, 10)
    };
  } finally {
    await browser.close();
  }
}

async function main() {
  try {
    const result = await capture();
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, "report_path=" + result.outputPath + "\nscreenshot_path=" + result.screenshotPath + "\n", "utf8");
  } catch (error) {
    process.stderr.write("SpaceTool live capture failed: " + String(error && error.message || error) + "\n");
    process.exitCode = 1;
  }
}
if (require.main === module) main();
module.exports = { allowedHosts, validateTargetUrl, reportFilename, screenshotTimeoutMs, loadGuidedViewpoint, cameraPoseStability, attachCaptureMetadata, preflightCapture, acceptCyTubeScriptPermission, capture };
