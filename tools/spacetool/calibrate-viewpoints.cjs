"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const readline = require("node:readline/promises");
const { stdin, stdout } = require("node:process");
const { loadPlan } = require("./viewpoint-coverage.cjs");
const { validateTargetUrl, cameraPoseStability } = require("./capture-runner.cjs");
const { createAdapter } = require("./playwright-bridge-adapter.cjs");
const {
  PRESET_SCHEMA, RUNTIME_RELEASE, fingerprintPlan, poseFromSnapshot,
  validateCalibrationDocument
} = require("./camera-presets.cjs");

const ROOT = path.resolve(__dirname, "../..");

function validateCalibrationId(value) {
  const id = String(value || "").trim();
  if (!/^[a-zA-Z0-9._-]{1,80}$/.test(id)) throw new Error("Calibration ID must be 1–80 letters, numbers, dots, underscores or hyphens.");
  return id;
}

function reportFromPose(snapshot) {
  return { viewpoint: { available: true, positionM: snapshot.positionM, quaternion: snapshot.quaternion } };
}

async function calibrate(options = {}) {
  const plan = options.plan || loadPlan();
  const targetUrl = validateTargetUrl(options.targetUrl || process.env.SPACETOOL_TARGET_URL || "https://cytu.be/r/Kepler-Frontier");
  const calibrationId = validateCalibrationId(options.calibrationId || process.env.SPACETOOL_CALIBRATION_ID
    || ("haven-camera-calibration-" + new Date().toISOString().slice(0, 10)));
  const targetDistanceM = Number(options.targetDistanceM || process.env.SPACETOOL_CALIBRATION_TARGET_DISTANCE_M || 100);
  const outputPath = path.resolve(ROOT, options.outputPath || process.env.SPACETOOL_CAMERA_PRESETS_OUTPUT
    || path.join("docs/reports/spatial/calibrations", calibrationId, "camera-presets.json"));
  const outputRelative = path.relative(ROOT, outputPath);
  if (!outputRelative || outputRelative.startsWith("..") || path.isAbsolute(outputRelative)) {
    throw new Error("Calibration output must remain inside the repository.");
  }
  if (fs.existsSync(outputPath)) throw new Error("Calibration output already exists. Use a new calibration ID; previous calibration archives are immutable.");

  const adapter = options.adapter || createAdapter({ requireCalibration: false });
  const prompt = options.prompt || readline.createInterface({ input: stdin, output: stdout });
  const ownsPrompt = !options.prompt;
  const ask = question => prompt.question(question);
  let session;
  try {
    session = await adapter.connect({ targetUrl, campaignId: calibrationId, plan });
    const operator = String(options.operator || await ask("Operator/reviewer label (not an account name): ")).trim();
    if (!operator) throw new Error("An operator/reviewer label is required.");
    const directory = path.dirname(outputPath);
    fs.mkdirSync(directory, { recursive: true });
    const entries = [];
    for (const viewpoint of plan.viewpoints.slice().sort((a,b)=>a.sequence-b.sequence)) {
      let accepted = false;
      while (!accepted) {
        process.stderr.write("\n[" + viewpoint.sequence + "/6] " + viewpoint.name + " — " + viewpoint.focus + "\n");
        process.stderr.write("Move the camera in the opened Kepler Reach browser. Use the evidence checks below, then return to this prompt.\n");
        for (const check of viewpoint.evidenceChecks || []) process.stderr.write("  • " + check + "\n");
        await ask("When the view is ready, press Enter here...");
        const before = await session.page.evaluate(() => window.KeplerReach.cameraNavigation.snapshot());
        const approval = String(await ask("Does this framing satisfy the listed checks? Type YES to approve, anything else to reposition: ")).trim();
        if (approval !== "YES") continue;
        const approvalNote = String(await ask("Brief framing note (at least 8 characters): ")).trim();
        if (approvalNote.length < 8) {
          process.stderr.write("Approval note is too short; please review this viewpoint again.\n");
          continue;
        }
        const screenshot = await session.page.screenshot({ type: "png", fullPage: false, animations: "disabled" });
        const after = await session.page.evaluate(() => window.KeplerReach.cameraNavigation.snapshot());
        const stability = cameraPoseStability(reportFromPose(before), reportFromPose(after));
        if (stability.status !== "STABLE") {
          process.stderr.write("Camera moved during calibration evidence capture (" + stability.status + "). Reposition and retry this viewpoint.\n");
          continue;
        }
        const pose = poseFromSnapshot(after, targetDistanceM);
        const screenshotSha256 = crypto.createHash("sha256").update(screenshot).digest("hex");
        const screenshotName = String(viewpoint.sequence).padStart(2, "0") + "-" + viewpoint.id + ".png";
        const screenshotFile = path.join(directory, screenshotName);
        fs.writeFileSync(screenshotFile, screenshot, { flag: "wx" });
        const screenshotPath = path.relative(ROOT, screenshotFile).split(path.sep).join("/");
        entries.push({
          id: viewpoint.id,
          sequence: viewpoint.sequence,
          name: viewpoint.name,
          pose,
          framing: {
            operatorApproved: true,
            approvalNote,
            approvedBy: operator,
            approvedAt: new Date().toISOString(),
            evidenceChecks: viewpoint.evidenceChecks || [],
            landmarks: [{ label: "operator-approved camera focus point", positionM: pose.targetM }]
          },
          evidence: { screenshotPath, screenshotSha256, screenshotBytes: screenshot.length },
          cameraStability: stability
        });
        accepted = true;
        process.stderr.write("Saved approved calibration evidence: " + screenshotPath + "\n");
      }
    }

    const document = {
      schema: PRESET_SCHEMA,
      calibrationId,
      runtimeRelease: RUNTIME_RELEASE,
      targetUrl,
      planSchema: plan.schema,
      planSha256: fingerprintPlan(plan),
      operator,
      createdAt: new Date().toISOString(),
      coordinateSpace: "world-space metres",
      viewpointCount: entries.length,
      viewpoints: entries
    };
    validateCalibrationDocument(document, { repositoryRoot: ROOT, plan, targetUrl });
    fs.writeFileSync(outputPath, JSON.stringify(document, null, 2) + "\n", { flag: "wx" });
    return {
      ok: true,
      calibrationId,
      outputPath: outputRelative.split(path.sep).join("/"),
      viewpointCount: entries.length,
      planSha256: document.planSha256,
      targetUrl
    };
  } finally {
    if (ownsPrompt) prompt.close();
    if (session) await adapter.close({ session });
  }
}

async function main() {
  try {
    const result = await calibrate();
    process.stdout.write(JSON.stringify(result, null, 2) + "\n");
  } catch (error) {
    process.stderr.write("SpaceTool viewpoint calibration failed: " + String(error && error.message || error) + "\n");
    process.exitCode = 1;
  }
}

if (require.main === module) main();
module.exports = { validateCalibrationId, reportFromPose, calibrate, main };
