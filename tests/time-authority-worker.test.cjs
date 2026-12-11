"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const workerUrl = pathToFileURL(path.join(__dirname, "..", "services", "haven-time-authority", "worker.mjs")).href;

test("time authority serves a fresh UTC millisecond sample with no-store CORS headers", async () => {
  const { default: worker } = await import(workerUrl);
  const response = await worker.fetch(new Request("https://authority.example/time", { method: "GET" }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), "*");
  assert.match(response.headers.get("cache-control"), /no-store/);
  const body = await response.json();
  assert.equal(body.schema, "kepler-haven-time-authority/1");
  assert.equal(body.authorityId, "haven-time-authority");
  assert.equal(body.sequence, body.unixTimeMs);
  assert.ok(Number.isSafeInteger(body.unixTimeMs));
  assert.ok(body.unixTimeMs > 0);
});

test("time authority supports browser preflight without credentials", async () => {
  const { default: worker } = await import(workerUrl);
  const response = await worker.fetch(new Request("https://authority.example/time", { method: "OPTIONS" }));
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), "*");
  assert.match(response.headers.get("access-control-allow-methods"), /GET/);
});

test("time authority rejects unknown paths and non-GET methods", async () => {
  const { default: worker } = await import(workerUrl);
  const missing = await worker.fetch(new Request("https://authority.example/other", { method: "GET" }));
  assert.equal(missing.status, 404);
  const method = await worker.fetch(new Request("https://authority.example/time", { method: "POST" }));
  assert.equal(method.status, 405);
});
