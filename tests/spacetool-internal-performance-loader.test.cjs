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
  "https://cdn.jsdelivr.net/gh/komfypools/KPR_Frontier@b95f0dce9d38bbd91224da4d1788ab347e796ffe/tools/spacetool/phone-performance-diagnostic.js";

function harness(initial = {}) {
  const appended = [];
  const alerts = [];
  const intervals = [];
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
  const context = {
    window,
    document,
    alert: message => alerts.push(message),
    setInterval(callback, delay) {
      const timer = { callback, delay, cleared: false };
      intervals.push(timer);
      return timer;
    },
    clearInterval(timer) { timer.cleared = true; }
  };
  vm.runInNewContext(source, context);
  return { window, appended, alerts, intervals };
}

test("waits for the populated External JS world, then loads pinned diagnostic", () => {
  const result = harness();
  assert.equal(result.appended.length, 0, "must not race the External JS runtime");
  assert.equal(result.intervals.length, 1);
  assert.equal(result.intervals[0].delay, 250);

  result.window.KeplerReach = { world: { size: 1791 } };
  result.intervals[0].callback();

  assert.equal(result.intervals[0].cleared, true);
  assert.equal(result.appended.length, 1);
  assert.equal(result.appended[0].src, pinnedProbe);
  assert.equal(result.appended[0].async, true);
  assert.deepEqual(result.alerts, []);
});

test("does not start a second loader in the same page", () => {
  const result = harness({ __KR_PHONE_PERF_LOADER: true });
  assert.equal(result.intervals.length, 0);
  assert.equal(result.appended.length, 0);
});

test("allows retry after a CDN script-load failure", () => {
  const result = harness();
  result.window.KeplerReach = { world: { size: 1791 } };
  result.intervals[0].callback();
  result.appended[0].onerror();
  assert.equal(result.window.__KR_PHONE_PERF_LOADER, false);
  assert.equal(result.alerts.length, 1);
  assert.match(result.alerts[0], /jsDelivr/i);
});

test("times out clearly if the External JS world never becomes ready", () => {
  const result = harness();
  for (let i = 0; i < 240; i++) result.intervals[0].callback();
  assert.equal(result.intervals[0].cleared, true);
  assert.equal(result.appended.length, 0);
  assert.equal(result.window.__KR_PHONE_PERF_LOADER, false);
  assert.match(result.alerts[0], /still initializing/i);
});

test("uses only read-only readiness checks and an immutable diagnostic URL", () => {
  assert.match(source, /window\.KeplerReach/);
  assert.match(source, /api\.world\.size > 0/);
  assert.match(source, /cdn\.jsdelivr\.net/);
  assert.match(source, /b95f0dce9d38bbd91224da4d1788ab347e796ffe/);
  assert.match(source, /phone-performance-diagnostic\.js/);
  assert.doesNotMatch(source, /External.?JavaScript|channelSettings|\.world\.add|\.world\.remove/i);
});
