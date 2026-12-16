"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const releasePath = path.join(__dirname, "..", "v-0-6-XXX", "KEPLER-REACH_v" + JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version + ".js");
const source = fs.readFileSync(releasePath, "utf8");

function loadScheduleModel() {
  const astronomyStart = source.indexOf("// HAVEN ASTRONOMY MODEL");
  const epochStart = source.indexOf("// HAVEN WORLD-TIME EPOCH AND CALENDAR", astronomyStart);
  const calendarStart = source.indexOf("const HavenCalendarModel", epochStart);
  const scheduleStart = source.indexOf("// HAVEN DAILY SCHEDULE MODEL", calendarStart);
  const schedulerStart = source.indexOf("// FIXED-STEP SCHEDULER FACTORY", scheduleStart);
  assert.ok(astronomyStart >= 0 && epochStart > astronomyStart && scheduleStart > calendarStart && schedulerStart > scheduleStart);
  const sandbox = {};
  vm.runInNewContext(
    source.slice(astronomyStart, epochStart) +
    source.slice(epochStart, scheduleStart) +
    source.slice(scheduleStart, schedulerStart) +
    "\nthis.HavenScheduleModel = HavenScheduleModel; this.HavenCalendarModel = HavenCalendarModel;",
    sandbox,
    { filename: "HavenScheduleModel.extract.js" }
  );
  return sandbox.HavenScheduleModel;
}

const HOUR = 3600;
const DAY = 86_400;

test("daily schedule API is exposed under the permanent Haven time service", () => {
  assert.ok(source.includes("schedules:HavenScheduleModel"));
  assert.ok(source.includes("half-open [startSecond,endSecond)"));
});

test("normal daily intervals use inclusive start and exclusive end", () => {
  const model = loadScheduleModel();
  const schedule = {
    id: "shop",
    default: { state: "closed" },
    segments: [{ id: "open", startSecond: 2 * HOUR, endSecond: 5 * HOUR, state: "open", locationId: "shop-front" }]
  };
  assert.equal(model.evaluate(schedule, 2 * HOUR).state, "open");
  assert.equal(model.evaluate(schedule, 4 * HOUR).state, "open");
  assert.equal(model.evaluate(schedule, 5 * HOUR).state, "closed");
  assert.equal(model.evaluate(schedule, HOUR).state, "closed");
});

test("NPC military-time shifts use 17:00 as the correct Haven clock boundary", () => {
  const model = loadScheduleModel();
  const schedule = {
    id: "evening-shift",
    default: { state: "off-duty" },
    segments: [{ id: "work", startSecond: 17 * HOUR, endSecond: 22 * HOUR, state: "working" }]
  };
  assert.equal(model.evaluate(schedule, 17 * HOUR - 1).state, "off-duty");
  assert.equal(model.evaluate(schedule, 17 * HOUR).state, "working");
  assert.equal(model.evaluate(schedule, 21 * HOUR + 59 * 60).state, "working");
  assert.equal(model.evaluate(schedule, 22 * HOUR).state, "off-duty");
});

test("overnight intervals remain active across Haven midnight", () => {
  const model = loadScheduleModel();
  const schedule = {
    id: "night-shift",
    segments: [{ id: "sleep", startSecond: 5 * HOUR, endSecond: HOUR, state: "sleeping" }]
  };
  assert.equal(model.evaluate(schedule, 5 * HOUR).state, "sleeping");
  assert.equal(model.evaluate(schedule, 21_000).state, "sleeping");
  assert.equal(model.evaluate(schedule, 0).state, "sleeping");
  assert.equal(model.evaluate(schedule, HOUR).active, false);
});

test("overlapping intervals resolve by priority and stable segment ID", () => {
  const model = loadScheduleModel();
  const schedule = {
    id: "priority",
    segments: [
      { id: "work", startSecond: 2 * HOUR, endSecond: 4 * HOUR, state: "working", priority: 1 },
      { id: "emergency", startSecond: 3 * HOUR, endSecond: 5 * HOUR, state: "emergency", priority: 10 },
      { id: "alpha", startSecond: 3 * HOUR, endSecond: 5 * HOUR, state: "alpha", priority: 10 }
    ]
  };
  assert.equal(model.evaluate(schedule, 3 * HOUR).segmentId, "alpha");
  assert.equal(model.evaluate(schedule, 3 * HOUR).state, "alpha");
});

test("fallback state applies outside all active intervals", () => {
  const model = loadScheduleModel();
  const result = model.evaluate({
    id: "fallback",
    default: { state: "at-home", locationId: "home" },
    segments: [{ id: "shift", startSecond: 2 * HOUR, endSecond: 4 * HOUR, state: "working" }]
  }, 5 * HOUR);
  assert.equal(result.active, false);
  assert.equal(result.state, "at-home");
  assert.equal(result.locationId, "home");
});

test("day-of-year filters restrict schedule applicability", () => {
  const model = loadScheduleModel();
  const schedule = {
    id: "seasonal-job",
    daysOfYear: [1, 2],
    default: { state: "off-season" },
    segments: [{ id: "harvest", startSecond: 0, endSecond: 3 * HOUR, state: "harvesting" }]
  };
  assert.equal(model.evaluate(schedule, 0).state, "harvesting");
  assert.equal(model.evaluate(schedule, 2 * DAY).applicable, false);
  assert.equal(model.evaluate(schedule, 2 * DAY).state, "off-season");
});

test("season filters honor the selected hemisphere", () => {
  const model = loadScheduleModel();
  const northern = {
    id: "north-summer",
    seasons: ["summer"],
    segments: [{ id: "season-work", startSecond: 0, endSecond: DAY - 1, state: "working" }]
  };
  const southern = { ...northern, id: "south-winter", hemisphere: "south", seasons: ["winter"] };
  const summerTimestamp = 90 * DAY;
  assert.equal(model.evaluate(northern, summerTimestamp).applicable, true);
  assert.equal(model.evaluate(southern, summerTimestamp).applicable, true);
  assert.equal(model.evaluate({ ...northern, seasons: ["winter"] }, summerTimestamp).applicable, false);
});

test("next transition is returned as an absolute world timestamp", () => {
  const model = loadScheduleModel();
  const schedule = {
    id: "transitions",
    segments: [{ id: "work", startSecond: 2 * HOUR, endSecond: 4 * HOUR, state: "working" }]
  };
  const result = model.evaluate(schedule, HOUR);
  assert.equal(result.nextTransitionWorldSeconds, 2 * HOUR);
  assert.equal(result.secondsUntilTransition, HOUR);
  const active = model.evaluate(schedule, 3 * HOUR);
  assert.equal(active.nextTransitionWorldSeconds, 4 * HOUR);
});

test("a transition exactly at the current boundary points to the next daily occurrence", () => {
  const model = loadScheduleModel();
  const schedule = {
    id: "boundary",
    segments: [{ id: "work", startSecond: 2 * HOUR, endSecond: 4 * HOUR, state: "working" }]
  };
  assert.equal(model.evaluate(schedule, 2 * HOUR).nextTransitionWorldSeconds, 4 * HOUR);
});

test("same world timestamp always derives the same schedule state without replaying missed frames", () => {
  const model = loadScheduleModel();
  const schedule = {
    id: "permanent",
    default: { state: "resting" },
    segments: [{ id: "shift", startSecond: HOUR, endSecond: 3 * HOUR, state: "working", locationId: "workplace" }]
  };
  const a = model.evaluate(schedule, 123 * DAY + 2 * HOUR);
  const b = model.evaluate(schedule, 123 * DAY + 2 * HOUR);
  assert.deepEqual({ ...a }, { ...b });
  assert.equal(a.state, "working");
  assert.equal(a.year, 1);
  assert.equal(a.dayOfYear, 124);
});

test("invalid schedule identities, intervals, priorities, days and seasons are rejected", () => {
  const model = loadScheduleModel();
  assert.throws(() => model.evaluate({ segments: [] }, 0), /schedule.id/);
  assert.throws(() => model.evaluate({ id: "bad", segments: [{ id: "x", startSecond: 0, endSecond: 0 }] }, 0), /boundaries/);
  assert.throws(() => model.evaluate({ id: "bad", segments: [{ id: "x", startSecond: -1, endSecond: 10 }] }, 0), /boundaries/);
  assert.throws(() => model.evaluate({ id: "bad", daysOfYear: [361], segments: [] }, 0), /daysOfYear/);
  assert.throws(() => model.evaluate({ id: "bad", seasons: ["monsoon"], segments: [] }, 0), /seasons/);
  assert.throws(() => model.evaluate({ id: "bad", hemisphere: "east", segments: [] }, 0), /hemisphere/);
});
