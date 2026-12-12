#!/usr/bin/env node
"use strict";

// Read-only MCP stdio server for archived KEPLER REACH SpaceTool evidence.
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const { validate, compare, validateAcceptedConditions } = require("./report-tool.cjs");
const { auditCoverage } = require("./viewpoint-coverage.cjs");

const ROOT = path.resolve(__dirname, "../..");
const REPORT_DIR = path.resolve(ROOT, "docs/reports/spatial");
const ACCEPTED_FILE = path.resolve(ROOT, "docs/spacetool/accepted-conditions.json");
const PLAN_FILE = path.resolve(ROOT, "docs/spacetool/guided-viewpoints-v2.json");
const SERVER_INFO = { name: "kepler-reach-spacetool", version: "1.3.0" };
let protocolEra = null;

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
function readJsonFile(file) { return JSON.parse(fs.readFileSync(file, "utf8")); }
function readAccepted() {
  const full = safeFile(path.relative(ROOT, ACCEPTED_FILE), path.dirname(ACCEPTED_FILE), "Accepted-condition register");
  const document = readJsonFile(full);
  const errors = validateAcceptedConditions(document);
  if (errors.length) throw new Error("Invalid accepted-condition register: " + errors.join("; "));
  return document;
}
function listReports() {
  if (!fs.existsSync(REPORT_DIR)) return [];
  return fs.readdirSync(REPORT_DIR, { withFileTypes: true })
    .filter(entry => entry.isFile() && /^haven-spatial-.*\.json$/i.test(entry.name))
    .map(entry => ({ path: "docs/reports/spatial/" + entry.name, bytes: fs.statSync(path.join(REPORT_DIR, entry.name)).size }))
    .sort((a, b) => a.path.localeCompare(b.path));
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
  { name: "spacetool_compare_latest_reports", description: "Compare the two newest archived reports; coverage regressions make missing findings unverified, not resolved.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "spacetool_get_report", description: "Read one archived report. The path must be inside docs/reports/spatial/.", inputSchema: { type: "object", properties: { report_path: { type: "string" } }, required: ["report_path"], additionalProperties: false } },
  { name: "spacetool_validate_report", description: "Validate report structure and safeguards against false complete-coverage claims.", inputSchema: { type: "object", properties: { report_path: { type: "string" } }, required: ["report_path"], additionalProperties: false } },
  { name: "spacetool_compare_reports", description: "Compare two archived reports by stable finding identity, preserving duplicate finding occurrences and coverage regressions.", inputSchema: { type: "object", properties: { previous_report: { type: "string" }, current_report: { type: "string" } }, required: ["previous_report", "current_report"], additionalProperties: false } },
  { name: "spacetool_get_accepted_conditions", description: "Read the time-bounded accepted-condition register. Accepted conditions annotate findings; they never suppress them.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
  { name: "spacetool_audit_viewpoint_coverage", description: "Audit the six guided viewpoints against archived reports, measured camera poses and screenshot SHA-256 evidence. Read-only; does not capture or move the live camera.", inputSchema: { type: "object", properties: {}, additionalProperties: false } }
];
const RESOURCES = [
  { uri: "spacetool://reports", name: "Archived SpaceTool reports", description: "Index of immutable JSON report captures.", mimeType: "application/json" },
  { uri: "spacetool://viewpoints/plan", name: "Guided viewpoint plan", description: "The six required guided inspection viewpoints.", mimeType: "application/json" },
  { uri: "spacetool://coverage/latest", name: "Latest viewpoint coverage audit", description: "Read-only audit of the latest archived capture for each required viewpoint.", mimeType: "application/json" },
  { uri: "spacetool://accepted-conditions", name: "Accepted-condition register", description: "Time-bounded annotations; entries do not suppress findings.", mimeType: "application/json" }
];
const PROMPTS = [
  { name: "review_latest_spacetool_capture", description: "Review the newest archived SpaceTool report without overstating what its evidence proves.", arguments: [] },
  { name: "assess_guided_viewpoint_coverage", description: "Assess all six guided viewpoints, pose uniqueness, screenshot integrity and outstanding capture gaps.", arguments: [] }
];
function callTool(name, args) {
  if (name === "spacetool_list_reports") { assertArgs(args, []); return textResult(listReports()); }
  if (name === "spacetool_get_accepted_conditions") { assertArgs(args, []); return textResult(readAccepted()); }
  if (name === "spacetool_audit_viewpoint_coverage") { assertArgs(args, []); return textResult(auditCoverage()); }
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
    return textResult({ previous: latest[1].path, current: latest[0].path, comparison: compare(previous, current, { acceptedConditions: readAccepted().conditions }) });
  }
  if (name === "spacetool_get_report" || name === "spacetool_validate_report") {
    assertArgs(args, ["report_path"]);
    const report = readReport(args.report_path), errors = validate(report);
    if (name === "spacetool_get_report") return textResult({ report, validation: { valid: errors.length === 0, errors } }, errors.length > 0);
    return textResult({ valid: errors.length === 0, errors, status: report.status, inspected: report.counts && report.counts.inspected, findings: report.findings && report.findings.length, coverage: report.coverage }, errors.length > 0);
  }
  if (name === "spacetool_compare_reports") {
    assertArgs(args, ["previous_report", "current_report"]);
    const previous = readReport(args.previous_report), current = readReport(args.current_report);
    const errors = [...validate(previous).map(x => "previous: " + x), ...validate(current).map(x => "current: " + x)];
    if (errors.length) return textResult({ valid: false, errors }, true);
    return textResult(compare(previous, current, { acceptedConditions: readAccepted().conditions }));
  }
  throw new Error("Unknown tool: " + name);
}
function readResource(uri) {
  if (uri === "spacetool://reports") return listReports();
  if (uri === "spacetool://viewpoints/plan") return readJsonFile(PLAN_FILE);
  if (uri === "spacetool://coverage/latest") return auditCoverage();
  if (uri === "spacetool://accepted-conditions") return readAccepted();
  const prefix = "spacetool://reports/";
  if (uri.startsWith(prefix)) {
    let name;
    try { name = decodeURIComponent(uri.slice(prefix.length)); } catch (_) { throw new Error("Malformed report resource URI"); }
    if (!name || name !== path.basename(name) || !/^haven-spatial-.*\.json$/i.test(name)) throw new Error("Invalid report resource URI");
    const relative = "docs/reports/spatial/" + name;
    const report = readReport(relative);
    const errors = validate(report);
    return { path: relative, report, validation: { valid: errors.length === 0, errors } };
  }
  throw new Error("Unknown resource: " + uri);
}
function getPrompt(name) {
  if (name === "review_latest_spacetool_capture") return {
    description: "Review the latest archived report. Separate observed facts from inference; explain that schema validity does not prove physical correctness and inventory coverage is incomplete unless explicitly confirmed.",
    messages: [{ role: "user", content: { type: "text", text: "Use the spacetool_get_latest_report tool and inspect its report, validation, findings, coverage limitations and capture metadata. Produce a concise evidence-based review. Do not claim live-world access." } }]
  };
  if (name === "assess_guided_viewpoint_coverage") return {
    description: "Assess the six guided viewpoints using measured poses and screenshot integrity evidence.",
    messages: [{ role: "user", content: { type: "text", text: "Use spacetool_audit_viewpoint_coverage and the guided viewpoint plan resource. Explain missing captures, missing poses, duplicate pose pairs and screenshot integrity. A screenshot hash proves integrity only, and a distinct pose does not prove correct framing." } }]
  };
  throw new Error("Unknown prompt: " + name);
}
function modernMeta(params) {
  const meta = params && params._meta;
  return !!(meta && meta["io.modelcontextprotocol/protocolVersion"] === "2026-07-28");
}
function resultEnvelope(result, modern, cacheable = false) {
  if (!modern) return result;
  return {
    ...result,
    resultType: "complete",
    ...(cacheable ? { ttlMs: 0, cacheScope: "private" } : {}),
    _meta: { ...(result._meta || {}), "io.modelcontextprotocol/serverInfo": SERVER_INFO }
  };
}
function respond(message) {
  if (!message || typeof message !== "object" || Array.isArray(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return { jsonrpc: "2.0", id: message && Object.prototype.hasOwnProperty.call(message, "id") ? message.id : null, error: { code: -32600, message: "Invalid Request" } };
  }
  if (message.method.startsWith("notifications/")) return null;
  const hasId = Object.prototype.hasOwnProperty.call(message, "id");
  const id = hasId ? message.id : undefined;
  const reply = result => ({ jsonrpc: "2.0", id, result });
  const error = (code, text) => ({ jsonrpc: "2.0", id: hasId ? id : null, error: { code, message: text } });
  try {
    if (message.method === "server/discover") {
      const meta = message.params && message.params._meta;
      if (protocolEra === "legacy") return error(-32022, "This stdio connection already negotiated a legacy MCP protocol version.");
      if (!meta || meta["io.modelcontextprotocol/protocolVersion"] !== "2026-07-28" || !meta["io.modelcontextprotocol/clientCapabilities"] || typeof meta["io.modelcontextprotocol/clientCapabilities"] !== "object") return error(-32022, "Unsupported protocol version or missing modern MCP client-capabilities envelope.");
      protocolEra = "modern";
      return reply(resultEnvelope({
        supportedVersions: ["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"],
        capabilities: { tools: {}, resources: { listChanged: false }, prompts: { listChanged: false } },
        instructions: "Read-only KEPLER REACH SpaceTool archive analysis. Live browser capture and camera control are not provided."
      }, true, true));
    }
    const modern = modernMeta(message.params);
    if (modern) {
      if (protocolEra !== "modern") return error(-32022, "Modern MCP requests require a successful server/discover negotiation on this stdio connection.");
      if (!hasId || !message.params._meta["io.modelcontextprotocol/clientCapabilities"] || typeof message.params._meta["io.modelcontextprotocol/clientCapabilities"] !== "object") {
        return error(-32602, "Modern MCP requests require a JSON-RPC id and io.modelcontextprotocol/clientCapabilities.");
      }
    } else if (message.method === "initialize") {
      if (protocolEra === "modern") return error(-32022, "This stdio connection already negotiated the modern MCP protocol.");
      protocolEra = "legacy";
    } else if (protocolEra === "modern" || (protocolEra === null && message.method !== "ping" && hasId)) {
      return error(-32022, "MCP request is missing the negotiated 2026-07-28 protocol metadata envelope or connection discovery.");
    }
    if (message.method === "initialize") {
      const requested = message.params && message.params.protocolVersion;
      const legacyVersions = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
      const negotiated = legacyVersions.includes(requested) ? requested : "2025-11-25";
      return reply({ protocolVersion: negotiated, capabilities: { tools: {}, resources: { subscribe: false, listChanged: false }, prompts: { listChanged: false } }, serverInfo: SERVER_INFO, instructions: "Read-only KEPLER REACH SpaceTool archive analysis." });
    }
    if (message.method === "ping" && !modern) return reply({});
    if (message.method === "tools/list") return reply(resultEnvelope({ tools: TOOLS }, modern, true));
    if (message.method === "tools/call") {
      if (!message.params || typeof message.params.name !== "string") return error(-32602, "tools/call requires params.name");
      try { return reply(resultEnvelope(callTool(message.params.name, message.params.arguments || {}), modern)); }
      catch (e) { return reply(resultEnvelope(textResult({ error: e.message }, true), modern)); }
    }
    if (message.method === "resources/list") return reply(resultEnvelope({ resources: [...RESOURCES, ...listReports().map(item => ({ uri: "spacetool://reports/" + encodeURIComponent(path.basename(item.path)), name: path.basename(item.path), description: "Archived SpaceTool capture; immutable evidence.", mimeType: "application/json" }))] }, modern, true));
    if (message.method === "resources/read") {
      if (!message.params || typeof message.params.uri !== "string") return error(-32602, "resources/read requires params.uri");
      try { return reply(resultEnvelope({ contents: [{ uri: message.params.uri, mimeType: "application/json", text: JSON.stringify(readResource(message.params.uri), null, 2) }] }, modern, true)); }
      catch (e) { return error(-32602, e.message); }
    }
    if (message.method === "resources/templates/list") return reply(resultEnvelope({ resourceTemplates: [{ uriTemplate: "spacetool://reports/{filename}", name: "Archived SpaceTool report", description: "Read one immutable archived report by filename.", mimeType: "application/json" }] }, modern, true));
    if (message.method === "prompts/list") return reply(resultEnvelope({ prompts: PROMPTS }, modern, true));
    if (message.method === "prompts/get") {
      if (!message.params || typeof message.params.name !== "string") return error(-32602, "prompts/get requires params.name");
      try { return reply(resultEnvelope(getPrompt(message.params.name), modern)); } catch (e) { return error(-32602, e.message); }
    }
    if (hasId) return error(-32601, "Method not found: " + message.method);
  } catch (e) { return error(-32603, e.message || String(e)); }
  return null;
}
function startStdio(input = process.stdin, output = process.stdout) {
  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  rl.on("line", line => {
    if (!line.trim()) return;
    let response;
    try { response = respond(JSON.parse(line)); }
    catch (_) { response = { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }; }
    if (response) output.write(JSON.stringify(response) + "\n");
  });
  return rl;
}
if (require.main === module) startStdio();
module.exports = { TOOLS, RESOURCES, PROMPTS, safeFile, listReports, callTool, readResource, getPrompt, respond, startStdio, resultEnvelope };
