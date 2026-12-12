"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");
const readline = require("node:readline");

test("SpaceTool MCP server exposes tools, resources and prompts over stdio", async t => {
  const child = spawn(process.execPath, [path.join(__dirname, "../tools/spacetool/mcp-server.cjs")], { stdio: ["pipe", "pipe", "pipe"] });
  const lines = readline.createInterface({ input: child.stdout });
  let nextId = 1;
  const pending = new Map();
  lines.on("line", line => {
    const message = JSON.parse(line);
    const resolve = pending.get(message.id);
    if (resolve) { pending.delete(message.id); resolve(message); }
  });
  function request(method, params = {}) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error("Timed out waiting for " + method)); }, 5000);
      pending.set(id, message => { clearTimeout(timer); resolve(message); });
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  }
  function tool(name, args = {}) { return request("tools/call", { name, arguments: args }); }
  function assertCoveragePass(coverage) {
    assert.equal(coverage.schema, "spacetool-viewpoint-coverage/1");
    assert.equal(coverage.status, "PASS");
    assert.equal(coverage.summary.requiredViewpoints, 6);
    assert.equal(coverage.summary.viewpointsCaptured, 6);
    assert.equal(coverage.summary.viewpointsWithMeasuredPose, 6);
    assert.equal(coverage.summary.distinctMeasuredPoses, 6);
    assert.equal(coverage.summary.duplicatePosePairs, 0);
    assert.equal(coverage.summary.failures, 0);
    assert.equal(coverage.summary.warnings, 0);
    assert.equal(coverage.viewpoints.length, 6);
    assert.ok(coverage.viewpoints.every(viewpoint => viewpoint.status === "PASS"));
    // This is camera-capture coverage only; it does not certify physical-environment acceptance.
    assert.equal(coverage.interpretation.screenshotHashesAreIntegrityEvidenceOnly, true);
  }
  t.after(() => { lines.close(); child.kill(); });

  const initialized = await request("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "node-native-protocol-test", version: "1" } });
  assert.equal(initialized.result.protocolVersion, "2024-11-05");
  assert.equal(initialized.result.serverInfo.name, "kepler-reach-spacetool");
  assert.deepEqual((await request("ping")).result, {});

  const listed = await request("tools/list");
  const names = listed.result.tools.map(x => x.name);
  assert.deepEqual(names, [
    "spacetool_list_reports", "spacetool_get_latest_report", "spacetool_compare_latest_reports",
    "spacetool_get_report", "spacetool_validate_report", "spacetool_compare_reports",
    "spacetool_get_accepted_conditions", "spacetool_audit_viewpoint_coverage"
  ]);
  for (const descriptor of listed.result.tools) assert.equal(descriptor.inputSchema.additionalProperties, false);

  const reports = JSON.parse((await tool("spacetool_list_reports")).result.content[0].text);
  const reportPath = "docs/reports/spatial/haven-spatial-2026-12-11T22-44-03-737Z.json";
  assert.ok(reports.some(x => x.path === reportPath));
  const latest = JSON.parse((await tool("spacetool_get_latest_report")).result.content[0].text);
  assert.equal(latest.validation.valid, true);
  assert.equal(latest.report.schema, "kepler-spatial-inspection/2");
  assert.equal(JSON.parse((await tool("spacetool_validate_report", { report_path: reportPath })).result.content[0].text).valid, true);
  const historical = JSON.parse((await tool("spacetool_get_report", { report_path: reportPath })).result.content[0].text).report;
  assert.equal(historical.schema, "kepler-spatial-inspection/2");
  assert.ok(Array.isArray(historical.findings));

  const diff = JSON.parse((await tool("spacetool_compare_reports", { previous_report: reportPath, current_report: reportPath })).result.content[0].text);
  assert.equal(diff.schema, "kepler-spatial-report-diff/2");
  assert.equal(diff.summary.persisting, historical.findings.length);
  assert.equal(diff.summary.resolved, 0);
  assert.equal(JSON.parse((await tool("spacetool_get_accepted_conditions")).result.content[0].text).schema, "kepler-spatial-accepted-conditions/1");

  const latestCompare = JSON.parse((await tool("spacetool_compare_latest_reports")).result.content[0].text);
  assert.equal(latestCompare.comparison.schema, "kepler-spatial-report-diff/2");
  const coverage = JSON.parse((await tool("spacetool_audit_viewpoint_coverage")).result.content[0].text);
  assertCoveragePass(coverage);

  const resources = await request("resources/list");
  assert.ok(resources.result.resources.some(x => x.uri === "spacetool://coverage/latest"));
  const plan = await request("resources/read", { uri: "spacetool://viewpoints/plan" });
  assert.equal(JSON.parse(plan.result.contents[0].text).viewpoints.length, 6);
  const latestResource = await request("resources/read", { uri: "spacetool://coverage/latest" });
  assertCoveragePass(JSON.parse(latestResource.result.contents[0].text));
  const reportResource = await request("resources/read", { uri: "spacetool://reports/" + path.basename(reportPath) });
  assert.equal(JSON.parse(reportResource.result.contents[0].text).report.schema, "kepler-spatial-inspection/2");
  assert.ok((await request("resources/templates/list")).result.resourceTemplates.length);

  const prompts = await request("prompts/list");
  assert.deepEqual(prompts.result.prompts.map(x => x.name), ["review_latest_spacetool_capture", "assess_guided_viewpoint_coverage"]);
  const prompt = await request("prompts/get", { name: "assess_guided_viewpoint_coverage" });
  assert.equal(prompt.result.messages[0].role, "user");

  const traversal = await tool("spacetool_get_report", { report_path: "../../package.json" });
  assert.equal(traversal.result.isError, true);
  const unknownArg = await tool("spacetool_validate_report", { report_path: reportPath, arbitrary: true });
  assert.equal(unknownArg.result.isError, true);
  assert.match(unknownArg.result.content[0].text, /Unexpected argument/);
  assert.equal((await request("initialize", { protocolVersion: "2099-01-01" })).result.protocolVersion, "2025-11-25");
  assert.equal((await request("resources/read", { uri: "file:///etc/passwd" })).error.code, -32602);

  const modernChild = spawn(process.execPath, [path.join(__dirname, "../tools/spacetool/mcp-server.cjs")], { stdio: ["pipe", "pipe", "pipe"] });
  const modernLines = readline.createInterface({ input: modernChild.stdout });
  const modernPending = new Map();
  let modernNextId = 1;
  modernLines.on("line", line => {
    const message = JSON.parse(line);
    const resolve = modernPending.get(message.id);
    if (resolve) { modernPending.delete(message.id); resolve(message); }
  });
  function modernRequest(method, params = {}) {
    const id = modernNextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { modernPending.delete(id); reject(new Error("Timed out waiting for modern " + method)); }, 5000);
      modernPending.set(id, message => { clearTimeout(timer); resolve(message); });
      modernChild.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  }
  t.after(() => { modernLines.close(); modernChild.kill(); });
  const modernMeta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {}, "io.modelcontextprotocol/clientInfo": { name: "modern-test-client", version: "1" } };
  const discover = await modernRequest("server/discover", { _meta: modernMeta });
  assert.equal(discover.result.resultType, "complete");
  assert.ok(discover.result.supportedVersions.includes("2026-07-28"));
  assert.equal(discover.result._meta["io.modelcontextprotocol/serverInfo"].version, "1.3.0");
  assert.equal((await modernRequest("server/discover", { _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28" } })).error.code, -32022);
  const modernTools = await modernRequest("tools/list", { _meta: modernMeta });
  assert.equal(modernTools.result.resultType, "complete");
  assert.equal(modernTools.result.ttlMs, 0);
  assert.equal(modernTools.result.cacheScope, "private");
  const modernTool = await modernRequest("tools/call", { name: "spacetool_audit_viewpoint_coverage", arguments: {}, _meta: modernMeta });
  assert.equal(modernTool.result.resultType, "complete");
  assertCoveragePass(JSON.parse(modernTool.result.content[0].text));
  const modernRead = await modernRequest("resources/read", { uri: "spacetool://viewpoints/plan", _meta: modernMeta });
  assert.equal(modernRead.result.resultType, "complete");
  assert.equal(modernRead.result.ttlMs, 0);
  assert.equal(JSON.parse(modernRead.result.contents[0].text).viewpoints.length, 6);
  assert.equal((await modernRequest("tools/list")).error.code, -32022);
});
