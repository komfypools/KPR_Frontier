"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.join(__dirname, "../tools/spacetool/phone-performance-diagnostic.js"),
  "utf8"
);

function runProbe(supported) {
  const rafQueue = [];
  const listeners = new Map();
  const prompts = [];
  const alerts = [];
  let report = null;
  let observerInstance = null;

  class MockPerformanceObserver {
    static supportedEntryTypes = supported ? ["longtask"] : [];
    constructor(callback) {
      this.callback = callback;
      observerInstance = this;
    }
    observe(options) { this.options = options; }
    takeRecords() { return []; }
    disconnect() { this.disconnected = true; }
  }

  const window = {
    __KR_PHONE_PERF_RUNNING: false,
    addEventListener(name, callback) { listeners.set(name, callback); },
    removeEventListener(name) { listeners.delete(name); },
    cancelAnimationFrame() {}
  };
  const context = {
    window,
    requestAnimationFrame(callback) { rafQueue.push(callback); return rafQueue.length; },
    cancelAnimationFrame() {},
    document: { createElement() { return { getContext() { return null; } }; } },
    navigator: {
      userAgent: "test-agent", language: "en-US", platform: "Android",
      hardwareConcurrency: 8, deviceMemory: 8
    },
    screen: { width: 832, height: 384, orientation: { type: "landscape-primary" } },
    innerWidth: 980,
    innerHeight: 387,
    devicePixelRatio: 2.8125,
    location: { origin: "https://cytu.be", pathname: "/r/Kepler-Frontier" },
    performance: { memory: { usedJSHeapSize: 100, totalJSHeapSize: 200, jsHeapSizeLimit: 1000 } },
    PerformanceObserver: MockPerformanceObserver,
    alert: message => alerts.push(message),
    prompt: (message, defaultValue) => {
      prompts.push(message);
      if (prompts.length === 1) return "diagnostic-test";
      report = JSON.parse(defaultValue);
      return defaultValue;
    }
  };
  window.KeplerReach = { version: "0.6.194", world: { size: 1791 } };

  vm.runInNewContext(source, context);
  if (supported) {
    observerInstance.callback({
      getEntries: () => [{
        startTime: 123.45,
        duration: 72.3,
        attribution: [{
          name: "https://cytu.be",
          entryType: "taskattribution",
          containerType: "window",
          containerName: "main",
          containerId: "frame-1"
        }]
      }]
    });
  }

  let timestamp = 0;
  let safety = 2500;
  while (!report && rafQueue.length && safety-- > 0) {
    const callback = rafQueue.shift();
    callback(timestamp);
    timestamp += 16.67;
  }

  assert.ok(report, "probe should complete and present a JSON report");
  return { report, observerInstance, window, prompts, alerts };
}

test("reports observed Long Tasks API entries and attribution when supported", () => {
  const result = runProbe(true);
  assert.equal(result.report.schema, "kepler-reach-android-browser-performance-diagnostic/1");
  assert.equal(result.report.longTasks.supported, true);
  assert.equal(result.report.longTasks.count, 1);
  assert.equal(result.report.longTasks.totalDurationMs, 72.3);
  assert.equal(result.report.longTasks.maxDurationMs, 72.3);
  assert.equal(result.report.longTasks.entries[0].attribution[0].containerType, "window");
  assert.equal(result.report.world.entityCountBefore, 1791);
  assert.equal(result.report.world.entityCountAfter, 1791);
  assert.deepEqual(result.report.pageErrors, []);
  assert.equal(result.observerInstance.disconnected, true);
  assert.equal(result.window.__KR_PHONE_PERF_RUNNING, false);
});

test("reports unsupported Long Tasks API explicitly instead of implying zero tasks", () => {
  const result = runProbe(false);
  assert.equal(result.report.longTasks.supported, false);
  assert.equal(result.report.longTasks.count, 0);
  assert.equal(result.report.longTasks.totalDurationMs, 0);
  assert.equal(result.report.longTasks.maxDurationMs, null);
  assert.equal(result.report.schema, "kepler-reach-android-browser-performance-diagnostic/1");
});
