"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.join(__dirname, "../tools/spacetool/cytube-internal-performance-loader.js"),
  "utf8"
);
const pinnedProbe =
  "https://raw.githubusercontent.com/komfypools/KPR_Frontier/351bb735ba8f692d4a4f9a7431b54702cf71b507/tools/spacetool/phone-performance-probe.js";

function harness(initial = {}) {
  const appended = [];
  const alerts = [];
  const window = { ...initial };
  const head = { appendChild(node) { appended.push(node); } };
  const document = {
    head,
    documentElement: { appendChild(node) { appended.push(node); } },
    createElement(tag) {
      assert.equal(tag, "script");
      return {};
    }
  };
  vm.runInNewContext(source, { window, document, alert: message => alerts.push(message) });
  return { window, appended, alerts };
}

test("loads the exact immutable read-only phone probe", () => {
  const result = harness();
  assert.equal(result.appended.length, 1);
  assert.equal(result.appended[0].src, pinnedProbe);
  assert.equal(result.appended[0].async, true);
  assert.equal(result.window.__KR_PHONE_PERF_LOADER, true);
  assert.deepEqual(result.alerts, []);
});

test("does not append a second probe loader in the same page", () => {
  const result = harness({ __KR_PHONE_PERF_LOADER: true });
  assert.equal(result.appended.length, 0);
});

test("allows retry after a script-load failure", () => {
  const result = harness();
  result.appended[0].onerror();
  assert.equal(result.window.__KR_PHONE_PERF_LOADER, false);
  assert.equal(result.alerts.length, 1);
  assert.match(result.alerts[0], /could not load/i);
});

test("contains no game-world, entity, or room-setting mutation hooks", () => {
  assert.doesNotMatch(source, /KeplerReach|\.world\s*\.|External.?JavaScript|channelSettings/i);
  assert.match(source, /351bb735ba8f692d4a4f9a7431b54702cf71b507/);
});
