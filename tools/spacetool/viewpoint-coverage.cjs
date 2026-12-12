#!/usr/bin/env node
"use strict";

// Audits whether archived guided-viewpoint captures contain distinct, measured camera poses.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { validate } = require("./report-tool.cjs");

const PLAN_PATH = path.resolve(__dirname, "../../docs/spacetool/guided-viewpoints-v2.json");
const REPORT_SCHEMA = "spacetool-viewpoint-coverage/1";
const DEFAULT_POSITION_TOLERANCE_M = 1;
const DEFAULT_ANGLE_TOLERANCE_DEG = 2;

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
function loadPlan(file = PLAN_PATH) {
  const plan = readJson(file);
  if (plan.schema !== "spacetool-guided-viewpoints/2" || !Array.isArray(plan.viewpoints) || !plan.viewpoints.length) {
    throw new Error("Guided viewpoint plan has an unsupported schema or no viewpoints.");
  }
  const ids = new Set();
  for (const item of plan.viewpoints) {
    if (!item || typeof item.id !== "string" || !item.id || ids.has(item.id)) throw new Error("Guided viewpoint IDs must be non-empty and unique.");
    ids.add(item.id);
    if (!Number.isInteger(item.sequence) || item.sequence < 1) throw new Error("Every guided viewpoint requires a positive integer sequence.");
  }
  return plan;
}
function finiteVector(value, length) {
  return Array.isArray(value) && value.length === length && value.every(Number.isFinite);
}
function normalizeQuaternion(q) {
  if (!finiteVector(q, 4)) return null;
  const length = Math.hypot(...q);
  if (!Number.isFinite(length) || length < 1e-9) return null;
  return q.map(value => value / length);
}
function poseOf(report) {
  const pose = report && report.viewpoint;
  if (!pose || pose.available !== true || !finiteVector(pose.positionM, 3)) return null;
  const quaternion = normalizeQuaternion(pose.quaternion);
  if (!quaternion) return null;
  return { positionM: pose.positionM, quaternion };
}
function poseDifference(a, b) {
  const qa = normalizeQuaternion(a && a.quaternion);
  const qb = normalizeQuaternion(b && b.quaternion);
  if (!qa || !qb) throw new Error("Pose comparison requires finite, non-zero quaternions.");
  if (!finiteVector(a.positionM, 3) || !finiteVector(b.positionM, 3)) throw new Error("Pose comparison requires finite 3D positions.");
  const positionM = Math.hypot(...a.positionM.map((value, i) => value - b.positionM[i]));
  const dot = Math.max(0, Math.min(1, Math.abs(qa.reduce((sum, value, i) => sum + value * qb[i], 0))));
  const angleDeg = 2 * Math.acos(dot) * 180 / Math.PI;
  return { positionM, angleDeg };
}
function isWithinPoseTolerance(a, b, options = {}) {
  const delta = poseDifference(a, b);
  return {
    duplicate: delta.positionM <= (options.positionToleranceM ?? DEFAULT_POSITION_TOLERANCE_M)
      && delta.angleDeg <= (options.angleToleranceDeg ?? DEFAULT_ANGLE_TOLERANCE_DEG),
    ...delta
  };
}
function listReportFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && /^haven-spatial-.*\.json$/i.test(entry.name))
    .map(entry => path.join(directory, entry.name))
    .sort();
}
function safeEvidencePath(root, relativePath) {
  if (typeof relativePath !== "string" || !relativePath.trim()) return null;
  const full = path.resolve(root, relativePath);
  const rel = path.relative(root, full);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return full;
}
function inspectScreenshot(report, root) {
  const evidence = report.capture && report.capture.evidence;
  if (!evidence || typeof evidence !== "object") return { status: "WARNING", reason: "Screenshot evidence metadata is missing." };
  if (typeof evidence.screenshotSha256 !== "string" || !/^[a-f0-9]{64}$/i.test(evidence.screenshotSha256)) {
    return { status: "FAIL", reason: "Screenshot SHA-256 is missing or malformed." };
  }
  const file = safeEvidencePath(root, evidence.screenshotPath);
  if (!file) return { status: "FAIL", reason: "Screenshot path is missing or escapes the report directory." };
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return { status: "WARNING", reason: "Referenced screenshot file is not present beside the archived report." };
  const actual = crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  if (actual !== evidence.screenshotSha256.toLowerCase()) return { status: "FAIL", reason: "Screenshot file SHA-256 does not match the report metadata." };
  return { status: "PASS", reason: "Screenshot exists and its SHA-256 matches.", bytes: fs.statSync(file).size };
}
function summarizeCapture(file, report, repositoryRoot) {
  const guided = report.capture && report.capture.guidedViewpoint;
  return {
    file: path.relative(repositoryRoot, file).split(path.sep).join("/"),
    capturedAt: report.capture && report.capture.capturedAt || null,
    viewpointId: guided && guided.id || null,
    viewpointName: guided && guided.name || null,
    preflightStatus: report.capture && report.capture.preflight && report.capture.preflight.status || null,
    overrideReason: report.capture && report.capture.preflight && report.capture.preflight.overrideReason || null,
    preflightDuplicatePairs: report.capture && report.capture.preflight && report.capture.preflight.duplicatePairs || [],
    sequence: guided && guided.sequence || null,
    pose: poseOf(report),
    screenshot: inspectScreenshot(report, repositoryRoot),
    reportErrors: validate(report)
  };
}
function latestByViewpoint(captures) {
  const latest = new Map();
  for (const capture of captures) {
    if (!capture.viewpointId) continue;
    const previous = latest.get(capture.viewpointId);
    const currentTime = Date.parse(capture.capturedAt || "") || 0;
    const previousTime = previous ? (Date.parse(previous.capturedAt || "") || 0) : -1;
    if (!previous || currentTime >= previousTime) latest.set(capture.viewpointId, capture);
  }
  return latest;
}
function countDistinctPoses(poses, options = {}) {
  // Count connected components in the pairwise-duplicate graph. This is
  // order-independent and makes the transitive clustering rule explicit.
  const parent = poses.map((_, index) => index);
  const find = index => {
    while (parent[index] !== index) {
      parent[index] = parent[parent[index]];
      index = parent[index];
    }
    return index;
  };
  const union = (a, b) => {
    const rootA = find(a), rootB = find(b);
    if (rootA !== rootB) parent[rootB] = rootA;
  };
  for (let i = 0; i < poses.length; i++) {
    for (let j = i + 1; j < poses.length; j++) {
      if (isWithinPoseTolerance(poses[i], poses[j], options).duplicate) union(i, j);
    }
  }
  return new Set(parent.map((_, index) => find(index))).size;
}
function auditCoverage(options = {}) {
  const directory = path.resolve(options.directory || path.resolve(__dirname, "../../docs/reports/spatial"));
  const plan = loadPlan(options.planPath || PLAN_PATH);
  const repositoryRoot = path.resolve(options.repositoryRoot || path.resolve(__dirname, "../.."));
  const files = options.files || listReportFiles(directory);
  const captures = [];
  const inputErrors = [];
  for (const file of files) {
    try {
      const report = readJson(file);
      const summary = summarizeCapture(file, report, repositoryRoot);
      if (summary.reportErrors.length) inputErrors.push({ file: summary.file, errors: summary.reportErrors });
      if (summary.viewpointId) captures.push(summary);
    } catch (error) {
      inputErrors.push({ file: path.relative(directory, file).split(path.sep).join("/"), errors: [error.message] });
    }
  }

  const latest = latestByViewpoint(captures);
  const viewpoints = plan.viewpoints.slice().sort((a, b) => a.sequence - b.sequence).map(item => {
    const capture = latest.get(item.id) || null;
    const issues = [];
    if (!capture) issues.push({ code: "VIEWPOINT_CAPTURE_MISSING", severity: "error", message: "No archived capture is labeled with this required viewpoint." });
    else {
      if (!capture.pose) issues.push({ code: "CAMERA_POSE_MISSING", severity: "warning", message: "Capture has no valid measured camera position and orientation." });
      if (capture.screenshot.status !== "PASS") issues.push({ code: "SCREENSHOT_EVIDENCE_" + capture.screenshot.status, severity: capture.screenshot.status === "FAIL" ? "error" : "warning", message: capture.screenshot.reason });
      if (capture.reportErrors.length) issues.push({ code: "REPORT_INVALID", severity: "error", message: "The source report failed SpaceTool report validation." });
    }
    return {
      id: item.id, name: item.name, sequence: item.sequence,
      status: !capture ? "FAIL" : issues.some(x => x.severity === "error") ? "FAIL" : issues.length ? "WARNING" : "PASS",
      capture, issues
    };
  });

  const duplicates = [];
  const selected = viewpoints.filter(item => item.capture && item.capture.pose);
  for (let i = 0; i < selected.length; i++) for (let j = i + 1; j < selected.length; j++) {
    const a = selected[i], b = selected[j];
    const difference = isWithinPoseTolerance(a.capture.pose, b.capture.pose, options);
    if (difference.duplicate) duplicates.push({
      viewpointIds: [a.id, b.id],
      files: [a.capture.file, b.capture.file],
      positionDeltaM: Number(difference.positionM.toFixed(4)),
      orientationDeltaDeg: Number(difference.angleDeg.toFixed(4)),
      status: "FAIL",
      code: "DUPLICATE_CAMERA_POSE",
      message: "Different guided viewpoint labels resolve to camera poses within the configured duplicate tolerance."
    });
  }

  const unassigned = captures.filter(item => !plan.viewpoints.some(v => v.id === item.viewpointId))
    .map(item => ({ file: item.file, viewpointId: item.viewpointId }));
  const overriddenCaptures = captures.filter(item => item.preflightStatus === "OVERRIDDEN").map(item => ({
    file: item.file, viewpointId: item.viewpointId, capturedAt: item.capturedAt,
    overrideReason: item.overrideReason, duplicatePairs: item.preflightDuplicatePairs
  }));
  const issues = [];
  for (const item of viewpoints) issues.push(...item.issues.map(issue => ({ viewpointId: item.id, ...issue })));
  for (const duplicate of duplicates) issues.push({ ...duplicate, severity: "error" });
  for (const item of inputErrors) issues.push({ code: "SOURCE_REPORT_INVALID", severity: "error", ...item });
  const failCount = issues.filter(item => item.severity === "error").length;
  const warningCount = issues.filter(item => item.severity === "warning").length;
  const status = failCount ? "FAIL" : warningCount ? "WARNING" : "PASS";
  return {
    schema: REPORT_SCHEMA,
    generatedAt: (options.now ? new Date(options.now) : new Date()).toISOString(),
    status,
    thresholds: {
      duplicatePositionToleranceM: options.positionToleranceM ?? DEFAULT_POSITION_TOLERANCE_M,
      duplicateOrientationToleranceDeg: options.angleToleranceDeg ?? DEFAULT_ANGLE_TOLERANCE_DEG
    },
    summary: {
      requiredViewpoints: plan.viewpoints.length,
      viewpointsCaptured: viewpoints.filter(item => item.capture).length,
      viewpointsWithMeasuredPose: viewpoints.filter(item => item.capture && item.capture.pose).length,
      distinctMeasuredPoses: countDistinctPoses(selected.map(item => item.capture.pose), options),
      duplicatePosePairs: duplicates.length,
      unassignedCaptures: unassigned.length,
      overriddenCaptures: overriddenCaptures.length,
      sourceReportsInspected: files.length,
      failures: failCount,
      warnings: warningCount
    },
    viewpoints, duplicatePoses: duplicates, unassignedCaptures: unassigned, overriddenCaptures, inputErrors, issues,
    interpretation: {
      screenshotHashesAreIntegrityEvidenceOnly: true,
      screenshotHashProvesDistinctViewpoint: false,
      poseComparisonUsesPositionAndQuaternion: true,
      distinctPoseCountSemantics: "Connected components of the pairwise duplicate-pose graph; transitive closure is used, while duplicatePosePairs remains the authoritative pair list.",
      limitations: [
        "A distinct measured camera pose does not prove that the intended subject is correctly framed.",
        "A screenshot hash verifies file integrity, not visual viewpoint uniqueness or framing.",
        "Only the latest archived capture for each viewpoint ID is used for cross-viewpoint pose comparison.",
        "Unassigned captures are reported but do not satisfy a required viewpoint."
      ]
    }
  };
}
function usage() {
  console.log("Usage:\n  node tools/spacetool/viewpoint-coverage.cjs [report-directory] [output.json] [--allow-findings]\n\nAudits the latest capture for each required guided viewpoint. Default report directory: docs/reports/spatial.");
}
function main(argv) {
  const args = argv.filter(value => value !== "--allow-findings");
  const allowFindings = argv.includes("--allow-findings");
  if (args.includes("--help") || args.length > 2) { usage(); if (args.length > 2) process.exitCode = 2; return; }
  const directory = args[0] || path.resolve(__dirname, "../../docs/reports/spatial");
  const result = auditCoverage({ directory });
  const output = JSON.stringify(result, null, 2) + "\n";
  if (args[1]) fs.writeFileSync(path.resolve(args[1]), output, "utf8");
  console.log(JSON.stringify({ schema: result.schema, status: result.status, summary: result.summary, output: args[1] ? path.resolve(args[1]) : null }, null, 2));
  if (result.status === "FAIL" && !allowFindings) process.exitCode = 1;
}
if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error("SpaceTool viewpoint coverage error: " + error.message); process.exitCode = 1; }
}
module.exports = { REPORT_SCHEMA, loadPlan, poseOf, poseDifference, isWithinPoseTolerance, safeEvidencePath, inspectScreenshot, latestByViewpoint, countDistinctPoses, auditCoverage };
