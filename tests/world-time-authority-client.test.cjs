"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const releasePath = path.join(__dirname, "..", "v-0-6-XXX", "KEPLER-REACH_v0.6.160.js");
const source = fs.readFileSync(releasePath, "utf8");

function loadAuthorityClient() {
  const mathStart = source.indexOf("// WORLD TIME MATH");
  const clockStart = source.indexOf("// WORLD CLOCK SERVICE", mathStart);
  const astronomyStart = source.indexOf("// HAVEN ASTRONOMY MODEL", clockStart);
  const epochStart = source.indexOf("// HAVEN WORLD-TIME EPOCH AND CALENDAR", astronomyStart);
  const clientStart = source.indexOf("// HTTPS WORLD-TIME AUTHORITY CLIENT", epochStart);
  const calendarStart = source.indexOf("const HavenCalendarModel", clientStart);
  assert.ok(mathStart >= 0 && clockStart > mathStart && epochStart > astronomyStart && clientStart > epochStart && calendarStart > clientStart);
  const sandbox = { performance: { now: () => 0 }, setTimeout, clearTimeout };
  vm.runInNewContext(
    source.slice(mathStart, clockStart) +
    source.slice(clockStart, astronomyStart) +
    source.slice(epochStart, clientStart) +
    source.slice(clientStart, calendarStart) +
    "\nthis.HavenTimeAuthorityClient = HavenTimeAuthorityClient; this.WorldClockService = WorldClockService; this.HavenWorldTimeConfig = HavenWorldTimeConfig;",
    sandbox,
    { filename: "HavenTimeAuthorityClient.extract.js" }
  );
  return sandbox;
}

function authorityResponse(unixTimeMs, overrides = {}) {
  return {
    schema: "kepler-haven-time-authority/1",
    authorityId: "haven-time-authority",
    sequence: unixTimeMs,
    unixTimeMs,
    ...overrides
  };
}

test("authority client converts trusted UTC milliseconds into the permanent Haven timeline", async () => {
  const sandbox = loadAuthorityClient();
  const epoch = sandbox.HavenWorldTimeConfig.realEpochUnixMs;
  let monotonic = 100;
  const result = await sandbox.HavenTimeAuthorityClient.syncOnce({
    endpoint: "https://authority.example/time",
    fetchImpl: async (url, options) => {
      assert.equal(url, "https://authority.example/time");
      assert.equal(options.cache, "no-store");
      return { ok: true, status: 200, json: async () => authorityResponse(epoch + 90_000) };
    },
    monotonicNow: () => { const value = monotonic; monotonic += 20; return value; }
  });
  assert.equal(result.ok, true);
  assert.equal(result.worldSeconds, 360);
  assert.equal(result.roundTripMs, 20);
  assert.equal(sandbox.WorldClockService.snapshot(110).status, "SYNCED");
  assert.equal(sandbox.WorldClockService.now(110), 360);
});

test("authority client refuses insecure HTTP endpoints", async () => {
  const sandbox = loadAuthorityClient();
  const result = await sandbox.HavenTimeAuthorityClient.syncOnce({
    endpoint: "http://authority.example/time",
    fetchImpl: async () => { throw new Error("must not fetch insecure endpoint"); },
    monotonicNow: () => 100
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, "HTTPS_AUTHORITY_ENDPOINT_REQUIRED");
});

test("authority client rejects non-success HTTP responses", async () => {
  const sandbox = loadAuthorityClient();
  const result = await sandbox.HavenTimeAuthorityClient.syncOnce({
    endpoint: "https://authority.example/time",
    fetchImpl: async () => ({ ok: false, status: 503 }),
    monotonicNow: () => 100
  });
  assert.equal(result.ok, false);
  assert.match(result.detail, /TIME_AUTHORITY_HTTP_503/);
});

test("authority client rejects invalid authority payloads without synchronizing", async () => {
  const sandbox = loadAuthorityClient();
  const result = await sandbox.HavenTimeAuthorityClient.syncOnce({
    endpoint: "https://authority.example/time",
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ schema: "wrong" }) }),
    monotonicNow: (() => { let n = 100; return () => n += 10; })()
  });
  assert.equal(result.ok, false);
  assert.match(result.detail, /INVALID_TIME_AUTHORITY_SCHEMA/);
  assert.equal(sandbox.WorldClockService.snapshot(120).status, "UNSYNCED");
});

test("authority client exposes endpoint, sample and synchronization diagnostics", () => {
  const sandbox = loadAuthorityClient();
  assert.ok(source.includes("authorityClient:HavenTimeAuthorityClient"));
  assert.ok(source.includes("window.KEPLER_WORLD_TIME_AUTHORITY_URL"));
  assert.ok(source.includes("MAX_SAMPLE_AGE_MS = 600000"));
  assert.equal(sandbox.HavenTimeAuthorityClient.status().clock.status, "UNSYNCED");
});
