"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const schemaPath = path.join(__dirname, "../docs/schemas/kepler-haven-survey-record-v4.schema.json");
const schema = JSON.parse(fs.readFileSync(schemaPath, "utf8"));

test("Surveyor v4 schema requires source, coordinate frames and coverage classification", () => {
  assert.equal(schema.properties.schema.const, "kepler-haven-survey-record/4");
  for (const key of ["schema", "capturedAt", "runtimeRelease", "source", "room", "playerLocation", "inspectionTarget", "coordinateFrames", "coverage", "measurements"]) {
    assert.ok(schema.required.includes(key), "Missing required Surveyor v4 field: " + key);
  }
  for (const key of ["measured", "observed", "inferred", "unverified"]) {
    assert.ok(schema.properties.coverage.properties.evidenceClassification.required.includes(key), "Missing evidence class: " + key);
  }
  assert.equal(schema.properties.coverage.properties.complete.const, false);
  assert.equal(schema.properties.coverage.properties.triangleCollisionValidation.const, false);
});

test("Surveyor v4 measurement records declare world-space metre endpoints", () => {
  const measurement = schema.properties.measurements.items;
  assert.equal(measurement.properties.coordinateFrame.const, "world");
  assert.equal(measurement.properties.pointCoordinateFrame.const, "world");
  assert.equal(measurement.properties.units.const, "m");
  assert.ok(measurement.required.includes("pointA"));
  assert.ok(measurement.required.includes("pointB"));
});
