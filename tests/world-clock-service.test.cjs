"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const releasePath = path.join(__dirname, "..", "v-0-6-XXX", "KEPLER-REACH_v" + JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version + ".js");
const source = fs.readFileSync(releasePath, "utf8");

function loadWorldClockService() {
  const start = source.indexOf("// WORLD CLOCK SERVICE");
  const end = source.indexOf("const PLAYER_JUMP_SPEED", start);
  assert.ok(start >= 0 && end > start, "WorldClockService block must exist before player physics constants");
  const sandbox = {};
  vm.runInNewContext(source.slice(start, end) + "\nthis.WorldClockService = WorldClockService;", sandbox, {
    filename: "WorldClockService.extract.js"
  });
  return sandbox.WorldClockService;
}

function sample(overrides = {}) {
  return {
    schema: "kepler-world-time-sample/1",
    authorityId: "haven-time-authority",
    sequence: 1,
    worldSeconds: 10_000,
    rateNumerator: 4,
    rateDenominator: 1,
    uncertaintyMs: 25,
    ...overrides
  };
}

test("agent state exposes the clock snapshot and labels legacy time as uptime", () => {
  assert.ok(source.includes("worldClock: worldClockSnapshot, worldCalendar"));
  assert.ok(source.includes('worldClockSnapshot.status === "SYNCED" && Number.isFinite(worldClockSnapshot.worldSeconds)'));
  assert.ok(source.includes("timeS: runtimeUptimeS, runtimeUptimeS"));
});

test("clock begins unsynchronized and accepts a valid authority sample", () => {
  const clock = loadWorldClockService();
  assert.equal(clock.snapshot(100).status, "UNSYNCED");
  assert.deepEqual({ ...clock.synchronize(sample(), 100) }, {
    ok: true, authorityId: "haven-time-authority", sequence: 1, worldSeconds: 10_000
  });
  assert.equal(clock.snapshot(100).status, "SYNCED");
});

test("clock extrapolates from the sample using monotonic elapsed time", () => {
  const clock = loadWorldClockService();
  clock.synchronize(sample(), 500);
  assert.equal(clock.now(1_500), 10_004);
  assert.equal(clock.now(2_500), 10_008);
});

test("old and duplicate authority sequences are rejected", () => {
  const clock = loadWorldClockService();
  clock.synchronize(sample({ sequence: 8 }), 100);
  assert.equal(clock.synchronize(sample({ sequence: 8, worldSeconds: 90_000 }), 200).error, "STALE_OR_DUPLICATE_SEQUENCE");
  assert.equal(clock.synchronize(sample({ sequence: 7 }), 200).error, "STALE_OR_DUPLICATE_SEQUENCE");
  assert.equal(clock.now(200), 10_000.4);
});

test("authority changes require explicit approval", () => {
  const clock = loadWorldClockService();
  clock.synchronize(sample(), 100);
  const rejected = clock.synchronize(sample({ authorityId: "replacement", sequence: 1 }), 200);
  assert.equal(rejected.error, "AUTHORITY_CHANGE_REQUIRES_EXPLICIT_APPROVAL");
  const accepted = clock.synchronize(sample({ authorityId: "replacement", sequence: 1 }), 200, { allowAuthorityChange: true });
  assert.equal(accepted.ok, true);
  assert.equal(clock.snapshot(200).authorityId, "replacement");
});

test("invalid samples are rejected without replacing the current clock", () => {
  const clock = loadWorldClockService();
  clock.synchronize(sample(), 100);
  assert.equal(clock.synchronize({ ...sample(), schema: "wrong" }, 200).error, "INVALID_SAMPLE_SCHEMA");
  assert.equal(clock.synchronize(sample({ rateNumerator: 0, sequence: 2 }), 200).error, "INVALID_SAMPLE_VALUE");
  assert.equal(clock.now(200), 10_000.4);
});

test("sample freshness is reported separately from the estimated world timestamp", () => {
  const clock = loadWorldClockService();
  clock.synchronize(sample(), 100);
  const fresh = clock.snapshot(5_000, 10_000);
  assert.equal(fresh.status, "SYNCED");
  assert.equal(fresh.synchronized, true);
  const stale = clock.snapshot(15_000, 10_000);
  assert.equal(stale.status, "STALE");
  assert.equal(stale.synchronized, false);
  assert.equal(stale.worldSeconds, 10_059.6);
});

test("small synchronization jitter is clamped so the permanent world clock never moves backward", () => {
  const clock = loadWorldClockService();
  clock.synchronize(sample({ sequence: 1, worldSeconds: 10_000, uncertaintyMs: 50 }), 100);
  const result = clock.synchronize(sample({ sequence: 2, worldSeconds: 10_000.2, uncertaintyMs: 100 }), 200);
  assert.equal(result.ok, true);
  assert.equal(clock.now(200), 10_000.4);
});

test("large authority time regressions and backward receive samples are rejected", () => {
  const clock = loadWorldClockService();
  clock.synchronize(sample({ sequence: 1, worldSeconds: 10_000 }), 100);
  assert.equal(clock.synchronize(sample({ sequence: 2, worldSeconds: 9_000 }), 200).error, "WORLD_TIME_REGRESSION");
  assert.equal(clock.synchronize(sample({ sequence: 3, worldSeconds: 10_001 }), 90).error, "MONOTONIC_RECEIVE_TIME_REGRESSION");
  assert.equal(clock.now(200), 10_000.4);
});

test("clock rejects backward monotonic time and can be reset", () => {
  const clock = loadWorldClockService();
  clock.synchronize(sample(), 500);
  assert.throws(() => clock.now(499), /cannot precede/);
  assert.equal(clock.reset().synchronized, false);
  assert.equal(clock.now(600), null);
  assert.equal(clock.snapshot(600).status, "UNSYNCED");
});
