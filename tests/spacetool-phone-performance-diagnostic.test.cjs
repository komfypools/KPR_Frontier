"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../tools/spacetool/phone-performance-diagnostic.js"), "utf8");

function runProbe({ longTasks = true, loaf = true } = {}) {
  const rafQueue = [], listeners = new Map(), observers = [];
  let report = null, prompts = 0;
  class MockPerformanceObserver {
    static supportedEntryTypes = [...(longTasks ? ["longtask"] : []), ...(loaf ? ["long-animation-frame"] : [])];
    constructor(callback) { this.callback = callback; this.observedType = null; observers.push(this); }
    observe(options) { this.observedType = options.type; }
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
    window, requestAnimationFrame(callback) { rafQueue.push(callback); return rafQueue.length; },
    cancelAnimationFrame() {}, document: { createElement() { return { getContext() { return null; } }; } },
    navigator: { userAgent: "test-agent", language: "en-US", platform: "Android", hardwareConcurrency: 8, deviceMemory: 8 },
    screen: { width: 832, height: 384, orientation: { type: "landscape-primary" } },
    innerWidth: 980, innerHeight: 387, devicePixelRatio: 2.8125,
    location: { origin: "https://cytu.be", pathname: "/r/Kepler-Frontier" },
    performance: { memory: { usedJSHeapSize: 100, totalJSHeapSize: 200, jsHeapSizeLimit: 1000 } },
    PerformanceObserver: MockPerformanceObserver, alert() {},
    prompt(message, defaultValue) {
      prompts += 1;
      if (prompts === 1) return "diagnostic-test";
      report = JSON.parse(defaultValue);
      return defaultValue;
    }
  };
  window.KeplerReach = { version: "0.6.194", world: { size: 1791 } };
  vm.runInNewContext(source, context);

  const loafObserver = observers.find(x => x.observedType === "long-animation-frame");
  if (loafObserver) loafObserver.callback({ getEntries: () => [{
    startTime: 123.45, duration: 96.4, blockingDuration: 31.2, renderStart: 180.1,
    styleAndLayoutStart: 190.2, firstUIEventTimestamp: 120.1,
    scripts: [{ startTime: 130.1, duration: 45.6, executionStart: 131.2,
      forcedStyleAndLayoutDuration: 4.5, pauseDuration: 0,
      invoker: "Window.requestAnimationFrame", invokerType: "user-callback",
      sourceURL: "https://cdn.jsdelivr.net/example/game.js", sourceFunctionName: "animateWorld",
      sourceCharPosition: 123456, windowAttribution: "self" }]
  }] });
  const taskObserver = observers.find(x => x.observedType === "longtask");
  if (taskObserver) taskObserver.callback({ getEntries: () => [{
    startTime: 123.45, duration: 72.3,
    attribution: [{ name: "https://cytu.be", entryType: "taskattribution",
      containerType: "window", containerName: "main", containerId: "frame-1" }]
  }] });

  let timestamp = 0, safety = 2500;
  while (!report && rafQueue.length && safety-- > 0) {
    rafQueue.shift()(timestamp);
    timestamp += 16.67;
  }
  assert.ok(report, "probe should complete and present a JSON report");
  return { report, observers, window };
}

test("reports Long Animation Frame script attribution and timing when supported", () => {
  const result = runProbe();
  const loaf = result.report.longAnimationFrames;
  assert.equal(result.report.schema, "kepler-reach-android-browser-performance-diagnostic/2");
  assert.equal(loaf.supported, true);
  assert.equal(loaf.count, 1);
  assert.equal(loaf.totalDurationMs, 96.4);
  assert.equal(loaf.totalBlockingDurationMs, 31.2);
  assert.equal(loaf.maxBlockingDurationMs, 31.2);
  assert.equal(loaf.topScripts[0].source, "https://cdn.jsdelivr.net/example/game.js");
  assert.equal(loaf.entries[0].scripts[0].sourceFunctionName, "animateWorld");
  assert.equal(loaf.entries[0].scripts[0].invoker, "Window.requestAnimationFrame");
  assert.equal(result.report.longTasks.count, 1);
  assert.equal(result.report.longTasks.totalDurationMs, 72.3);
  assert.equal(result.report.world.entityCountBefore, 1791);
  assert.equal(result.report.world.entityCountAfter, 1791);
  assert.deepEqual(result.report.pageErrors, []);
  assert.ok(result.observers.every(observer => observer.disconnected));
  assert.equal(result.window.__KR_PHONE_PERF_RUNNING, false);
});

test("reports unsupported Long Tasks and Long Animation Frames APIs explicitly", () => {
  const result = runProbe({ longTasks: false, loaf: false });
  assert.equal(result.report.longTasks.supported, false);
  assert.equal(result.report.longTasks.count, 0);
  assert.equal(result.report.longAnimationFrames.supported, false);
  assert.equal(result.report.longAnimationFrames.count, 0);
  assert.equal(result.report.longAnimationFrames.maxDurationMs, null);
  assert.equal(result.report.schema, "kepler-reach-android-browser-performance-diagnostic/2");
});
