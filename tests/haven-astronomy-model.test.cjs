"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const releasePath = path.join(__dirname, "..", "v-0-6-XXX", "KEPLER-REACH_v" + JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version + ".js");
const source = fs.readFileSync(releasePath, "utf8");

function loadAstronomyModel() {
  const start = source.indexOf("// HAVEN ASTRONOMY MODEL");
  const end = source.indexOf("// FIXED-STEP SCHEDULER FACTORY", start);
  assert.ok(start >= 0 && end > start, "HavenAstronomyModel block must be present before the scheduler");
  const sandbox = {};
  vm.runInNewContext(source.slice(start, end) + "\nthis.HavenAstronomyModel = HavenAstronomyModel;", sandbox, {
    filename: "HavenAstronomyModel.extract.js"
  });
  return sandbox.HavenAstronomyModel;
}

test("astronomy model is exposed separately from clock math and physics scheduling", () => {
  assert.ok(source.includes("model:HavenAstronomyModel"));
  assert.ok(source.includes("timestamp-derived when authority is synchronized"));
  assert.ok(source.includes("simulation:{fixedStepScheduler:FixedStepScheduler}"));
});

test("default Haven calendar uses a 24-hour clock day, six-hour real rotation and 360-day year", () => {
  const model = loadAstronomyModel();
  assert.equal(model.defaults.havenDaySeconds, 86_400);
  assert.equal(model.defaults.havenYearDays, 360);
  assert.equal(model.defaults.havenDaySeconds * model.defaults.havenYearDays, 31_104_000);
  assert.equal(model.defaults.axialTiltDegrees, 23.44);
});

test("the same world timestamp always produces identical orbital and seasonal state", () => {
  const model = loadAstronomyModel();
  const a = model.stateAt(123_456_789);
  const b = model.stateAt(123_456_789);
  assert.deepEqual({ ...a }, { ...b });
});

test("seasonal solar declination reaches both solstices and both equinoxes", () => {
  const model = loadAstronomyModel();
  const year = 86_400 * 360;
  const spring = model.stateAt(0);
  const summer = model.stateAt(year / 4);
  const autumn = model.stateAt(year / 2);
  const winter = model.stateAt(year * 3 / 4);
  assert.equal(spring.northernSeason, "spring");
  assert.equal(summer.northernSeason, "summer");
  assert.equal(autumn.northernSeason, "autumn");
  assert.equal(winter.northernSeason, "winter");
  assert.ok(Math.abs(spring.solarDeclinationDegrees) < 1e-10);
  assert.ok(Math.abs(autumn.solarDeclinationDegrees) < 1e-10);
  assert.ok(Math.abs(summer.solarDeclinationDegrees - 23.44) < 1e-10);
  assert.ok(Math.abs(winter.solarDeclinationDegrees + 23.44) < 1e-10);
  assert.equal(summer.southernSeason, "winter");
});

test("day, year, Luna and station phases wrap deterministically", () => {
  const model = loadAstronomyModel();
  const state = model.stateAt(86_400 * 360);
  assert.equal(state.dayPhase, 0);
  assert.equal(state.yearPhase, 0);
  assert.equal(state.lunaPhase, 0);
  assert.equal(state.lastStopPhase, 0);
  assert.ok(model.stateAt(-1).dayPhase >= 0);
});

test("equinox daylight is twelve hours at the equator and high latitudes", () => {
  const model = loadAstronomyModel();
  const equinox = model.stateAt(0);
  assert.ok(Math.abs(model.daylightHoursAtLatitude(0, equinox.solarDeclinationRadians) - 12) < 1e-10);
  assert.ok(Math.abs(model.daylightHoursAtLatitude(65, equinox.solarDeclinationRadians) - 12) < 1e-10);
});

test("axial tilt changes daylight length in opposite hemispheres", () => {
  const model = loadAstronomyModel();
  const summer = model.stateAt(86_400 * 360 / 4);
  const north = model.daylightHoursAtLatitude(65, summer.solarDeclinationRadians);
  const south = model.daylightHoursAtLatitude(-65, summer.solarDeclinationRadians);
  assert.ok(north > 12);
  assert.ok(south < 12);
  assert.ok(Math.abs(north + south - 24) < 1e-9);
});

test("polar day and polar night are bounded to full-day or zero daylight", () => {
  const model = loadAstronomyModel();
  const tilt = 23.44 * Math.PI / 180;
  assert.equal(model.daylightHoursAtLatitude(90, tilt), 24);
  assert.equal(model.daylightHoursAtLatitude(-90, tilt), 0);
});

test("solar altitude is highest at local noon and lowest at local midnight", () => {
  const model = loadAstronomyModel();
  const state = model.stateAt(0);
  const noon = model.solarAltitudeRadians(0, state.solarDeclinationRadians, 0);
  const midnight = model.solarAltitudeRadians(0, state.solarDeclinationRadians, Math.PI);
  assert.ok(noon > midnight);
  assert.ok(Math.abs(noon - Math.PI / 2) < 1e-10);
  assert.ok(Math.abs(midnight + Math.PI / 2) < 1e-10);
});

test("invalid astronomical periods, tilts and geographic coordinates are rejected", () => {
  const model = loadAstronomyModel();
  assert.throws(() => model.stateAt(0, { havenDaySeconds: 0 }), /havenDaySeconds/);
  assert.throws(() => model.stateAt(0, { axialTiltDegrees: 90 }), /axialTiltDegrees/);
  assert.throws(() => model.daylightHoursAtLatitude(91, 0), /latitudeDegrees/);
  assert.throws(() => model.solarAltitudeAt(0, 181, 0), /longitudeDegrees/);
});

test("live celestial transforms use the synchronized world timestamp and freeze on stale samples", () => {
  assert.ok(source.includes('WorldClockService.snapshot(performance.now())'));
  assert.ok(source.includes('HavenAstronomyModel.stateAt(worldClockSnapshot.worldSeconds)'));
  assert.ok(source.includes('worldClockSnapshot.status==="SYNCED"'));
  assert.ok(source.includes('worldClockSnapshot.status==="UNSYNCED"'));
  assert.ok(source.includes('STALE authority samples deliberately freeze'));
  assert.ok(source.includes('planetWorld.rotation.set(celestial.axialTiltRadians,celestial.spinRadians,0,"XYZ")'));
});

test("legacy unsynchronized fallback preserves the canonical six-hour Haven rotation", () => {
  assert.match(source, /const HAVEN_DAY_SECONDS=21600, HAVEN_YEAR_SECONDS=7776000, LUNA_ORBIT_SECONDS=648000, LAST_STOP_ORBIT_SECONDS=43200;/);
  assert.match(source, /six-hour rotation/);
});

test("solar events are reported in Haven's 24-hour local solar clock", () => {
  const model = loadAstronomyModel();
  const primeMeridian = model.solarEventsAt(0, 0, 0);
  assert.equal(primeMeridian.type, "normal");
  assert.ok(Math.abs(primeMeridian.daylightHavenHours - 12) < 1e-10);
  assert.ok(Math.abs(primeMeridian.sunriseHavenHour - 6) < 1e-10);
  assert.ok(Math.abs(primeMeridian.sunsetHavenHour - 18) < 1e-10);
  const east = model.solarEventsAt(0, 90, 0);
  assert.ok(Math.abs(east.sunriseHavenHour - 0) < 1e-10);
  assert.ok(Math.abs(east.sunsetHavenHour - 12) < 1e-10);
});

test("solar events identify polar day and polar night without fabricated sunrise times", () => {
  const model = loadAstronomyModel();
  const year = model.defaults.havenDaySeconds * model.defaults.havenYearDays;
  const summer = year / 4;
  const polarDay = model.solarEventsAt(90, 0, summer);
  const polarNight = model.solarEventsAt(-90, 0, summer);
  assert.equal(polarDay.type, "polar-day");
  assert.equal(polarDay.daylightHavenHours, 24);
  assert.equal(polarDay.sunriseHavenHour, null);
  assert.equal(polarNight.type, "polar-night");
  assert.equal(polarNight.daylightHavenHours, 0);
  assert.equal(polarNight.sunsetHavenHour, null);
  assert.throws(() => model.solarEventsAt(91, 0, summer), /latitudeDegrees/);
});
