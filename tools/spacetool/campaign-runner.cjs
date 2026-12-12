#!/usr/bin/env node
"use strict";

// Resumable six-viewpoint campaign coordinator.
// The browser/game adapter is deliberately injected: this module never
// pretends that a viewpoint label itself moves the live camera.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { loadPlan, poseOf, auditCoverage } = require("./viewpoint-coverage.cjs");
const {
  cameraPoseStability, attachCaptureMetadata, reportFilename, validateTargetUrl
} = require("./capture-runner.cjs");
const { preflightCapture } = require("./capture-preflight.cjs");
const { validate } = require("./report-tool.cjs");

const CAMPAIGN_SCHEMA = "spacetool-viewpoint-campaign/1";
const ADAPTER_METHODS = ["connect", "navigateToViewpoint", "inspect", "screenshot", "close"];

function validateCampaignId(value) {
  const id = String(value || "").trim();
  if (!/^[a-zA-Z0-9._-]{1,80}$/.test(id)) {
    throw new Error("Campaign ID must be 1–80 characters using letters, numbers, dot, underscore or hyphen.");
  }
  return id;
}

function requireAdapter(adapter) {
  if (!adapter || typeof adapter !== "object") throw new TypeError("A live bridge adapter is required.");
  const missing = ADAPTER_METHODS.filter(name => typeof adapter[name] !== "function");
  if (missing.length) throw new TypeError("Live bridge adapter is missing required methods: " + missing.join(", "));
}

function atomicWriteJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = file + ".tmp-" + process.pid + "-" + Date.now();
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + "\n", { flag: "wx" });
  fs.renameSync(temporary, file);
}

function planFingerprint(plan) {
  return crypto.createHash("sha256").update(JSON.stringify(plan)).digest("hex");
}

function readManifest(file, campaignId, viewpointIds, expectedPlanSha256) {
  if (!fs.existsSync(file)) return null;
  const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!manifest || manifest.schema !== CAMPAIGN_SCHEMA || manifest.campaignId !== campaignId) {
    throw new Error("Existing campaign manifest has an unsupported schema or mismatched campaign ID.");
  }
  const recorded = (manifest.viewpoints || []).map(item => item.id);
  if (JSON.stringify(recorded) !== JSON.stringify(viewpointIds) || (manifest.planSha256 && manifest.planSha256 !== expectedPlanSha256)) {
    throw new Error("Existing campaign manifest does not match the current guided-viewpoint plan; use a new campaign ID.");
  }
  return manifest;
}

function verifyArchivedStep(step, repositoryRoot) {
  if (!step || step.status !== "COMPLETE" || !step.reportPath || !step.screenshotPath) return false;
  const reportPath = path.resolve(repositoryRoot, step.reportPath);
  const screenshotPath = path.resolve(repositoryRoot, step.screenshotPath);
  for (const file of [reportPath, screenshotPath]) {
    const relative = path.relative(repositoryRoot, file);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative) || !fs.existsSync(file)) return false;
  }
  try {
    const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
    const bytes = fs.readFileSync(screenshotPath);
    const hash = crypto.createHash("sha256").update(bytes).digest("hex");
    return hash === step.screenshotSha256
      && report.capture && report.capture.evidence
      && report.capture.evidence.screenshotSha256 === hash
      && report.capture.guidedViewpoint
      && report.capture.guidedViewpoint.id === step.id;
  } catch (_) {
    return false;
  }
}

function createManifest(campaignId, plan, targetUrl, timestamp) {
  return {
    schema: CAMPAIGN_SCHEMA,
    campaignId,
    planSchema: plan.schema,
    planTitle: plan.title,
    planSha256: planFingerprint(plan),
    targetOrigin: targetUrl ? new URL(targetUrl).origin : null,
    targetUrl: targetUrl || null,
    status: "READY",
    createdAt: timestamp,
    updatedAt: timestamp,
    completedCount: 0,
    currentViewpointId: null,
    viewpoints: plan.viewpoints.slice().sort((a, b) => a.sequence - b.sequence).map(item => ({
      id: item.id, sequence: item.sequence, name: item.name,
      status: "PENDING", reportPath: null, screenshotPath: null,
      screenshotSha256: null, capturedAt: null, error: null
    })),
    limitations: [
      "A campaign is only as autonomous as its injected live bridge adapter.",
      "The adapter must navigate the actual active game camera and independently verify framing.",
      "Pose stability brackets the screenshot; it is not an atomic screenshot-plus-pose transaction.",
      "A completed archive entry is immutable; recovery creates a new capture rather than overwriting evidence."
    ]
  };
}

async function runCampaign(options = {}) {
  const adapter = options.adapter;
  requireAdapter(adapter);
  const campaignId = validateCampaignId(options.campaignId);
  const repositoryRoot = path.resolve(options.repositoryRoot || path.resolve(__dirname, "../.."));
  const reportDirectory = path.resolve(options.reportDirectory || path.join(repositoryRoot, "docs/reports/spatial"));
  const manifestPath = path.resolve(options.manifestPath || path.join(reportDirectory, "campaigns", campaignId + ".json"));
  const plan = loadPlan(options.planPath);
  const viewpoints = plan.viewpoints.slice().sort((a, b) => a.sequence - b.sequence);
  const ids = viewpoints.map(item => item.id);
  const targetUrl = validateTargetUrl(options.targetUrl || process.env.SPACETOOL_TARGET_URL);
  const timestamp = () => (options.now ? new Date(options.now()).toISOString() : new Date().toISOString());
  const existingManifest = readManifest(manifestPath, campaignId, ids, planFingerprint(plan));
  let manifest = existingManifest || createManifest(campaignId, plan, targetUrl, timestamp());

  if (manifest.targetUrl && manifest.targetUrl !== targetUrl) {
    throw new Error("Cannot resume this campaign against a different target room URL. Use a new campaign ID.");
  }
  if (["COMPLETE", "COMPLETE_WITH_FINDINGS"].includes(manifest.status) && manifest.viewpoints.every(step => verifyArchivedStep(step, repositoryRoot))) {
    return { ok: manifest.status === "COMPLETE", resumed: true, manifestPath: path.relative(repositoryRoot, manifestPath), manifest };
  }
  // A stale RUNNING/PAUSED manifest is resumable. Only unverified completed
  // entries are reset; their old files remain untouched in the archive.
  for (const step of manifest.viewpoints) {
    if (step.status === "COMPLETE" && !verifyArchivedStep(step, repositoryRoot)) {
      step.status = "INVALID_ARCHIVE";
      step.error = "Previously completed evidence failed manifest/hash verification; it was not overwritten.";
    }
  }
  manifest.status = "RUNNING";
  manifest.updatedAt = timestamp();
  atomicWriteJson(manifestPath, manifest);

  let session;
  try {
    session = await adapter.connect({ targetUrl, campaignId, plan });
    if (session === undefined || session === null) throw new Error("Live bridge adapter did not return a session handle.");
    for (const viewpoint of viewpoints) {
      const step = manifest.viewpoints.find(item => item.id === viewpoint.id);
      if (step.status === "COMPLETE" && verifyArchivedStep(step, repositoryRoot)) continue;

      step.status = "RUNNING";
      step.error = null;
      manifest.currentViewpointId = viewpoint.id;
      manifest.updatedAt = timestamp();
      atomicWriteJson(manifestPath, manifest);

      try {
        const navigation = await adapter.navigateToViewpoint(viewpoint, { session, campaignId });
        if (!navigation || navigation.status !== "PASS" || navigation.framingVerified !== true) {
          throw new Error("Bridge did not verify navigation and framing for " + viewpoint.id + ".");
        }
        const before = await adapter.inspect({ session });
        const preflight = (options.preflightCapture || preflightCapture)(before, viewpoint, {
          reportDirectory, repositoryRoot, campaignId
        });
        if (preflight.status === "BLOCKED") throw new Error("Capture preflight blocked: " + preflight.reason);

        const screenshot = Buffer.from(await adapter.screenshot({ session, viewpoint }));
        if (!screenshot.length) throw new Error("Bridge returned an empty screenshot.");
        const after = await adapter.inspect({ session });
        const cameraSampling = {
          sampledBeforeScreenshot: before && before.viewpoint || null,
          sampledAfterScreenshot: after && after.viewpoint || null,
          stability: cameraPoseStability(before, after),
          screenshotInterval: "Screenshot rendered between first and second inspect() samples; not atomic."
        };
        if (cameraSampling.stability.status !== "STABLE") {
          throw new Error("Capture rejected: camera pose stability is " + cameraSampling.stability.status + ".");
        }

        const capturedAt = timestamp();
        const filename = reportFilename(new Date(capturedAt));
        const screenshotName = filename.replace(/^haven-spatial-/, "haven-evidence-").replace(/\.json$/, ".png");
        const evidenceDirectory = path.join(reportDirectory, "evidence");
        fs.mkdirSync(evidenceDirectory, { recursive: true });
        const screenshotFile = path.join(evidenceDirectory, screenshotName);
        const reportFile = path.join(reportDirectory, filename);
        const screenshotSha256 = crypto.createHash("sha256").update(screenshot).digest("hex");
        const screenshotRelative = path.relative(repositoryRoot, screenshotFile).split(path.sep).join("/");
        const reportRelative = path.relative(repositoryRoot, reportFile).split(path.sep).join("/");
        const evidence = {
          screenshotPath: screenshotRelative, screenshotSha256,
          screenshotBytes: screenshot.length,
          viewport: navigation.viewport || null,
          browser: session.browserMode || "Chromium via Playwright (mode not reported)"
        };
        const report = attachCaptureMetadata(before, targetUrl || "https://cytu.be/", capturedAt,
          evidence, viewpoint, preflight, cameraSampling);
        const errors = (options.validateReport || validate)(report);
        if (errors.length) throw new Error("Live report failed contract validation: " + errors.join("; "));

        // Exclusive creation preserves the archive. If either write collides,
        // the step pauses and a later resume uses a fresh timestamp.
        fs.writeFileSync(screenshotFile, screenshot, { flag: "wx" });
        fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });

        Object.assign(step, {
          status: "COMPLETE", reportPath: reportRelative,
          screenshotPath: screenshotRelative, screenshotSha256,
          capturedAt, cameraSampling, framing: navigation.framing || null,
          error: null
        });
        manifest.completedCount = manifest.viewpoints.filter(item => item.status === "COMPLETE").length;
        manifest.updatedAt = timestamp();
        atomicWriteJson(manifestPath, manifest);
      } catch (error) {
        step.status = "FAILED";
        step.error = String(error && error.message || error).slice(0, 1000);
        manifest.status = "PAUSED";
        manifest.updatedAt = timestamp();
        atomicWriteJson(manifestPath, manifest);
        throw new Error("Campaign paused at " + viewpoint.id + ": " + step.error);
      }
    }
    manifest.completedCount = manifest.viewpoints.filter(item =>
      item.status === "COMPLETE" && verifyArchivedStep(item, repositoryRoot)).length;
    manifest.currentViewpointId = null;
    if (manifest.completedCount === manifest.viewpoints.length) {
      const reportFiles = manifest.viewpoints.map(step => path.resolve(repositoryRoot, step.reportPath));
      const coverage = (options.auditCoverage || auditCoverage)({
        directory: reportDirectory, files: reportFiles, planPath: options.planPath, repositoryRoot
      });
      manifest.coverageAudit = {
        status: coverage.status,
        summary: coverage.summary,
        generatedAt: coverage.generatedAt || timestamp()
      };
      manifest.status = coverage.status === "PASS" ? "COMPLETE" : "COMPLETE_WITH_FINDINGS";
    } else {
      manifest.status = "PAUSED";
    }
    manifest.updatedAt = timestamp();
    atomicWriteJson(manifestPath, manifest);
    return {
      ok: manifest.status === "COMPLETE",
      resumed: !!existingManifest,
      manifestPath: path.relative(repositoryRoot, manifestPath).split(path.sep).join("/"),
      manifest
    };
  } catch (error) {
    if (manifest.status === "RUNNING") {
      manifest.status = "PAUSED";
      manifest.updatedAt = timestamp();
      atomicWriteJson(manifestPath, manifest);
    }
    throw error;
  } finally {
    if (session !== undefined) {
      try { await adapter.close({ session }); } catch (_) { /* Preserve the primary campaign result. */ }
    }
  }
}

async function main() {
  try {
    const configuredAdapterPath = process.env.SPACETOOL_BRIDGE_MODULE;
    if (configuredAdapterPath && !path.isAbsolute(configuredAdapterPath)) throw new Error("SPACETOOL_BRIDGE_MODULE must be an absolute path.");
    const adapterPath = configuredAdapterPath || path.join(__dirname, "playwright-bridge-adapter.cjs");
    const loaded = require(adapterPath);
    const adapter = loaded && (typeof loaded.createAdapter === "function"
      ? loaded.createAdapter()
      : (loaded.default || loaded.adapter || loaded));
    const result = await runCampaign({
      adapter,
      campaignId: process.env.SPACETOOL_CAMPAIGN_ID,
      targetUrl: process.env.SPACETOOL_TARGET_URL
    });
    process.stdout.write(JSON.stringify({
      ok: result.ok, resumed: result.resumed,
      manifestPath: result.manifestPath,
      status: result.manifest.status,
      completedCount: result.manifest.completedCount,
      viewpoints: result.manifest.viewpoints.map(item => ({ id: item.id, status: item.status, reportPath: item.reportPath }))
    }, null, 2) + "\n");
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    process.stderr.write("SpaceTool campaign failed: " + String(error && error.message || error) + "\n");
    process.exitCode = 1;
  }
}
if (require.main === module) main();

module.exports = {
  CAMPAIGN_SCHEMA, ADAPTER_METHODS, validateCampaignId, requireAdapter,
  atomicWriteJson, planFingerprint, readManifest, verifyArchivedStep, createManifest, runCampaign, main
};
