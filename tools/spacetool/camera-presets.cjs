"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const PRESET_SCHEMA = "spacetool-camera-presets/1";
const RUNTIME_RELEASE = "0.6.179";
// Calibration poses were captured on 0.6.177. Release 0.6.178 adds inventory-
// reconciliation diagnostics; camera-navigation behavior remains unchanged.
// The instance-aware inventory extends spatialInspection report data only.
// Preserve the original calibration runtime as provenance and explicitly
// allow only releases verified compatible with those camera presets.
const CALIBRATION_COMPATIBLE_RELEASES = Object.freeze(["0.6.177", "0.6.178", "0.6.179"]);

function fingerprintPlan(plan) {
  return crypto.createHash("sha256").update(JSON.stringify(plan)).digest("hex");
}

function vector(value, label) {
  const values = Array.isArray(value) ? value : value && typeof value === "object" ? [value.x, value.y, value.z] : null;
  if (!values || values.length < 3) throw new TypeError(label + " must be a three-component vector.");
  const result = values.slice(0, 3).map(Number);
  if (!result.every(Number.isFinite) || result.some(n => Math.abs(n) > 10000000)) {
    throw new TypeError(label + " must contain finite coordinates within ±10,000,000 metres.");
  }
  return result;
}

function poseFromSnapshot(snapshot, targetDistanceM = 100) {
  if (!snapshot || snapshot.schema !== "kepler-camera-pose/1") throw new Error("A live camera pose snapshot is required.");
  const positionM = vector(snapshot.positionM, "positionM");
  const forwardM = vector(snapshot.forwardM, "forwardM");
  const upM = vector(snapshot.upM, "upM");
  const quaternion = Array.isArray(snapshot.quaternion) ? snapshot.quaternion.map(Number) : [];
  if (quaternion.length !== 4 || !quaternion.every(Number.isFinite)) throw new Error("Camera snapshot quaternion is invalid.");
  const distance = Number(targetDistanceM);
  if (!Number.isFinite(distance) || distance < 1 || distance > 100000) throw new Error("targetDistanceM must be between 1 and 100,000 metres.");
  const length = Math.hypot(...forwardM);
  if (length < 1e-8) throw new Error("Camera forward vector is degenerate.");
  const targetM = positionM.map((value, index) => value + forwardM[index] / length * distance);
  return { positionM, targetM, upM, quaternion };
}

function poseDifference(actual, expected) {
  const a = vector(actual && actual.positionM, "actual.positionM");
  const b = vector(expected && expected.positionM, "expected.positionM");
  const distanceM = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const qa = actual && actual.quaternion;
  const qb = expected && expected.quaternion;
  if (!Array.isArray(qa) || !Array.isArray(qb) || qa.length !== 4 || qb.length !== 4
    || !qa.concat(qb).every(Number.isFinite)) throw new Error("Camera quaternion comparison requires two finite four-component quaternions.");
  const na = Math.hypot(...qa), nb = Math.hypot(...qb);
  if (na < 1e-8 || nb < 1e-8) throw new Error("Camera quaternion cannot be zero.");
  const dot = Math.min(1, Math.abs(qa.reduce((sum, value, index) => sum + value / na * (qb[index] / nb), 0)));
  return { positionM: distanceM, angleDeg: 2 * Math.acos(dot) * 180 / Math.PI };
}

function safeEvidencePath(repositoryRoot, relativePath) {
  if (typeof relativePath !== "string" || !relativePath.trim()) throw new Error("Calibration screenshot path is missing.");
  const absolute = path.resolve(repositoryRoot, relativePath);
  const relative = path.relative(repositoryRoot, absolute);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Calibration screenshot path escapes the repository.");
  return absolute;
}

function validateCalibrationDocument(document, options = {}) {
  const errors = [];
  const repositoryRoot = path.resolve(options.repositoryRoot || path.resolve(__dirname, "../.."));
  const plan = options.plan;
  const targetUrl = options.targetUrl;
  if (!document || document.schema !== PRESET_SCHEMA) errors.push("Unsupported camera preset schema.");
  if (!document || !CALIBRATION_COMPATIBLE_RELEASES.includes(document.runtimeRelease)) {
    errors.push("Camera presets must originate from a verified compatible runtime release (" + CALIBRATION_COMPATIBLE_RELEASES.join(", ") + ").");
  }
  if (!document || document.targetUrl !== targetUrl) errors.push("Camera preset target URL does not exactly match the campaign target.");
  if (!plan || !document || document.planSha256 !== fingerprintPlan(plan)) errors.push("Camera preset plan fingerprint does not match the guided-viewpoint plan.");
  const expectedIds = plan && Array.isArray(plan.viewpoints) ? plan.viewpoints.slice().sort((a,b)=>a.sequence-b.sequence).map(item=>item.id) : [];
  const entries = document && Array.isArray(document.viewpoints) ? document.viewpoints : [];
  const actualIds = entries.map(item => item && item.id);
  if (JSON.stringify(actualIds) !== JSON.stringify(expectedIds)) errors.push("Camera presets must contain every guided viewpoint exactly once and in plan order.");
  for (const entry of entries) {
    const prefix = "Viewpoint " + String(entry && entry.id || "(unknown)") + ": ";
    try {
      if (!entry || !entry.pose) throw new Error("pose is missing.");
      vector(entry.pose.positionM, "positionM");
      vector(entry.pose.targetM, "targetM");
      vector(entry.pose.upM, "upM");
      if (!Array.isArray(entry.pose.quaternion) || entry.pose.quaternion.length !== 4 || !entry.pose.quaternion.every(Number.isFinite)) throw new Error("quaternion must contain four finite numbers.");
      const target = vector(entry.pose.targetM, "targetM");
      const origin = vector(entry.pose.positionM, "positionM");
      if (Math.hypot(...target.map((v,i)=>v-origin[i])) < 1e-6) throw new Error("targetM must differ from positionM.");
      if (!entry.framing || entry.framing.operatorApproved !== true) throw new Error("framing has not been explicitly approved by an operator.");
      if (typeof entry.framing.approvalNote !== "string" || entry.framing.approvalNote.trim().length < 8) throw new Error("framing approval note must contain at least eight characters.");
      if (!Array.isArray(entry.framing.landmarks) || !entry.framing.landmarks.length) throw new Error("at least one framing landmark is required.");
      for (const landmark of entry.framing.landmarks) vector(landmark && landmark.positionM, "landmark.positionM");
      if (!entry.evidence || !/^[a-f0-9]{64}$/i.test(entry.evidence.screenshotSha256 || "")) throw new Error("calibration screenshot SHA-256 is missing or malformed.");
      const screenshot = safeEvidencePath(repositoryRoot, entry.evidence.screenshotPath);
      if (!fs.existsSync(screenshot)) throw new Error("calibration screenshot is missing: " + entry.evidence.screenshotPath);
      const actualHash = crypto.createHash("sha256").update(fs.readFileSync(screenshot)).digest("hex");
      if (actualHash !== entry.evidence.screenshotSha256.toLowerCase()) throw new Error("calibration screenshot hash does not match.");
    } catch (error) {
      errors.push(prefix + String(error && error.message || error));
    }
  }
  if (errors.length) {
    const error = new Error("Camera calibration is not usable: " + errors.join(" "));
    error.validationErrors = errors;
    throw error;
  }
  return { ok: true, viewpointCount: entries.length, planSha256: document.planSha256 };
}

function loadCalibration(file, options = {}) {
  const absolute = path.resolve(file);
  const document = JSON.parse(fs.readFileSync(absolute, "utf8"));
  validateCalibrationDocument(document, options);
  return document;
}

module.exports = {
  PRESET_SCHEMA, RUNTIME_RELEASE, CALIBRATION_COMPATIBLE_RELEASES, fingerprintPlan, vector,
  poseFromSnapshot, poseDifference, safeEvidencePath,
  validateCalibrationDocument, loadCalibration
};
