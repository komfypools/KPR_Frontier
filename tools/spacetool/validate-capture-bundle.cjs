"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { loadPlan } = require("./viewpoint-coverage.cjs");
const { PRESET_SCHEMA, RUNTIME_RELEASE, fingerprintPlan, poseDifference, validateCalibrationDocument } = require("./camera-presets.cjs");
const ROOT = path.resolve(__dirname, "../..");
const EXPECTED_TARGET = "https://cytu.be/r/Kepler-Frontier";
const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;
const MAX_BUNDLE_BYTES = 24 * 1024 * 1024;
function safeId(value) {
  const id = String(value || "").trim();
  if (!/^[a-zA-Z0-9._-]{1,80}$/.test(id)) throw new Error("calibrationId must contain 1–80 letters, numbers, dots, underscores or hyphens.");
  return id;
}
function finiteVector(value, label) {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite)) throw new Error(label + " must contain exactly three finite numbers.");
  if (value.some(number => Math.abs(number) > 10000000)) throw new Error(label + " exceeds the supported world-coordinate range.");
  return value.slice();
}
function validateTarget(value) {
  let url;
  try { url = new URL(value); } catch (_) { throw new Error("targetUrl must be a valid HTTPS URL."); }
  if (url.protocol !== "https:" || url.hostname !== "cytu.be" || url.pathname !== "/r/Kepler-Frontier" || url.search || url.hash) throw new Error("targetUrl must be exactly " + EXPECTED_TARGET + ".");
  return url.toString();
}
function validateAndExpandBundle(bundlePath, options = {}) {
  const root = path.resolve(options.repositoryRoot || ROOT);
  const absoluteBundle = path.resolve(bundlePath);
  const relativeBundle = path.relative(root, absoluteBundle).split(path.sep).join("/");
  if (!relativeBundle.startsWith("docs/reports/spatial/inbox/") || !relativeBundle.endsWith(".json")) throw new Error("Bundle must be stored under docs/reports/spatial/inbox/ as a JSON file.");
  if (fs.lstatSync(absoluteBundle).isSymbolicLink()) throw new Error("Bundle input cannot be a symbolic link.");
  const stat = fs.statSync(absoluteBundle);
  if (!stat.isFile() || stat.size > MAX_BUNDLE_BYTES) throw new Error("Bundle must be a regular JSON file no larger than 24 MiB.");
  const bundle = JSON.parse(fs.readFileSync(absoluteBundle, "utf8"));
  const plan = options.plan || loadPlan();
  if (!bundle || bundle.schema !== "spacetool-live-capture-bundle/1") throw new Error("Unsupported live capture bundle schema.");
  if (bundle.runtimeRelease !== RUNTIME_RELEASE) throw new Error("Bundle runtimeRelease must be " + RUNTIME_RELEASE + ".");
  const targetUrl = validateTarget(bundle.targetUrl);
  if (options.targetUrl && targetUrl !== options.targetUrl) throw new Error("Bundle targetUrl does not match the expected target.");
  const calibrationId = safeId(bundle.calibrationId);
  if (typeof bundle.createdAt !== "string" || !Number.isFinite(Date.parse(bundle.createdAt))) throw new Error("Bundle createdAt must be a valid timestamp.");
  const operator = String(bundle.operator || "").trim();
  if (!operator || operator.length > 80) throw new Error("Bundle operator label is required and must be at most 80 characters.");
  const expected = plan.viewpoints.slice().sort((a, b) => a.sequence - b.sequence);
  if (!Array.isArray(bundle.viewpoints) || bundle.viewpointCount !== expected.length || bundle.viewpoints.length !== expected.length) throw new Error("Bundle must contain exactly " + expected.length + " viewpoints.");
  const entries = [], decoded = [];
  let totalBytes = 0;
  for (let index = 0; index < expected.length; index++) {
    const source = bundle.viewpoints[index], required = expected[index];
    if (!source || source.id !== required.id || source.sequence !== required.sequence) throw new Error("Viewpoint " + (index + 1) + " must be " + required.id + " in plan order.");
    const pose = source.pose || {};
    const positionM = finiteVector(pose.positionM, required.id + ".positionM");
    const targetM = finiteVector(pose.targetM, required.id + ".targetM");
    const upM = finiteVector(pose.upM, required.id + ".upM");
    const quaternion = pose.quaternion;
    if (!Array.isArray(quaternion) || quaternion.length !== 4 || !quaternion.every(Number.isFinite) || Math.hypot(...quaternion) < 1e-8) throw new Error(required.id + ".quaternion must contain four finite non-zero components.");
    if (Math.hypot(...targetM.map((value, i) => value - positionM[i])) < 1e-6) throw new Error(required.id + ".targetM must differ from positionM.");
    if (Math.hypot(...upM) < 1e-8) throw new Error(required.id + ".upM cannot be zero.");
    const direction = targetM.map((value, i) => value - positionM[i]);
    const cross = [direction[1] * upM[2] - direction[2] * upM[1], direction[2] * upM[0] - direction[0] * upM[2], direction[0] * upM[1] - direction[1] * upM[0]];
    if (Math.hypot(...cross) < 1e-8) throw new Error(required.id + ".upM cannot be parallel to the camera viewing direction.");
    const framing = source.framing || {};
    if (framing.operatorApproved !== true) throw new Error(required.id + " has not been explicitly approved.");
    if (typeof framing.approvalNote !== "string" || framing.approvalNote.trim().length < 8) throw new Error(required.id + " requires a framing note of at least eight characters.");
    if (typeof framing.approvedBy !== "string" || !framing.approvedBy.trim()) throw new Error(required.id + " requires an operator label.");
    if (!Array.isArray(framing.evidenceChecks) || JSON.stringify(framing.evidenceChecks) !== JSON.stringify(required.evidenceChecks || [])) throw new Error(required.id + " guided evidence checks do not exactly match the approved plan.");
    if (!Array.isArray(framing.landmarks) || !framing.landmarks.length) throw new Error(required.id + " requires at least one approved framing landmark.");
    for (const landmark of framing.landmarks) finiteVector(landmark.positionM, required.id + ".landmark.positionM");
    const evidence = source.evidence || {};
    if (!["image/jpeg", "image/png"].includes(evidence.mimeType)) throw new Error(required.id + " screenshot must be JPEG or PNG.");
    if (typeof evidence.dataBase64 !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(evidence.dataBase64)) throw new Error(required.id + " screenshot base64 is malformed.");
    const bytes = Buffer.from(evidence.dataBase64, "base64");
    if (!bytes.length || bytes.toString("base64") !== evidence.dataBase64) throw new Error(required.id + " screenshot base64 is empty or non-canonical.");
    if (bytes.length > MAX_SCREENSHOT_BYTES || Number(evidence.screenshotBytes) !== bytes.length) throw new Error(required.id + " screenshot size is invalid or exceeds 5 MiB.");
    totalBytes += bytes.length;
    if (totalBytes > MAX_BUNDLE_BYTES) throw new Error("Combined screenshot payload exceeds 24 MiB.");
    const isJpeg = evidence.mimeType === "image/jpeg" && bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isPng = evidence.mimeType === "image/png" && bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    if (!isJpeg && !isPng) throw new Error(required.id + " screenshot bytes do not match the declared image type.");
    const hash = crypto.createHash("sha256").update(bytes).digest("hex");
    if (hash !== String(evidence.screenshotSha256 || "").toLowerCase()) throw new Error(required.id + " screenshot SHA-256 does not match its bytes.");
    const extension = isJpeg ? "jpg" : "png";
    const screenshotName = String(required.sequence).padStart(2, "0") + "-" + required.id + "." + extension;
    const screenshotPath = path.join("docs/reports/spatial/calibrations", calibrationId, screenshotName).split(path.sep).join("/");
    decoded.push({ screenshotName, bytes });
    entries.push({
      id: required.id, sequence: required.sequence, name: required.name,
      pose: { positionM, targetM, upM, quaternion: quaternion.slice() },
      framing: {
        operatorApproved: true, approvalNote: framing.approvalNote.trim(),
        approvedBy: framing.approvedBy.trim().slice(0, 80), approvedAt: String(framing.approvedAt || bundle.createdAt),
        evidenceChecks: required.evidenceChecks || [],
        landmarks: framing.landmarks.map(item => ({ label: String(item.label || "approved focus point").slice(0, 120), positionM: finiteVector(item.positionM, required.id + ".landmark.positionM") }))
      },
      evidence: { screenshotPath, screenshotSha256: hash, screenshotBytes: bytes.length }
    });
  }
  for (let i = 0; i < entries.length; i++) for (let j = 0; j < i; j++) {
    const delta = poseDifference(entries[i].pose, entries[j].pose);
    if (delta.positionM <= 1 && delta.angleDeg <= 2) throw new Error("Duplicate measured camera pose: " + entries[j].id + " and " + entries[i].id + ".");
  }
  const outputDirectory = path.resolve(root, "docs/reports/spatial/calibrations", calibrationId);
  const relativeOutput = path.relative(root, outputDirectory);
  if (!relativeOutput || relativeOutput.startsWith("..") || path.isAbsolute(relativeOutput)) throw new Error("Calibration output escapes the repository.");
  if (fs.existsSync(outputDirectory)) throw new Error("Calibration archive already exists; archives are immutable. Use a new calibrationId.");
  const document = {
    schema: PRESET_SCHEMA, calibrationId, runtimeRelease: RUNTIME_RELEASE, targetUrl,
    planSchema: plan.schema, planSha256: fingerprintPlan(plan), operator,
    createdAt: bundle.createdAt, coordinateSpace: "world-space metres",
    viewpointCount: entries.length, viewpoints: entries
  };
  fs.mkdirSync(path.dirname(outputDirectory), { recursive: true });
  fs.mkdirSync(outputDirectory, { recursive: false });
  try {
    for (let i = 0; i < decoded.length; i++) fs.writeFileSync(path.join(outputDirectory, String(i + 1).padStart(2, "0") + "-" + expected[i].id + (decoded[i].bytes[0] === 0xff ? ".jpg" : ".png")), decoded[i].bytes, { flag: "wx" });
    validateCalibrationDocument(document, { repositoryRoot: root, plan, targetUrl });
    fs.writeFileSync(path.join(outputDirectory, "camera-presets.json"), JSON.stringify(document, null, 2) + "\n", { flag: "wx" });
  } catch (error) {
    fs.rmSync(outputDirectory, { recursive: true, force: true });
    throw error;
  }
  return { ok: true, calibrationId, viewpointCount: entries.length, screenshotBytes: totalBytes, outputPath: relativeOutput.split(path.sep).join("/") + "/camera-presets.json", planSha256: document.planSha256, targetUrl };
}
function main(argv = process.argv.slice(2)) {
  const file = argv[0];
  if (!file || argv.length !== 1) throw new Error("Usage: node tools/spacetool/validate-capture-bundle.cjs docs/reports/spatial/inbox/<bundle>.json");
  process.stdout.write(JSON.stringify(validateAndExpandBundle(file), null, 2) + "\n");
}
if (require.main === module) {
  try { main(); }
  catch (error) { process.stderr.write("SpaceTool capture bundle rejected: " + String(error && error.message || error) + "\n"); process.exitCode = 1; }
}
module.exports = { EXPECTED_TARGET, MAX_SCREENSHOT_BYTES, MAX_BUNDLE_BYTES, safeId, finiteVector, validateTarget, validateAndExpandBundle, main };
