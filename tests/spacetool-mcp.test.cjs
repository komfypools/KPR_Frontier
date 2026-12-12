"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");
const readline = require("node:readline");

test("SpaceTool MCP server completes real stdio protocol calls for every tool", async t => {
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
      const timer = setTimeout(() => { pending.delete(id); reject(new Error("Timed out waiting for " + method)); }, 3000);
      pending.set(id, message => { clearTimeout(timer); resolve(message); });
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
    });
  }
  function tool(name, args = {}) { return request("tools/call", { name, arguments: args }); }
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
    "spacetool_get_accepted_conditions"
  ]);
  for (const descriptor of listed.result.tools) {
    assert.equal(descriptor.inputSchema.additionalProperties, false, descriptor.name + " must reject unknown arguments");
  }

  const list = await tool("spacetool_list_reports");
  assert.equal(list.result.isError, false);
  const reports = JSON.parse(list.result.content[0].text);
  const reportPath = "docs/reports/spatial/haven-spatial-2026-12-11T22-44-03-737Z.json";
  assert.ok(reports.some(x => x.path === reportPath));

  const latest = await tool("spacetool_get_latest_report");
  const latestValue = JSON.parse(latest.result.content[0].text);
  assert.equal(latestValue.validation.valid, true);
  assert.equal(latestValue.report.schema, "kepler-spatial-inspection/2");

  const validateResult = await tool("spacetool_validate_report", { report_path: reportPath });
  assert.equal(JSON.parse(validateResult.result.content[0].text).valid, true);

  const getResult = await tool("spacetool_get_report", { report_path: reportPath });
  assert.equal(JSON.parse(getResult.result.content[0].text).report.findings.length, latestValue.report.findings.length);

  const comparison = await tool("spacetool_compare_reports", { previous_report: reportPath, current_report: reportPath });
  const diff = JSON.parse(comparison.result.content[0].text);
  assert.equal(diff.schema, "kepler-spatial-report-diff/2");
  assert.equal(diff.summary.persisting, latestValue.report.findings.length);
  assert.equal(diff.summary.resolved, 0);

  const accepted = await tool("spacetool_get_accepted_conditions");
  const acceptedValue = JSON.parse(accepted.result.content[0].text);
  assert.equal(acceptedValue.schema, "kepler-spatial-accepted-conditions/1");
  assert.deepEqual(acceptedValue.conditions, []);

  const latestCompare = await tool("spacetool_compare_latest_reports");
  assert.notEqual(latestCompare.result.isError, true);
  const latestDiff = JSON.parse(latestCompare.result.content[0].text);
  assert.equal(latestDiff.comparison.schema, "kepler-spatial-report-diff/2");
  assert.ok(latestDiff.comparison.summary.persisting > 0);
  assert.equal(latestDiff.comparison.coverage.regressed, false);

  const traversal = await tool("spacetool_get_report", { report_path: "../../package.json" });
  assert.equal(traversal.result.isError, true);
  assert.match(traversal.result.content[0].text, /inside docs\/reports\/spatial/);

  const unknownArg = await tool("spacetool_validate_report", { report_path: reportPath, arbitrary: true });
  assert.equal(unknownArg.result.isError, true);
  assert.match(unknownArg.result.content[0].text, /Unexpected argument/);

  const unsupported = await request("initialize", { protocolVersion: "2099-01-01" });
  assert.equal(unsupported.error.code, -32602);
});
