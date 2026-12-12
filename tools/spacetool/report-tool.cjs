#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const EXPECTED_SCHEMA = "kepler-spatial-inspection/2";
const ACCEPTED_SCHEMA = "kepler-spatial-accepted-conditions/1";
function fail(message) { console.error("SpaceTool report error: " + message); process.exitCode = 1; }
function readJson(file) {
  const full = path.resolve(file);
  try { return JSON.parse(fs.readFileSync(full, "utf8")); }
  catch (error) { throw new Error(full + ": " + error.message); }
}
function validate(report) {
  const errors = [];
  if (!report || typeof report !== "object" || Array.isArray(report)) return ["root must be a JSON object"];
  if (report.schema !== EXPECTED_SCHEMA) errors.push("schema must equal " + EXPECTED_SCHEMA);
  for (const key of ["status","scope","coordinateFrame"]) if (typeof report[key] !== "string" || !report[key]) errors.push(key + " must be a non-empty string");
  for (const key of ["counts","auditCounts","registrationAudit","coverage"]) if (!report[key] || typeof report[key] !== "object" || Array.isArray(report[key])) errors.push(key + " must be an object");
  for (const key of ["checks","findings","objects","limitations"]) if (!Array.isArray(report[key])) errors.push(key + " must be an array");
  if (report.counts && typeof report.counts === "object") {
    for (const key of ["inspected","activeWorldEntities","railway","spaceport","settlement","buildings","solidColliders","walkableSurfaces"]) {
      if (!Number.isFinite(report.counts[key]) || report.counts[key] < 0) errors.push("counts." + key + " must be a non-negative number");
    }
  }
  if (Array.isArray(report.findings)) report.findings.forEach((f, i) => {
    if (!f || typeof f !== "object" || Array.isArray(f)) errors.push("findings[" + i + "] must be an object");
    else {
      if (!["info","warning","error"].includes(f.severity)) errors.push("findings[" + i + "].severity is invalid");
      if (typeof f.code !== "string" || !f.code) errors.push("findings[" + i + "].code is required");
      if (typeof f.message !== "string") errors.push("findings[" + i + "].message must be a string");
      if (!f.evidence || typeof f.evidence !== "object" || Array.isArray(f.evidence)) errors.push("findings[" + i + "].evidence must be an object");
    }
  });
  if (report.coverage && typeof report.coverage === "object") {
    if (report.coverage.complete === true && report.coverage.meshLevelConfirmation !== true) errors.push("coverage cannot be complete without meshLevelConfirmation=true");
    if (report.coverage.registeredInventoryOnly === true && report.coverage.complete === true) errors.push("registered-inventory-only reports cannot claim complete coverage");
  }
  return errors;
}
function validateAcceptedConditions(document) {
  const errors = [];
  if (!document || typeof document !== "object" || Array.isArray(document)) return ["root must be a JSON object"];
  if (document.schema !== ACCEPTED_SCHEMA) errors.push("schema must equal " + ACCEPTED_SCHEMA);
  if (!Array.isArray(document.conditions)) errors.push("conditions must be an array");
  if (Array.isArray(document.conditions)) document.conditions.forEach((c, i) => {
    const p = "conditions[" + i + "]";
    if (!c || typeof c !== "object" || Array.isArray(c)) { errors.push(p + " must be an object"); return; }
    for (const k of ["id","code","rationale","evidence","acceptedAt","reviewAt","expiresAt","owner"]) {
      if (typeof c[k] !== "string" || !c[k].trim()) errors.push(p + "." + k + " must be a non-empty string");
    }
    for (const k of ["acceptedAt","reviewAt","expiresAt"]) {
      if (typeof c[k] === "string" && (!Number.isFinite(Date.parse(c[k])) || !/^\\d{4}-\\d{2}-\\d{2}T/.test(c[k]))) errors.push(p + "." + k + " must be an ISO-8601 timestamp");
    }
    if (c.findingKey != null && typeof c.findingKey !== "string") errors.push(p + ".findingKey must be a string when supplied");
    if (c.evidenceId != null && typeof c.evidenceId !== "string") errors.push(p + ".evidenceId must be a string when supplied");
    if (c.feature != null && typeof c.feature !== "string") errors.push(p + ".feature must be a string when supplied");
    if (!c.findingKey && !c.evidenceId) errors.push(p + " must identify a finding with findingKey or evidenceId");
    if (Date.parse(c.acceptedAt) > Date.parse(c.reviewAt)) errors.push(p + ".acceptedAt must not be later than reviewAt");
    if (Date.parse(c.reviewAt) > Date.parse(c.expiresAt)) errors.push(p + ".reviewAt must not be later than expiresAt");
  });
  return errors;
}
function normalizeTransientIdentity(value) {
  if (typeof value === "string") return value.replace(/collider:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "collider:<runtime>");
  if (Array.isArray(value)) return value.map(normalizeTransientIdentity);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalizeTransientIdentity(item)]));
  return value;
}
function evidenceIdentity(f) {
  const ev = f.evidence || {};
  const ids = [ev.id, ev.a && ev.a.id, ev.b && ev.b.id].filter(Boolean).map(value => normalizeTransientIdentity(String(value))).sort();
  if (ids.length) return { ids, feature: ev.feature || null };
  const names = [ev.name, ev.a && ev.a.name, ev.b && ev.b.name].filter(Boolean).map(String).sort();
  const semantic = [ev.identity, ev.kind, ev.category].filter(Boolean).map(String);
  // A message fallback prevents unrelated anonymous findings with the same code collapsing together.
  return { names, semantic, feature: ev.feature || null, ...(names.length || semantic.length ? {} : { message: f.message || "" }) };
}
function stableFindingKey(f) {
  const raw = JSON.stringify([f.code, evidenceIdentity(f)]);
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
}
function findingFingerprint(f) {
  return JSON.stringify(normalizeTransientIdentity([f.severity || "", f.message || "", f.evidence || {}]));
}
function groupFindings(findings) {
  const groups = new Map();
  for (const f of findings || []) {
    const key = stableFindingKey(f);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  for (const values of groups.values()) values.sort((a,b) => findingFingerprint(a).localeCompare(findingFingerprint(b)));
  return groups;
}
function coverageRegression(oldReport, newReport) {
  const reasons = [];
  const oldCoverage = oldReport.coverage || {}, newCoverage = newReport.coverage || {};
  if (oldCoverage.complete === true && newCoverage.complete !== true) reasons.push("complete coverage was lost");
  if (oldCoverage.meshLevelConfirmation === true && newCoverage.meshLevelConfirmation !== true) reasons.push("mesh-level confirmation was lost");
  if (oldCoverage.registeredInventoryOnly !== true && newCoverage.registeredInventoryOnly === true) reasons.push("inspection regressed to registered-inventory-only");
  for (const key of ["inspected","activeWorldEntities","solidColliders","walkableSurfaces"]) {
    const before = oldReport.counts && oldReport.counts[key], after = newReport.counts && newReport.counts[key];
    if (Number.isFinite(before) && Number.isFinite(after) && after < before) reasons.push("counts." + key + " decreased from " + before + " to " + after);
  }
  return { regressed: reasons.length > 0, reasons };
}
function acceptedMatch(f, key, conditions, now) {
  const ev = f.evidence || {};
  for (const condition of conditions || []) {
    const matchesKey = condition.findingKey && condition.findingKey === key;
    const hasSelector = Boolean(condition.evidenceId || condition.feature);
    const matchesSelector = hasSelector && condition.code === f.code &&
      (!condition.evidenceId || condition.evidenceId === ev.id) &&
      (!condition.feature || condition.feature === ev.feature);
    if (!matchesKey && !matchesSelector) continue;
    const expired = Date.parse(condition.expiresAt) <= now;
    const reviewDue = Date.parse(condition.reviewAt) <= now;
    return { id: condition.id, rationale: condition.rationale, owner: condition.owner, status: expired ? "EXPIRED" : reviewDue ? "REVIEW_DUE" : "ACCEPTED", expiresAt: condition.expiresAt, reviewAt: condition.reviewAt };
  }
  return null;
}
function compare(oldReport, newReport, options = {}) {
  const oldGroups = groupFindings(oldReport.findings || []);
  const newGroups = groupFindings(newReport.findings || []);
  const regression = coverageRegression(oldReport, newReport);
  const now = options.now == null ? Date.now() : new Date(options.now).getTime();
  const conditions = options.acceptedConditions || [];
  const added = [], resolved = [], unverified = [], persisting = [], severityChanges = [], messageChanges = [];
  const keys = new Set([...oldGroups.keys(), ...newGroups.keys()]);
  for (const key of keys) {
    const before = oldGroups.get(key) || [], after = newGroups.get(key) || [];
    const shared = Math.min(before.length, after.length);
    for (let i = 0; i < shared; i++) {
      const previous = before[i], current = after[i];
      const item = { key, code: current.code, severity: current.severity, message: current.message, previousSeverity: previous.severity, previousMessage: previous.message };
      const acceptedCondition = acceptedMatch(current, key, conditions, now);
      if (acceptedCondition) item.acceptedCondition = acceptedCondition;
      persisting.push(item);
      if (previous.severity !== current.severity) severityChanges.push({ key, code: current.code, from: previous.severity, to: current.severity, acceptedCondition });
      if (normalizeTransientIdentity(previous.message || "") !== normalizeTransientIdentity(current.message || "")) messageChanges.push({ key, code: current.code, from: previous.message, to: current.message });
    }
    for (let i = shared; i < after.length; i++) {
      const f = after[i], item = { key, code: f.code, severity: f.severity, message: f.message };
      const acceptedCondition = acceptedMatch(f, key, conditions, now);
      if (acceptedCondition) item.acceptedCondition = acceptedCondition;
      added.push(item);
    }
    for (let i = shared; i < before.length; i++) {
      const f = before[i], item = { key, code: f.code, severity: f.severity, message: f.message };
      if (regression.regressed) unverified.push(item); else resolved.push(item);
    }
  }
  const countKeys = new Set([...Object.keys(oldReport.counts || {}), ...Object.keys(newReport.counts || {})]);
  const countDelta = {};
  for (const key of countKeys) {
    const a = oldReport.counts && oldReport.counts[key], b = newReport.counts && newReport.counts[key];
    if (Number.isFinite(a) || Number.isFinite(b)) countDelta[key] = { previous: Number.isFinite(a) ? a : null, current: Number.isFinite(b) ? b : null, delta: Number.isFinite(a) && Number.isFinite(b) ? b - a : null };
  }
  return {
    schema: "kepler-spatial-report-diff/2",
    previousStatus: oldReport.status, currentStatus: newReport.status,
    previousInspected: oldReport.counts && oldReport.counts.inspected,
    currentInspected: newReport.counts && newReport.counts.inspected,
    countDelta,
    coverage: { previous: oldReport.coverage || null, current: newReport.coverage || null, regressed: regression.regressed, regressionReasons: regression.reasons },
    added, resolved, unverified, persisting, severityChanges, messageChanges,
    summary: {
      added: added.length, resolved: resolved.length, unverified: unverified.length, persisting: persisting.length,
      severityChanged: severityChanges.length, messageChanged: messageChanges.length,
      accepted: [...added, ...persisting].filter(x => x.acceptedCondition && x.acceptedCondition.status === "ACCEPTED").length,
      acceptedReviewDue: [...added, ...persisting].filter(x => x.acceptedCondition && x.acceptedCondition.status === "REVIEW_DUE").length,
      acceptedExpired: [...added, ...persisting].filter(x => x.acceptedCondition && x.acceptedCondition.status === "EXPIRED").length
    }
  };
}
function usage() {
  console.log("Usage:\n  node tools/spacetool/report-tool.cjs validate <report.json>\n  node tools/spacetool/report-tool.cjs validate-accepted <accepted-conditions.json>\n  node tools/spacetool/report-tool.cjs compare <previous.json> <current.json> [accepted-conditions.json]");
}
function main(argv) {
  const [command, ...args] = argv;
  if (command === "validate" && args.length === 1) {
    const report = readJson(args[0]), errors = validate(report);
    if (errors.length) { errors.forEach(fail); return; }
    console.log("VALID " + EXPECTED_SCHEMA + " · " + report.status + " · " + report.findings.length + " findings · " + report.counts.inspected + " inspected objects");
    if (report.coverage.complete !== true) console.log("NOTE: coverage is explicitly incomplete; do not interpret as a clean full-world audit.");
    return;
  }
  if (command === "validate-accepted" && args.length === 1) {
    const doc = readJson(args[0]), errors = validateAcceptedConditions(doc);
    if (errors.length) { errors.forEach(fail); return; }
    console.log("VALID " + ACCEPTED_SCHEMA + " · " + doc.conditions.length + " accepted conditions");
    return;
  }
  if (command === "compare" && (args.length === 2 || args.length === 3)) {
    const oldReport = readJson(args[0]), newReport = readJson(args[1]);
    const errors = [...validate(oldReport).map(x => "previous: " + x), ...validate(newReport).map(x => "current: " + x)];
    let acceptedConditions = [];
    if (args[2]) {
      const doc = readJson(args[2]), acceptedErrors = validateAcceptedConditions(doc);
      errors.push(...acceptedErrors.map(x => "accepted conditions: " + x));
      acceptedConditions = doc.conditions || [];
    }
    if (errors.length) { errors.forEach(fail); return; }
    console.log(JSON.stringify(compare(oldReport, newReport, { acceptedConditions }), null, 2)); return;
  }
  usage(); process.exitCode = 2;
}
if (require.main === module) { try { main(process.argv.slice(2)); } catch (error) { fail(error.message); } }
module.exports = { validate, compare, stableFindingKey, validateAcceptedConditions, coverageRegression };
