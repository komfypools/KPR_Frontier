"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { validate, compare } = require("../tools/spacetool/report-tool.cjs");
function report(findings = []) {
  return {
    schema: "kepler-spatial-inspection/2", status: "REVIEW_REQUIRED",
    scope: "registered test inventory", coordinateFrame: "Three.js world space; metres",
    counts: { inspected: 2, activeWorldEntities: 1, railway: 1, spaceport: 0, settlement: 0, buildings: 0, solidColliders: 1, walkableSurfaces: 0 },
    checks: [{ name: "railway-spaceport", status: "UNVERIFIED", comparisons: 0, overlapCount: 0 }],
    findings, auditCounts: {}, registrationAudit: {},
    objects: [], coverage: { complete: false, registeredInventoryOnly: true, meshLevelConfirmation: false },
    limitations: ["Registered inventory only."]
  };
}
test("accepts the current SpaceTool inspection contract", () => assert.deepEqual(validate(report()), []));
test("rejects wrong schema, missing fields and invalid findings", () => {
  const value = report([{ severity: "fatal", code: "", evidence: null }]);
  value.schema = "unknown";
  assert.ok(validate(value).length >= 4);
});
test("never permits registered-inventory-only reports to claim complete coverage", () => {
  const value = report(); value.coverage.complete = true;
  assert.ok(validate(value).some(x => x.includes("registered-inventory-only")));
});
test("compares findings by stable code and logical evidence identity", () => {
  const before = report([{ severity: "error", code: "RAILWAY_SPACEPORT_OVERLAP", message: "old wording", evidence: { a: { id: "rail" }, b: { id: "port" } } }]);
  const after = report([{ severity: "error", code: "RAILWAY_SPACEPORT_OVERLAP", message: "new wording", evidence: { a: { id: "port" }, b: { id: "rail" } } }, { severity: "warning", code: "MISSING_COLLIDER_REGISTRATION", message: "missing", evidence: { id: "deck" } }]);
  const diff = compare(before, after);
  assert.equal(diff.summary.added, 1);
  assert.equal(diff.summary.resolved, 0);
  assert.equal(diff.summary.persisting, 1);
});
