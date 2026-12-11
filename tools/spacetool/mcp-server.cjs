#!/usr/bin/env node
"use strict";

// Read-only stdio MCP server for archived KEPLER REACH SpaceTool reports.
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const { validate, compare, validateAcceptedConditions } = require("./report-tool.cjs");

const ROOT = path.resolve(__dirname, "../..");
const REPORT_DIR = path.resolve(ROOT, "docs/reports/spatial");
const ACCEPTED_FILE = path.resolve(ROOT, "docs/spacetool/accepted-conditions.json");
const PROTOCOL_VERSION = "2024-11-05";

function safeFile(relative, allowedDirectory, label) {
  if (typeof relative !== "string" || !relative.trim()) throw new Error(label + " path is required");
  const full = path.resolve(ROOT, relative);
  if (full !== allowedDirectory && !full.startsWith(allowedDirectory + path.sep)) throw new Error(label + " must be inside " + path.relative(ROOT, allowedDirectory) + "/");
  if (path.extname(full).toLowerCase() !== ".json") throw new Error(label + " path must end in .json");
  const realDirectory = fs.realpathSync(allowedDirectory);
  const realFile = fs.realpathSync(full);
  if (realFile !== realDirectory && !realFile.startsWith(realDirectory + path.sep)) throw new Error(label + " symlinks must resolve inside the permitted directory");
  if (!fs.statSync(realFile).isFile()) throw new Error(label + " path must identify a file");
  return realFile;
}
function reportPath(relative) { return safeFile(relative, REPORT_DIR, "Reports"); }
function readReport(relative) { return JSON.parse(fs.readFileSync(reportPath(relative), "utf8")); }
function readAccepted(relative = path.relative(ROOT, ACCEPTED_FILE)) {
  const full = safeFile(relative, path.dirname(ACCEPTED_FILE), "Accepted-condition register");
  const document = JSON.parse(fs.readFileSync(full, "utf8"));
  const errors = validateAcceptedConditions(document);
  if (errors.length) throw new Error("Invalid accepted-condition register: " + errors.join("; "));
  return document;
}
function listReports() {
  if (!fs.existsSync(REPORT_DIR)) return [];
  return fs.readdirSync(REPORT_DIR, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.toLowerCase().endsWith(".json"))
    .map(entry => ({ path: "docs/reports/spatial/" + entry.name, bytes: fs.statSync(path.join(REPORT_DIR, entry.name)).size }))
    .sort((a,b) => a.path.localeCompare(b.path));
}
function latestReports(limit = 1) {
  return listReports().slice(-Math.max(1, Math.min(Number(limit) || 1, 2))).reverse();
}
function textResult(value, isError = false) {
  return { content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }], isError };
}
function assertArgs(args, required, optional = []) {
  if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("Tool arguments must be an object");
  const allowed = new Set([...required, ...optional]);
  for (const key of required) if (typeof args[key] !== "string" || !args[key].trim()) throw new Error(key + " is required and must be a non-empty string");
  for (const key of Object.keys(args)) if (!allowed.has(key)) throw new Error("Unexpected argument: " + key);
}
const TOOLS = [
  { name: "spacetool_list_reports", description: "List archived SpaceTool JSON reports committed under docs/reports/spatial/.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "spacetool_get_latest_report", description: "Retrieve and validate the newest archived live SpaceTool report.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "spacetool_compare_latest_reports", description: "Compare the two newest archived reports. Findings are multiplicity-aware; missing findings are unverified rather than resolved when coverage regresses.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "spacetool_get_report", description: "Read one archived report. The path must be inside docs/reports/spatial/.", inputSchema: { type: "object", properties: { report_path: { type: "string" } }, required: ["report_path"], additionalProperties: false } },
  { name: "spacetool_validate_report", description: "Validate report structure and safeguards against false complete-coverage claims.", inputSchema: { type: "object", properties: { report_path: { type: "string" } }, required: ["report_path"], additionalProperties: false } },
  { name: "spacetool_compare_reports", description: "Compare two archived reports by stable finding identity, preserving duplicates and coverage regressions.", inputSchema: { type: "object", properties: { previous_report: { type: "string" }, current_report: { type: "string" } }, required: ["previous_report", "current_report"], additionalProperties: false } },
  { name: "spacetool_get_accepted_conditions", description: "Read the explicit time-bounded accepted-condition register. Accepted conditions annotate findings; they never suppress them.", inputSchema: { type: "object", properties: {}, additionalProperties: false } }
];
function callTool(name, args) {
  if (name === "spacetool_list_reports") { assertArgs(args, []); return textResult(listReports()); }
  if (name === "spacetool_get_accepted_conditions") { assertArgs(args, []); return textResult(readAccepted()); }
  if (name === "spacetool_get_latest_report") {
    assertArgs(args, []);
    const latest = latestReports(1)[0];
    if (!latest) return textResult({ error: "No archived SpaceTool reports are available yet." }, true);
    const report = readReport(latest.path), errors = validate(report);
    return textResult({ path: latest.path, report, validation: { valid: errors.length === 0, errors } }, errors.length > 0);
  }
  if (name === "spacetool_compare_latest_reports") {
    assertArgs(args, []);
    const latest = latestReports(2);
    if (latest.length < 2) return textResult({ error: "At least two archived SpaceTool reports are required for a comparison.", available: latest.length }, true);
    const current = readReport(latest[0].path), previous = readReport(latest[1].path);
    const errors = [...validate(previous).map(x => "previous: " + x), ...validate(current).map(x => "current: " + x)];
    if (errors.length) return textResult({ valid: false, errors, previous: latest[1].path, current: latest[0].path }, true);
    const accepted = readAccepted();
    return textResult({ previous: latest[1].path, current: latest[0].path, comparison: compare(previous, current, { acceptedConditions: accepted.conditions }) });
  }
  if (name === "spacetool_get_report") {
    assertArgs(args, ["report_path"]);
    const report = readReport(args.report_path), errors = validate(report);
    return textResult({ report, validation: { valid: errors.length === 0, errors } }, errors.length > 0);
  }
  if (name === "spacetool_validate_report") {
    assertArgs(args, ["report_path"]);
    const report = readReport(args.report_path), errors = validate(report);
    return textResult({ valid: errors.length === 0, errors, status: report.status, inspected: report.counts && report.counts.inspected, findings: report.findings && report.findings.length, coverage: report.coverage }, errors.length > 0);
  }
  if (name === "spacetool_compare_reports") {
    assertArgs(args, ["previous_report", "current_report"]);
    const previous = readReport(args.previous_report), current = readReport(args.current_report);
    const errors = [...validate(previous).map(x => "previous: " + x), ...validate(current).map(x => "current: " + x)];
    if (errors.length) return textResult({ valid: false, errors }, true);
    const accepted = readAccepted();
    return textResult(compare(previous, current, { acceptedConditions: accepted.conditions }));
  }
  throw new Error("Unknown tool: " + name);
}
function respond(message) {
  if (!message || typeof message !== "object" || Array.isArray(message) || message.jsonrpc !== "2.0") {
    return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } };
  }
  if (message.method === "notifications/initialized" || message.method === "notifications/cancelled") return null;
  const hasId = Object.prototype.hasOwnProperty.call(message, "id");
  const id = hasId ? message.id : undefined;
  const reply = result => ({ jsonrpc: "2.0", id, result });
  const error = (code, text) => ({ jsonrpc: "2.0", id: hasId ? id : null, error: { code, message: text } });
  try {
    if (message.method === "initialize") {
      const requested = message.params && message.params.protocolVersion;
      if (requested && requested !== PROTOCOL_VERSION) return error(-32602, "Unsupported protocol version: " + requested);
      return reply({ protocolVersion: PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo: { name: "kepler-reach-spacetool", version: "1.1.0" } });
    }
    if (message.method === "ping") return reply({});
    if (message.method === "tools/list") return reply({ tools: TOOLS });
    if (message.method === "tools/call") {
      if (!message.params || typeof message.params.name !== "string") return error(-32602, "tools/call requires params.name");
      try { return reply(callTool(message.params.name, message.params.arguments || {})); }
      catch (e) { return reply(textResult({ error: e.message }, true)); }
    }
    if (hasId) return error(-32601, "Method not found: " + message.method);
  } catch (e) { return error(-32603, e.message || String(e)); }
  return null;
}
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", line => {
  if (!line.trim()) return;
  let response;
  try { response = respond(JSON.parse(line)); }
  catch (e) { response = { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }; }
  if (response) process.stdout.write(JSON.stringify(response) + "\n");
});
