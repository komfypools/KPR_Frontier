"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");

test("MCP server negotiates and exposes SpaceTool report tools over stdio", async () => {
  const child = spawn(process.execPath, [path.join(__dirname, "../tools/spacetool/mcp-server.cjs")], { stdio: ["pipe", "pipe", "pipe"] });
  let output = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", chunk => { output += chunk; });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1" } } }) + "\n");
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) + "\n");
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "spacetool_get_report", arguments: { report_path: "../../package.json" } } }) + "\n");
  await new Promise(resolve => setTimeout(resolve, 150));
  child.kill();
  const messages = output.trim().split("\n").map(line => JSON.parse(line));
  assert.equal(messages[0].result.serverInfo.name, "kepler-reach-spacetool");
  assert.deepEqual(messages[1].result.tools.map(tool => tool.name), [
    "spacetool_list_reports", "spacetool_get_latest_report", "spacetool_compare_latest_reports", "spacetool_get_report", "spacetool_validate_report", "spacetool_compare_reports"
  ]);
  assert.equal(messages[2].result.isError, true);
  assert.ok(messages[2].result.content[0].text.includes("inside docs/reports/spatial/"));
});
