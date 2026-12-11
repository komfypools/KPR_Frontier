#!/usr/bin/env node
"use strict";

// Minimal stdio MCP server for archived KEPLER REACH SpaceTool reports.
// It deliberately reads only docs/reports/spatial/ inside this repository.
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const { validate, compare } = require("./report-tool.cjs");

const ROOT = path.resolve(__dirname, "../..");
const REPORT_DIR = path.resolve(ROOT, "docs/reports/spatial");
const PROTOCOL_VERSION = "2024-11-05";

function reportPath(relative) {
  if (typeof relative !== "string" || !relative.trim()) throw new Error("report_path is required");
  const full = path.resolve(ROOT, relative);
  if (full !== REPORT_DIR && !full.startsWith(REPORT_DIR + path.sep)) {
    throw new Error("Reports must be inside docs/reports/spatial/");
  }
  if (path.extname(full).toLowerCase() !== ".json") throw new Error("Report path must end in .json");
  const realDirectory = fs.realpathSync(REPORT_DIR);
  const realFile = fs.realpathSync(full);
  if (realFile !== realDirectory && !realFile.startsWith(realDirectory + path.sep)) {
    throw new Error("Report symlinks must resolve inside docs/reports/spatial/");
  }
  return realFile;
}
function readReport(relative) {
  const full = reportPath(relative);
  return JSON.parse(fs.readFileSync(full, "utf8"));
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
const TOOLS = [
  { name: "spacetool_list_reports", description: "List archived SpaceTool JSON reports committed under docs/reports/spatial/.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "spacetool_get_latest_report", description: "Retrieve and validate the newest archived live SpaceTool report without needing to know its filename.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "spacetool_compare_latest_reports", description: "Compare the two newest archived SpaceTool reports by stable finding identity.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "spacetool_get_report", description: "Read one archived SpaceTool report. The path must be inside docs/reports/spatial/.", inputSchema: { type: "object", properties: { report_path: { type: "string" } }, required: ["report_path"], additionalProperties: false } },
  { name: "spacetool_validate_report", description: "Validate an archived report against the SpaceTool report contract and coverage safeguards.", inputSchema: { type: "object", properties: { report_path: { type: "string" } }, required: ["report_path"], additionalProperties: false } },
  { name: "spacetool_compare_reports", description: "Compare two archived reports by stable finding identity; returns added, resolved and persisting findings.", inputSchema: { type: "object", properties: { previous_report: { type: "string" }, current_report: { type: "string" } }, required: ["previous_report", "current_report"], additionalProperties: false } }
];
function callTool(name, args) {
  if (name === "spacetool_list_reports") return textResult(listReports());
  if (name === "spacetool_get_latest_report") {
    const latest = latestReports(1)[0];
    if (!latest) return textResult({ error: "No archived SpaceTool reports are available yet." }, true);
    const report = readReport(latest.path);
    const errors = validate(report);
    return textResult({ path: latest.path, report, validation: { valid: errors.length === 0, errors } }, errors.length > 0);
  }
  if (name === "spacetool_compare_latest_reports") {
    const latest = latestReports(2);
    if (latest.length < 2) return textResult({ error: "At least two archived SpaceTool reports are required for a comparison.", available: latest.length }, true);
    const current = readReport(latest[0].path), previous = readReport(latest[1].path);
    const errors = [...validate(previous).map(x => "previous: " + x), ...validate(current).map(x => "current: " + x)];
    if (errors.length) return textResult({ valid: false, errors, previous: latest[1].path, current: latest[0].path }, true);
    return textResult({ previous: latest[1].path, current: latest[0].path, comparison: compare(previous, current) });
  }
  if (name === "spacetool_get_report") {
    const report = readReport(args.report_path);
    const errors = validate(report);
    return textResult({ report, validation: { valid: errors.length === 0, errors } }, errors.length > 0);
  }
  if (name === "spacetool_validate_report") {
    const report = readReport(args.report_path);
    const errors = validate(report);
    return textResult({ valid: errors.length === 0, errors, status: report.status, inspected: report.counts && report.counts.inspected, findings: report.findings && report.findings.length, coverage: report.coverage }, errors.length > 0);
  }
  if (name === "spacetool_compare_reports") {
    const previous = readReport(args.previous_report);
    const current = readReport(args.current_report);
    const errors = [...validate(previous).map(x => "previous: " + x), ...validate(current).map(x => "current: " + x)];
    if (errors.length) return textResult({ valid: false, errors }, true);
    return textResult(compare(previous, current));
  }
  throw new Error("Unknown tool: " + name);
}
function respond(message) {
  if (!message || typeof message !== "object" || Array.isArray(message)) return null;
  if (message.method === "notifications/initialized" || message.method === "notifications/cancelled") return null;
  const id = Object.prototype.hasOwnProperty.call(message, "id") ? message.id : undefined;
  const reply = (result) => ({ jsonrpc: "2.0", id, result });
  const error = (code, text) => ({ jsonrpc: "2.0", id, error: { code, message: text } });
  try {
    if (message.method === "initialize") {
      return reply({ protocolVersion: PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo: { name: "kepler-reach-spacetool", version: "1.0.0" } });
    }
    if (message.method === "ping") return reply({});
    if (message.method === "tools/list") return reply({ tools: TOOLS });
    if (message.method === "tools/call") {
      const params = message.params || {};
      try { return reply(callTool(params.name, params.arguments || {})); }
      catch (e) { return reply(textResult({ error: e.message }, true)); }
    }
    if (id !== undefined) return error(-32601, "Method not found: " + message.method);
  } catch (e) {
    return error(-32603, e.message || String(e));
  }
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
