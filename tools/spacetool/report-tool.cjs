#!/usr/bin/env node
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const EXPECTED_SCHEMA = "kepler-spatial-inspection/2";
function fail(message) { console.error("SpaceTool report error: " + message); process.exitCode = 1; }
function readJson(file) {
  const full = path.resolve(file);
  let value;
  try { value = JSON.parse(fs.readFileSync(full, "utf8")); }
  catch (error) { throw new Error(full + ": " + error.message); }
  return value;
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
    if (!f || typeof f !== "object") errors.push("findings[" + i + "] must be an object");
    else {
      if (!["info","warning","error"].includes(f.severity)) errors.push("findings[" + i + "].severity is invalid");
      if (typeof f.code !== "string" || !f.code) errors.push("findings[" + i + "].code is required");
      if (typeof f.message !== "string") errors.push("findings[" + i + "].message must be a string");
      if (!f.evidence || typeof f.evidence !== "object" || Array.isArray(f.evidence)) errors.push("findings[" + i + "].evidence must be an object");
    }
  });
  if (report.coverage && report.coverage.complete === true && report.coverage.meshLevelConfirmation !== true) {
    errors.push("coverage cannot be complete without meshLevelConfirmation=true");
  }
  if (report.coverage && report.coverage.registeredInventoryOnly === true && report.coverage.complete === true) {
    errors.push("registered-inventory-only reports cannot claim complete coverage");
  }
  return errors;
}
function stableFindingKey(f) {
  const ev = f.evidence || {};
  const ids = [];
  if (ev.id) ids.push(String(ev.id));
  if (ev.a && ev.a.id) ids.push(String(ev.a.id));
  if (ev.b && ev.b.id) ids.push(String(ev.b.id));
  if (ids.length) ids.sort();
  const raw = JSON.stringify([f.code, ids, ev.feature || null]);
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 16);
}
function compare(oldReport, newReport) {
  const oldMap = new Map((oldReport.findings || []).map(f => [stableFindingKey(f), f]));
  const newMap = new Map((newReport.findings || []).map(f => [stableFindingKey(f), f]));
  const added = [], resolved = [], persisting = [];
  for (const [key, f] of newMap) (oldMap.has(key) ? persisting : added).push({ key, code: f.code, severity: f.severity, message: f.message });
  for (const [key, f] of oldMap) if (!newMap.has(key)) resolved.push({ key, code: f.code, severity: f.severity, message: f.message });
  return {
    schema: "kepler-spatial-report-diff/1",
    previousStatus: oldReport.status,
    currentStatus: newReport.status,
    previousInspected: oldReport.counts && oldReport.counts.inspected,
    currentInspected: newReport.counts && newReport.counts.inspected,
    coverage: { previous: oldReport.coverage || null, current: newReport.coverage || null },
    added, resolved, persisting,
    summary: { added: added.length, resolved: resolved.length, persisting: persisting.length }
  };
}
function usage() {
  console.log("Usage:\n  node tools/spacetool/report-tool.cjs validate <report.json>\n  node tools/spacetool/report-tool.cjs compare <previous.json> <current.json>");
}
function main(argv) {
  const [command, ...args] = argv;
  if (command === "validate" && args.length === 1) {
    const report = readJson(args[0]); const errors = validate(report);
    if (errors.length) { errors.forEach(fail); return; }
    console.log("VALID " + EXPECTED_SCHEMA + " · " + report.status + " · " + report.findings.length + " findings · " + report.counts.inspected + " inspected objects");
    if (report.coverage.complete !== true) console.log("NOTE: coverage is explicitly incomplete; do not interpret as a clean full-world audit.");
    return;
  }
  if (command === "compare" && args.length === 2) {
    const oldReport = readJson(args[0]), newReport = readJson(args[1]);
    const errors = [...validate(oldReport).map(x => "previous: " + x), ...validate(newReport).map(x => "current: " + x)];
    if (errors.length) { errors.forEach(fail); return; }
    console.log(JSON.stringify(compare(oldReport, newReport), null, 2)); return;
  }
  usage(); process.exitCode = 2;
}
if (require.main === module) { try { main(process.argv.slice(2)); } catch (error) { fail(error.message); } }
module.exports = { validate, compare, stableFindingKey };
