#!/usr/bin/env node
"use strict";

// Opt-in Playwright capture of the actual in-page SpaceTool API.
// No login credentials are accepted on the command line or written to artifacts.
const fs = require("node:fs");
const path = require("node:path");
const { validate } = require("./report-tool.cjs");

const ROOT = path.resolve(__dirname, "../..");
const REPORT_DIR = path.join(ROOT, "docs/reports/spatial");
const RELEASE = "0.6.174";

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
function reportFilename(date = new Date()) {
  const stamp = date.toISOString().replace(/[:.]/g, "-");
  return "haven-spatial-" + stamp + ".json";
}
function attachCaptureMetadata(report, targetUrl, capturedAt) {
  if (!report || typeof report !== "object" || Array.isArray(report)) throw new Error("SpaceTool returned no JSON report object.");
  return {
    ...report,
    capture: {
      ...(report.capture && typeof report.capture === "object" ? report.capture : {}),
      capturedAt,
      targetOrigin: new URL(targetUrl).origin,
      runner: "spacetool-playwright-capture/1",
      release: RELEASE,
      browser: "Chromium (headless; SwiftShader requested)"
    }
  };
}
async function capture(options = {}) {
  const targetUrl = validateTargetUrl(options.targetUrl || process.env.SPACETOOL_TARGET_URL);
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
    const report = attachCaptureMetadata(raw, targetUrl, capturedAt);
    const errors = validate(report);
    if (errors.length) throw new Error("Live report failed contract validation: " + errors.join("; "));

    fs.mkdirSync(REPORT_DIR, { recursive: true });
    const filename = reportFilename(new Date(capturedAt));
    const outputPath = path.join(REPORT_DIR, filename);
    const json = JSON.stringify(report, null, 2) + "\n";
    const fd = fs.openSync(outputPath, "wx");
    try { fs.writeFileSync(fd, json, "utf8"); } finally { fs.closeSync(fd); }
    return {
      ok: true,
      outputPath: path.relative(ROOT, outputPath).split(path.sep).join("/"),
      bytes: Buffer.byteLength(json),
      capturedAt,
      status: report.status,
      inspected: report.counts.inspected,
      findings: report.findings.length,
      coverage: report.coverage,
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
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, "report_path=" + result.outputPath + "\n", "utf8");
  } catch (error) {
    process.stderr.write("SpaceTool live capture failed: " + String(error && error.message || error) + "\n");
    process.exitCode = 1;
  }
}
if (require.main === module) main();
module.exports = { allowedHosts, validateTargetUrl, reportFilename, attachCaptureMetadata, capture };
