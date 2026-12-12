"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const sourcePath = path.join(__dirname, "../v-0-6-XXX/KEPLER-REACH_v0.6.178.js");
const source = fs.readFileSync(sourcePath, "utf8");

test("spatial inventory reconciliation counter accounts for every candidate exactly once", () => {
  const start = source.indexOf("function createSpatialInventoryReconciliationCounter()");
  const end = source.indexOf("function inspectHavenSpatialScene", start);
  assert.ok(start >= 0 && end > start, "counter helper must remain adjacent to the spatial inspector");
  const helper = source.slice(start, end);
  const createCounter = vm.runInNewContext(helper + "\ncreateSpatialInventoryReconciliationCounter");
  const counter = createCounter();

  for (const outcome of [
    "included",
    "missingObject",
    "nonObject3D",
    "duplicateObjectReference",
    "invalidBounds",
    "inspectionError"
  ]) counter.record(outcome);

  assert.deepEqual(JSON.parse(JSON.stringify(counter.snapshot())), {
    candidates: 6,
    included: 1,
    missingObject: 1,
    nonObject3D: 1,
    duplicateObjectReference: 1,
    invalidBounds: 1,
    inspectionError: 1,
    accountedRecords: 6,
    accountingComplete: true
  });
  assert.throws(() => counter.record("unclassified"), /Unknown spatial inventory outcome/);
});

test("spatial inspector separately accounts active entities and supplemental physical objects", () => {
  assert.ok(source.includes('for(const entity of activeEntities)add(entity,entity.object,"entity")'));
  assert.ok(source.includes('for(const object of solidColliders)add(null,object,"supplemental")'));
  assert.ok(source.includes('for(const object of walkableSurfaces)add(null,object,"supplemental")'));
  assert.ok(source.includes("entriesFromActiveEntityObjects:entityReconciliation.included"));
  assert.ok(source.includes("entriesFromSupplementalPhysicalObjects:supplementalReconciliation.included"));
  assert.ok(source.includes("totalInspectedEntries:entries.length"));
  assert.ok(source.includes("accountingComplete:entityReconciliation.accountingComplete&&supplementalReconciliation.accountingComplete"));
});
