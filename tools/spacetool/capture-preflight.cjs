"use strict";

// Capture-time guard against archiving missing or duplicate guided camera poses.
// Historical captures without a matching campaign ID are intentionally not used
// as a baseline, allowing a clean campaign to replace a known-bad archive.
const fs = require("node:fs");
const path = require("node:path");
const { poseOf, isWithinPoseTolerance } = require("./viewpoint-coverage.cjs");

function preflightCapture(report, guidedViewpoint, options = {}) {
  if (!guidedViewpoint) return { status: "SKIPPED", reason: "Capture has no guided viewpoint label.", campaignId: null, comparedAgainst: [] };
  const campaignId = String(options.campaignId || process.env.SPACETOOL_CAPTURE_CAMPAIGN || "guided-viewpoints-v2").trim();
  if (!/^[a-zA-Z0-9._-]{1,80}$/.test(campaignId)) throw new Error("Capture campaign ID must be 1–80 characters using letters, numbers, dot, underscore or hyphen.");
  const measuredPose = poseOf(report);
  if (!measuredPose) return { status: "BLOCKED", campaignId, viewpointId: guidedViewpoint.id, reason: "The live report has no valid measured camera position and quaternion.", comparedAgainst: [] };

  const directory = path.resolve(options.reportDirectory || path.resolve(__dirname, "../../docs/reports/spatial"));
  const latest = new Map();
  if (fs.existsSync(directory)) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isFile() || !/^haven-spatial-.*\.json$/i.test(entry.name)) continue;
      const file = path.join(directory, entry.name);
      let archived;
      try {
        archived = JSON.parse(fs.readFileSync(file, "utf8"));
      } catch (error) {
        throw new Error("Capture preflight cannot safely evaluate historical report " +
          path.relative(options.repositoryRoot || path.resolve(__dirname, "../.."), file).split(path.sep).join("/") +
          ": " + error.message + ". Repair the archive or move the malformed candidate out of the report set before capturing.");
      }
      const capture = archived && archived.capture;
      const guided = capture && capture.guidedViewpoint;
      if (!guided || !guided.id || guided.id === guidedViewpoint.id) continue;
      if (!capture.preflight || capture.preflight.campaignId !== campaignId) continue;
      const previous = latest.get(guided.id);
      const timestamp = Date.parse(capture.capturedAt || "") || 0;
      const previousTimestamp = previous ? (Date.parse(previous.capturedAt || "") || 0) : -1;
      if (!previous || timestamp >= previousTimestamp) latest.set(guided.id, { file, capturedAt: capture.capturedAt || null, pose: poseOf(archived) });
    }
  }

  const comparedAgainst = [];
  for (const [viewpointId, archived] of latest) {
    if (!archived.pose) continue;
    const delta = isWithinPoseTolerance(measuredPose, archived.pose, options);
    comparedAgainst.push({
      viewpointId,
      file: path.relative(options.repositoryRoot || path.resolve(__dirname, "../.."), archived.file).split(path.sep).join("/"),
      duplicate: delta.duplicate,
      positionDeltaM: Number(delta.positionM.toFixed(4)),
      orientationDeltaDeg: Number(delta.angleDeg.toFixed(4))
    });
  }
  const duplicates = comparedAgainst.filter(item => item.duplicate);
  if (!duplicates.length) return { status: "PASS", campaignId, viewpointId: guidedViewpoint.id, measuredPose, comparedAgainst };
  const overrideReason = String(options.overrideReason || process.env.SPACETOOL_DUPLICATE_POSE_OVERRIDE_REASON || "").trim();
  if (overrideReason.length >= 10) {
    return { status: "OVERRIDDEN", campaignId, viewpointId: guidedViewpoint.id, measuredPose, comparedAgainst, duplicatePairs: duplicates, overrideReason };
  }
  return { status: "BLOCKED", campaignId, viewpointId: guidedViewpoint.id, measuredPose, comparedAgainst, duplicatePairs: duplicates, reason: "Measured camera pose duplicates another viewpoint already captured in this campaign. Navigate to the intended camera position or provide a documented override reason of at least 10 characters." };
}

module.exports = { preflightCapture };
