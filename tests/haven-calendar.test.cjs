"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const releasePath = path.join(__dirname, "..", "v-0-6-XXX", "KEPLER-REACH_v" + JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version + ".js");
const source = fs.readFileSync(releasePath, "utf8");

function loadCalendar() {
  const start = source.indexOf("// HAVEN WORLD-TIME EPOCH AND CALENDAR");
  const end = source.indexOf("// FIXED-STEP SCHEDULER FACTORY", start);
  assert.ok(start >= 0 && end > start, "Haven epoch and calendar model must exist before the scheduler");
  const mathStart = source.indexOf("// WORLD TIME MATH");
  const mathEnd = source.indexOf("// WORLD CLOCK SERVICE", mathStart);
  const astronomyStart = source.indexOf("// HAVEN ASTRONOMY MODEL");
  const astronomyEnd = source.indexOf("// HAVEN WORLD-TIME EPOCH AND CALENDAR", astronomyStart);
  const sandbox = {};
  vm.runInNewContext(
    source.slice(mathStart, mathEnd) +
    source.slice(astronomyStart, astronomyEnd) +
    source.slice(start, end) +
    "\nthis.HavenWorldTimeConfig = HavenWorldTimeConfig; this.HavenCalendarModel = HavenCalendarModel;",
    sandbox,
    { filename: "HavenCalendar.extract.js" }
  );
  return { config: sandbox.HavenWorldTimeConfig, calendar: sandbox.HavenCalendarModel };
}

test("fixed Haven epoch is UTC-backed and independent of client timezone", () => {
  const { config } = loadCalendar();
  assert.equal(config.realEpochUnixMs, 1_796_889_600_000);
  assert.equal(config.worldEpochSeconds, 0);
  assert.equal(config.rateNumerator, 4);
  assert.equal(config.rateDenominator, 1);
  assert.equal(config.worldSecondsAtAuthorityUnixMs(config.realEpochUnixMs), 0);
  assert.equal(config.worldSecondsAtAuthorityUnixMs(config.realEpochUnixMs + 3_600_000), 14_400);
});

test("calendar epoch begins at Year 1, Day 1, 00:00", () => {
  const { calendar } = loadCalendar();
  const start = calendar.calendarAt(0);
  assert.equal(start.year, 1);
  assert.equal(start.dayOfYear, 1);
  assert.equal(start.hour, 0);
  assert.equal(start.minute, 0);
  assert.equal(start.second, 0);
  assert.equal(start.season, "spring");
});

test("six real hours of elapsed time advances one Haven calendar day at 4x rate", () => {
  const { config, calendar } = loadCalendar();
  const worldSeconds = config.worldSecondsAtAuthorityUnixMs(config.realEpochUnixMs + 6 * 60 * 60 * 1000);
  const dayTwo = calendar.calendarAt(worldSeconds);
  assert.equal(dayTwo.year, 1);
  assert.equal(dayTwo.dayOfYear, 2);
  assert.equal(dayTwo.hour, 0);
});

test("calendar hour range follows the 24-hour military clock within a six-real-hour rotation", () => {
  const { calendar } = loadCalendar();
  assert.equal(calendar.calendarAt(3_600).hour, 1);
  assert.equal(calendar.calendarAt(43_200).hour, 12);
  assert.equal(calendar.calendarAt(61_200).hour, 17);
  assert.equal(calendar.calendarAt(82_800).hour, 23);
  assert.equal(calendar.calendarAt(86_399).hour, 23);
  assert.equal(calendar.calendarAt(86_400).dayOfYear, 2);
});

test("360-day year and four 90-day seasons advance deterministically", () => {
  const { calendar } = loadCalendar();
  const daySeconds = 86_400;
  assert.equal(calendar.calendarAt(89 * daySeconds).season, "spring");
  assert.equal(calendar.calendarAt(90 * daySeconds).season, "summer");
  assert.equal(calendar.calendarAt(180 * daySeconds).season, "autumn");
  assert.equal(calendar.calendarAt(270 * daySeconds).season, "winter");
  const nextYear = calendar.calendarAt(360 * daySeconds);
  assert.equal(nextYear.year, 2);
  assert.equal(nextYear.dayOfYear, 1);
  assert.equal(nextYear.season, "spring");
});

test("calendar supports negative elapsed timestamps without invalid day or hour values", () => {
  const { calendar } = loadCalendar();
  const beforeEpoch = calendar.calendarAt(-1);
  assert.equal(beforeEpoch.year, 0);
  assert.equal(beforeEpoch.dayOfYear, 360);
  assert.equal(beforeEpoch.hour, 23);
  assert.equal(beforeEpoch.minute, 59);
  assert.equal(beforeEpoch.second, 59);
});

test("public time API and agent state expose the deterministic calendar", () => {
  assert.ok(source.includes("worldSecondsAtAuthorityUnixMs:HavenWorldTimeConfig.worldSecondsAtAuthorityUnixMs"));
  assert.ok(source.includes("calendar:HavenCalendarModel"));
  assert.ok(source.includes("worldCalendar,"));
});
