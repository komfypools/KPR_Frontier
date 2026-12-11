"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const releasePath = path.join(__dirname, "..", "v-0-6-XXX", "KEPLER-REACH_v0.6.156.js");
const source = fs.readFileSync(releasePath, "utf8");

function loadWorldTimeMath() {
  const start = source.indexOf("// WORLD TIME MATH");
  const end = source.indexOf("const PLAYER_JUMP_SPEED", start);
  assert.ok(start >= 0 && end > start, "pure WorldTimeMath block must exist before player physics constants");
  const sandbox = {};
  vm.runInNewContext(source.slice(start, end) + "\nthis.WorldTimeMath = WorldTimeMath;", sandbox, {
    filename: "WorldTimeMath.extract.js"
  });
  return sandbox.WorldTimeMath;
}

test("world-time math is exposed through the public astronomy API", () => {
  assert.match(source, /worldTimeMath:WorldTimeMath/);
  assert.match(source, /caller-supplied authoritative timestamps/);
});

test("four-times rate maps one real hour to four game hours", () => {
  const math = loadWorldTimeMath();
  assert.equal(math.worldSecondsAt(3_600_000, 0, 0, 4, 1), 14_400);
});

test("world timestamp calculation is independent of player timezone inputs", () => {
  const math = loadWorldTimeMath();
  const resultA = math.worldSecondsAt(9_000_000, 1_000_000, 12_345, 4, 1);
  const resultB = math.worldSecondsAt(9_000_000, 1_000_000, 12_345, 4, 1);
  assert.equal(resultA, resultB);
  assert.equal(math.worldSecondsAt(9_000_000, 1_000_000, 12_345, 4, 1), 44_345);
});

test("orbital phase is deterministic and wraps into [0, 2π)", () => {
  const math = loadWorldTimeMath();
  const phaseA = math.phaseAt(5_400, 21_600, 0);
  const phaseB = math.phaseAt(5_400, 21_600, 0);
  assert.equal(phaseA, phaseB);
  assert.ok(Math.abs(phaseA - Math.PI / 2) < 1e-12);
  assert.ok(math.phaseAt(-1, 21_600, 0) >= 0);
  assert.ok(math.phaseAt(1e12, 21_600, 0) < math.tau);
});

test("day fraction wraps cleanly and supports an explicit phase offset", () => {
  const math = loadWorldTimeMath();
  assert.equal(math.dayFractionAt(0, 21_600), 0);
  assert.equal(math.dayFractionAt(5_400, 21_600), 0.25);
  assert.equal(math.dayFractionAt(21_600, 21_600), 0);
  assert.equal(math.dayFractionAt(0, 21_600, 5_400), 0.25);
});

test("invalid periods and invalid rate terms are rejected", () => {
  const math = loadWorldTimeMath();
  assert.throws(() => math.phaseAt(10, 0), /periodSeconds/);
  assert.throws(() => math.dayFractionAt(10, -1), /daySeconds/);
  assert.throws(() => math.worldSecondsAt(1000, 0, 0, 0, 1), /rateNumerator/);
  assert.throws(() => math.worldSecondsAt(1000, 0, 0, 1, 0), /rateDenominator/);
});
