"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));
const releaseVersion = process.env.KEPLER_RELEASE_UNDER_TEST || packageJson.version;
const releasePath = path.join(__dirname, "..", "v-0-6-XXX", "KEPLER-REACH_v" + releaseVersion + ".js");
const source = fs.readFileSync(releasePath, "utf8");

function loadAuthorityClient() {
  const mathStart = source.indexOf("// WORLD TIME MATH");
  const clockStart = source.indexOf("// WORLD CLOCK SERVICE", mathStart);
  const astronomyStart = source.indexOf("// HAVEN ASTRONOMY MODEL", clockStart);
  const epochStart = source.indexOf("// HAVEN WORLD-TIME EPOCH AND CALENDAR", astronomyStart);
  const clientStart = source.indexOf("// PUBLIC HTTPS WORLD-TIME CLIENT", epochStart);
  const calendarStart = source.indexOf("const HavenCalendarModel", clientStart);
  assert.ok(mathStart >= 0 && clockStart > mathStart && epochStart > astronomyStart && clientStart > epochStart && calendarStart > clientStart);
  const sandbox = { performance: { now: () => 0 }, setTimeout, clearTimeout, AbortController };
  vm.runInNewContext(
    source.slice(mathStart, clockStart) +
    source.slice(clockStart, astronomyStart) +
    source.slice(epochStart, clientStart) +
    source.slice(clientStart, calendarStart) +
    "\nthis.HavenTimeAuthorityClient = HavenTimeAuthorityClient; this.WorldClockService = WorldClockService; this.HavenWorldTimeConfig = HavenWorldTimeConfig;",
    sandbox,
    { filename: "HavenPublicTimeClient.extract.js" }
  );
  return sandbox;
}

test("primary public HTTPS provider converts Unix milliseconds into Haven world time", async () => {
  const sandbox = loadAuthorityClient();
  const epoch = sandbox.HavenWorldTimeConfig.realEpochUnixMs;
  let monotonic = 100;
  const result = await sandbox.HavenTimeAuthorityClient.syncOnce({
    providers: [{ id: "primary-test", endpoint: "https://time.example/now" }],
    fetchImpl: async (url, options) => {
      assert.equal(url, "https://time.example/now");
      assert.equal(options.cache, "no-store");
      return { ok: true, json: async () => ({ unix_ms: epoch + 90000 }) };
    },
    monotonicNow: () => { const value = monotonic; monotonic += 20; return value; }
  });
  assert.equal(result.ok, true);
  assert.equal(result.worldSeconds, 360);
  assert.equal(result.source, "primary-test");
  assert.equal(result.roundTripMs, 20);
  assert.equal(sandbox.WorldClockService.snapshot(110).status, "SYNCED");
  assert.equal(sandbox.WorldClockService.now(110), 360);
});

test("secondary provider is used when the primary provider fails", async () => {
  const sandbox = loadAuthorityClient();
  const epoch = sandbox.HavenWorldTimeConfig.realEpochUnixMs;
  const seen = [];
  let monotonic = 0;
  const result = await sandbox.HavenTimeAuthorityClient.syncOnce({
    providers: [
      { id: "primary", endpoint: "https://primary.example/now" },
      { id: "fallback", endpoint: "https://fallback.example/utc" }
    ],
    fetchImpl: async url => {
      seen.push(url);
      if (url.includes("primary")) return { ok: false, status: 503 };
      return { ok: true, json: async () => ({ unixtime: (epoch + 30000) / 1000 }) };
    },
    monotonicNow: () => { monotonic += 10; return monotonic; }
  });
  assert.deepEqual(seen, ["https://primary.example/now", "https://fallback.example/utc"]);
  assert.equal(result.ok, true);
  assert.equal(result.source, "fallback");
  assert.equal(result.fallbackUsed, true);
  assert.equal(result.worldSeconds, 120);
});

test("client accepts the legacy project authority payload when explicitly configured", async () => {
  const sandbox = loadAuthorityClient();
  const epoch = sandbox.HavenWorldTimeConfig.realEpochUnixMs;
  const result = await sandbox.HavenTimeAuthorityClient.syncOnce({
    endpoint: "https://legacy.example/time",
    fetchImpl: async () => ({ ok: true, json: async () => ({
      schema: "kepler-haven-time-authority/1",
      authorityId: "legacy",
      sequence: 1,
      unixTimeMs: epoch + 15000
    }) }),
    monotonicNow: (() => { let n = 0; return () => n += 5; })()
  });
  assert.equal(result.ok, true);
  assert.equal(result.worldSeconds, 60);
});

test("client refuses insecure HTTP endpoints", async () => {
  const sandbox = loadAuthorityClient();
  const result = await sandbox.HavenTimeAuthorityClient.syncOnce({
    endpoint: "http://authority.example/time",
    fetchImpl: async () => { throw new Error("must not fetch insecure endpoint"); },
    monotonicNow: () => 100
  });
  assert.equal(result.ok, false);
  assert.match(result.providers[0].error, /HTTPS_ENDPOINT_REQUIRED/);
});

test("client rejects malformed timestamp payloads and reports provider failures", async () => {
  const sandbox = loadAuthorityClient();
  const result = await sandbox.HavenTimeAuthorityClient.syncOnce({
    providers: [{ id: "bad", endpoint: "https://bad.example/now" }],
    fetchImpl: async () => ({ ok: true, json: async () => ({ nonsense: true }) }),
    monotonicNow: (() => { let n = 0; return () => n += 1; })()
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, "ALL_PUBLIC_TIME_PROVIDERS_FAILED");
  assert.match(result.providers[0].error, /INVALID_UNIX_TIME_PAYLOAD/);
  assert.equal(sandbox.WorldClockService.snapshot(10).status, "UNSYNCED");
});

test("default providers are public HTTPS APIs and status exposes synchronization diagnostics", () => {
  const sandbox = loadAuthorityClient();
  const client = sandbox.HavenTimeAuthorityClient;
  assert.equal(client.providers.length, 2);
  assert.ok(client.providers.every(provider => provider.endpoint.startsWith("https://")));
  assert.match(client.providers[0].endpoint, /utctime\.app\/api\/now/);
  assert.match(client.providers[1].endpoint, /worldtime\.timezone\.io/);
  assert.ok(source.includes("HavenTimeAuthorityClient.start()"));
  assert.ok(!source.includes("window.KEPLER_WORLD_TIME_AUTHORITY_URL"));
  assert.equal(client.status().clock.status, "UNSYNCED");
});

test("authority sequence remains monotonic when a provider changes", async () => {
  const sandbox = loadAuthorityClient();
  const epoch = sandbox.HavenWorldTimeConfig.realEpochUnixMs;
  let monotonic = 0;
  const client = sandbox.HavenTimeAuthorityClient;
  const first = await client.syncOnce({
    providers: [{ id: "a", endpoint: "https://a.example/now" }],
    fetchImpl: async () => ({ ok: true, json: async () => ({ unix_ms: epoch + 10000 }) }),
    monotonicNow: () => monotonic += 10
  });
  const second = await client.syncOnce({
    providers: [{ id: "b", endpoint: "https://b.example/now" }],
    fetchImpl: async () => ({ ok: true, json: async () => ({ unix_ms: epoch + 20000 }) }),
    monotonicNow: () => monotonic += 10
  });
  assert.equal(first.authorityId, second.authorityId);
  assert.ok(second.sequence > first.sequence);
});

test("stop aborts an in-flight authority request and prevents startup rescheduling", async () => {
  const sandbox = loadAuthorityClient();
  const client = sandbox.HavenTimeAuthorityClient;
  const scheduled = [];
  sandbox.setTimeout = fn => { scheduled.push(fn); return scheduled.length; };
  sandbox.clearTimeout = () => {};
  let requestSignal = null;
  const starting = client.start({
    providers: [{ id: "cancel-test", endpoint: "https://time.example/now" }],
    fetchImpl: async (_url, options) => {
      requestSignal = options.signal;
      return new Promise((_resolve, reject) => {
        options.signal.addEventListener("abort", () => {
          const error = new Error("request aborted");
          error.name = "AbortError";
          reject(error);
        }, { once: true });
      });
    }
  });
  await Promise.resolve();
  assert.ok(requestSignal);
  client.stop();
  const result = await starting;
  assert.equal(requestSignal.aborted, true);
  assert.equal(result.error, "SYNC_CANCELLED");
  assert.equal(client.status().running, false);
  assert.equal(scheduled.length, 0);
});

test("a queued poll callback cannot restart polling after stop", async () => {
  const sandbox = loadAuthorityClient();
  const client = sandbox.HavenTimeAuthorityClient;
  const scheduled = [];
  sandbox.setTimeout = fn => { scheduled.push(fn); return scheduled.length; };
  sandbox.clearTimeout = () => {};
  let fetchCount = 0;
  const result = await client.start({
    providers: [{ id: "poll-test", endpoint: "https://time.example/now" }],
    fetchImpl: async () => {
      fetchCount += 1;
      const epoch = sandbox.HavenWorldTimeConfig.realEpochUnixMs;
      return { ok: true, json: async () => ({ unix_ms: epoch + 1000 }) };
    }
  });
  assert.equal(result.ok, true);
  assert.equal(scheduled.length, 1);
  client.stop();
  await scheduled[0]();
  assert.equal(fetchCount, 1);
  assert.equal(scheduled.length, 1);
  assert.equal(client.status().running, false);
});

test("runtime destroy stops the public time client and removes mobile global listeners", () => {
  const destroyAt = source.lastIndexOf("    destroy() {");
  const destroyEnd = source.indexOf("\n    }\n  };", destroyAt);
  const destroyBody = source.slice(destroyAt, destroyEnd);
  assert.ok(destroyAt >= 0 && destroyEnd > destroyAt);
  assert.ok(destroyBody.includes("HavenTimeAuthorityClient.stop();"));
  assert.ok(source.includes('window.addEventListener("orientationchange", handleMobileOrientationChange)'));
  assert.ok(source.includes('window.removeEventListener("orientationchange", handleMobileOrientationChange)'));
  assert.ok(source.includes('window.addEventListener("resize", handleMobileControlResize)'));
  assert.ok(source.includes('window.removeEventListener("resize", handleMobileControlResize)'));
  assert.ok(source.includes("mobileControlLayoutTimer !== null"));
});

test("runtime destroy runs cleanup callbacks in reverse order and continues after a cleanup error", () => {
  const destroyAt = source.lastIndexOf("    destroy() {");
  const destroyEnd = source.indexOf("\n    }\n  };", destroyAt);
  const body = source.slice(destroyAt, destroyEnd);
  assert.ok(body.includes("if (destroyed) return;"));
  assert.ok(body.includes("for (let index = cleanup.length - 1; index >= 0; index--)"));
  assert.ok(body.includes("catch (error) { cleanupErrors.push"));
  assert.ok(body.includes("cleanup.length = 0;"));
});

test("runtime-owned delayed callbacks are tracked and cancelled on destroy", () => {
  assert.ok(source.includes("const runtimeTimeouts = new Set();"));
  assert.ok(source.includes("function scheduleRuntimeTimeout(callback, delay)"));
  assert.ok(source.includes("function clearRuntimeTimeout(handle)"));
  for (const call of [
    "modeHintTimer = scheduleRuntimeTimeout(",
    "statusTimer = scheduleRuntimeTimeout(",
    "digHoldTimer = scheduleRuntimeTimeout(",
    "mobileControlLayoutTimer = scheduleRuntimeTimeout(",
    'scheduleRuntimeTimeout(function () { applySanchosInspectSpawn("t0"); }, 0)',
    'scheduleRuntimeTimeout(function () { applySanchosInspectSpawn("t500"); }, 500)',
    'scheduleRuntimeTimeout(function () { applySanchosInspectSpawn("t1500"); }, 1500)',
    'scheduleRuntimeTimeout(()=>{if(habitatGateButton)habitatGateButton.style.display="none";},5000)'
  ]) assert.ok(source.includes(call), call);
  const destroyAt = source.lastIndexOf("    destroy() {");
  const destroyEnd = source.indexOf("\n    }\n  };", destroyAt);
  const body = source.slice(destroyAt, destroyEnd);
  assert.ok(body.includes("for (const timer of runtimeTimeouts) clearTimeout(timer);"));
  assert.ok(body.includes("runtimeTimeouts.clear();"));
  assert.ok(source.includes("pendingOwnedTimeouts: runtimeTimeouts.size"));
  assert.ok(source.includes("const runtimeWaiters = new Set();"));
  assert.ok(source.includes("function waitForRuntime(delay)"));
  assert.ok(source.includes("if (destroyed) return null;"));
  assert.ok(source.includes("for (const cancel of Array.from(runtimeWaiters)) cancel();"));
  assert.ok(source.includes("await waitForRuntime(wait)"));
  assert.ok(source.includes("animationFrame = 0;"));
});
