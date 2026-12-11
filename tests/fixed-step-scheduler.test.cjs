"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const releasePath = path.join(__dirname, "..", "v-0-6-XXX", "KEPLER-REACH_v0.6.155.js");
const source = fs.readFileSync(releasePath, "utf8");

function loadScheduler() {
  const start = source.indexOf("// FIXED-STEP SCHEDULER FACTORY");
  const end = source.indexOf("const PLAYER_JUMP_SPEED", start);
  assert.ok(start >= 0 && end > start, "FixedStepScheduler block must exist before player physics constants");
  const sandbox = {};
  vm.runInNewContext(source.slice(start, end) + "\nthis.FixedStepScheduler = FixedStepScheduler;", sandbox, {
    filename: "FixedStepScheduler.extract.js"
  });
  return sandbox.FixedStepScheduler;
}

test("fixed-step scheduler is exposed separately from the world clock", () => {
  assert.ok(source.includes("simulation:{fixedStepScheduler:FixedStepScheduler}"));
  assert.ok(source.includes("not the world clock"));
});

test("accumulator emits only complete fixed steps", () => {
  const scheduler = loadScheduler().create({ stepSeconds: 0.02, maxStepsPerAdvance: 4, maxFrameDeltaSeconds: 0.2, maxBacklogSeconds: 0.2 });
  assert.equal(scheduler.advance(0.01).steps, 0);
  const result = scheduler.advance(0.01);
  assert.equal(result.steps, 1);
  assert.equal(result.simulatedSeconds, 0.02);
  assert.equal(result.backlogSeconds, 0);
});

test("maximum steps per frame bounds catch-up work and retains the backlog", () => {
  const scheduler = loadScheduler().create({ stepSeconds: 0.1, maxStepsPerAdvance: 2, maxFrameDeltaSeconds: 1, maxBacklogSeconds: 0.5 });
  const first = scheduler.advance(0.5);
  assert.equal(first.steps, 2);
  assert.ok(Math.abs(first.backlogSeconds - 0.3) < 1e-12);
  assert.equal(first.droppedSeconds, 0);
  const second = scheduler.advance(0);
  assert.equal(second.steps, 2);
  assert.ok(Math.abs(second.backlogSeconds - 0.1) < 1e-12);
});

test("oversized frame delta and excessive backlog are explicitly reported as dropped time", () => {
  const scheduler = loadScheduler().create({ stepSeconds: 0.1, maxStepsPerAdvance: 1, maxFrameDeltaSeconds: 0.5, maxBacklogSeconds: 0.2 });
  const result = scheduler.advance(1);
  assert.equal(result.steps, 1);
  assert.ok(Math.abs(result.simulatedSeconds - 0.1) < 1e-12);
  assert.ok(Math.abs(result.backlogSeconds - 0.2) < 1e-12);
  assert.ok(Math.abs(result.droppedSeconds - 0.7) < 1e-12);
  assert.ok(Math.abs(result.totalDroppedSeconds - 0.7) < 1e-12);
});

test("scheduler validates configuration and elapsed time", () => {
  const factory = loadScheduler();
  assert.throws(() => factory.create({ stepSeconds: 0 }), /stepSeconds/);
  assert.throws(() => factory.create({ stepSeconds: 0.2, maxBacklogSeconds: 0.1 }), /at least one simulation step/);
  const scheduler = factory.create();
  assert.throws(() => scheduler.advance(-0.1), /cannot be negative/);
  assert.throws(() => scheduler.advance(Number.NaN), /finite number/);
});

test("reset clears backlog and diagnostic totals", () => {
  const scheduler = loadScheduler().create({ stepSeconds: 0.1, maxStepsPerAdvance: 1, maxFrameDeltaSeconds: 1, maxBacklogSeconds: 0.5 });
  scheduler.advance(0.4);
  const reset = scheduler.reset();
  assert.equal(reset.backlogSeconds, 0);
  assert.equal(reset.totalSimulatedSeconds, 0);
  assert.equal(reset.totalDroppedSeconds, 0);
});
