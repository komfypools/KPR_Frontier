"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { validate, compare, stableFindingKey, validateAcceptedConditions } = require("../tools/spacetool/report-tool.cjs");
function report(findings = [], overrides = {}) {
  return {
    schema: "kepler-spatial-inspection/2", status: "REVIEW_REQUIRED",
    scope: "registered test inventory", coordinateFrame: "Three.js world space; metres",
    counts: { inspected: 2, activeWorldEntities: 1, railway: 1, spaceport: 0, settlement: 0, buildings: 0, solidColliders: 1, walkableSurfaces: 0 },
    checks: [{ name: "railway-spaceport", status: "UNVERIFIED", comparisons: 0, overlapCount: 0 }],
    findings, auditCounts: {}, registrationAudit: {}, objects: [],
    coverage: { complete: false, registeredInventoryOnly: true, meshLevelConfirmation: false },
    limitations: ["Registered inventory only."], ...overrides
  };
}
const finding = (severity, code, id, message, extra = {}) => ({ severity, code, message, evidence: { ...(id ? { id } : {}), ...extra } });
test("accepts the current SpaceTool inspection contract", () => assert.deepEqual(validate(report()), []));
test("rejects wrong schema, missing fields and invalid findings", () => {
  const value = report([{ severity: "fatal", code: "", message: 3, evidence: null }]);
  value.schema = "unknown";
  assert.ok(validate(value).length >= 5);
});
test("never permits registered-inventory-only reports to claim complete coverage", () => {
  const value = report(); value.coverage.complete = true;
  assert.ok(validate(value).some(x => x.includes("registered-inventory-only")));
});
test("preserves duplicate findings instead of overwriting identical stable keys", () => {
  const f = finding("error", "OVERLAP", "rail-port", "AABB overlap");
  const before = report([f, f]);
  const after = report([f, f, f]);
  const diff = compare(before, after);
  assert.equal(diff.summary.persisting, 2);
  assert.equal(diff.summary.added, 1);
  assert.equal(diff.summary.resolved, 0);
});
test("matches pair identities independent of endpoint ordering", () => {
  const before = report([{ severity: "error", code: "PAIR", message: "old", evidence: { a: { id: "rail" }, b: { id: "port" } } }]);
  const after = report([{ severity: "error", code: "PAIR", message: "new", evidence: { a: { id: "port" }, b: { id: "rail" } } }]);
  const diff = compare(before, after);
  assert.equal(diff.summary.persisting, 1);
  assert.equal(diff.summary.messageChanged, 1);
});
test("anonymous findings use semantic/message fallback rather than one shared empty identity", () => {
  const a = finding("warning", "UNREGISTERED", null, "first anonymous issue");
  const b = finding("warning", "UNREGISTERED", null, "second anonymous issue");
  assert.notEqual(stableFindingKey(a), stableFindingKey(b));
  const namedA = finding("warning", "UNREGISTERED", null, "wording one", { name: "bridge deck" });
  const namedB = finding("warning", "UNREGISTERED", null, "wording two", { name: "bridge deck" });
  assert.equal(stableFindingKey(namedA), stableFindingKey(namedB));
  const diff = compare(report([a]), report([b]));
  assert.equal(diff.summary.added, 1);
  assert.equal(diff.summary.resolved, 1);
});
test("severity changes are retained as persisting findings and called out separately", () => {
  const before = report([finding("warning", "FEATURE", "shop", "missing door")]);
  const after = report([finding("error", "FEATURE", "shop", "missing door")]);
  const diff = compare(before, after);
  assert.equal(diff.summary.persisting, 1);
  assert.equal(diff.summary.severityChanged, 1);
  assert.equal(diff.severityChanges[0].from, "warning");
  assert.equal(diff.severityChanges[0].to, "error");
});
test("coverage regression prevents missing findings being declared resolved", () => {
  const before = report([finding("error", "MISSING", "building", "missing wall")]);
  const after = report([], { counts: { ...before.counts, inspected: 1 } });
  const diff = compare(before, after);
  assert.equal(diff.coverage.regressed, true);
  assert.equal(diff.summary.resolved, 0);
  assert.equal(diff.summary.unverified, 1);
  assert.ok(diff.coverage.regressionReasons.some(x => x.includes("inspected")));
});
test("a finding can resolve only when coverage has not regressed", () => {
  const before = report([finding("error", "MISSING", "building", "missing wall")]);
  const after = report([]);
  const diff = compare(before, after);
  assert.equal(diff.summary.resolved, 1);
  assert.equal(diff.summary.unverified, 0);
});
test("accepted conditions annotate but never remove or resolve findings", () => {
  const f = finding("error", "BUILDING_FEATURE_MISSING", "shop", "missing wall", { feature: "walls" });
  const conditions = [{ id: "AC-1", code: f.code, evidenceId: "shop", feature: "walls", rationale: "Temporary legacy structure pending rebuild.", evidence: "Captured live feature inventory; building rebuild is tracked in BLDG-001.", owner: "world team", acceptedAt: "2026-12-01T00:00:00Z", reviewAt: "2027-01-01T00:00:00Z", expiresAt: "2027-02-01T00:00:00Z" }];
  const diff = compare(report([]), report([f]), { acceptedConditions: conditions, now: "2026-12-15T00:00:00Z" });
  assert.equal(diff.summary.added, 1);
  assert.equal(diff.summary.accepted, 1);
  assert.equal(diff.added[0].acceptedCondition.status, "ACCEPTED");
});
test("accepted conditions surface review-due and expired states", () => {
  const f = finding("error", "BUILDING_FEATURE_MISSING", "shop", "missing wall");
  const c = { id: "AC-2", code: f.code, evidenceId: "shop", rationale: "Temporary.", evidence: "Recorded live spatial capture.", owner: "team", acceptedAt: "2026-01-01T00:00:00Z", reviewAt: "2026-02-01T00:00:00Z", expiresAt: "2026-03-01T00:00:00Z" };
  assert.equal(compare(report([]), report([f]), { acceptedConditions: [c], now: "2026-02-10T00:00:00Z" }).added[0].acceptedCondition.status, "REVIEW_DUE");
  assert.equal(compare(report([]), report([f]), { acceptedConditions: [c], now: "2026-04-10T00:00:00Z" }).added[0].acceptedCondition.status, "EXPIRED");
});
test("findingKey-only exceptions do not overmatch every finding with the same code", () => {
  const f = finding("error", "FEATURE", "shop", "missing wall");
  const condition = { id: "AC-3", code: "FEATURE", findingKey: "different-key", rationale: "Temporary.", evidence: "Captured report.", owner: "team", acceptedAt: "2026-01-01T00:00:00Z", reviewAt: "2026-02-01T00:00:00Z", expiresAt: "2026-03-01T00:00:00Z" };
  const diff = compare(report([]), report([f]), { acceptedConditions: [condition], now: "2026-01-15T00:00:00Z" });
  assert.equal(diff.summary.accepted, 0);
  assert.equal(diff.added[0].acceptedCondition, undefined);
});
test("accepted-condition register rejects missing rationale, evidence identity and invalid dates", () => {
  const invalid = { schema: "kepler-spatial-accepted-conditions/1", conditions: [{ id: "x", code: "Y", rationale: "", owner: "team", acceptedAt: "yesterday", reviewAt: "2027-03-01T00:00:00Z", expiresAt: "2027-02-01T00:00:00Z" }] };
  assert.ok(validateAcceptedConditions(invalid).length >= 4);
});

test("normalizes ephemeral collider UUIDs so repeated live captures retain finding identity", () => {
  const before = report([{ severity: "error", code: "RAILWAY_SPACEPORT_OVERLAP", message: "AABB intersection between support:bridge-deck-74 and collider:11111111-1111-4111-8111-111111111111.", evidence: { a: { id: "support:bridge-deck-74" }, b: { id: "collider:11111111-1111-4111-8111-111111111111" } } }]);
  const after = report([{ severity: "error", code: "RAILWAY_SPACEPORT_OVERLAP", message: "AABB intersection between support:bridge-deck-74 and collider:22222222-2222-4222-8222-222222222222.", evidence: { a: { id: "support:bridge-deck-74" }, b: { id: "collider:22222222-2222-4222-8222-222222222222" } } }]);
  assert.equal(stableFindingKey(before.findings[0]), stableFindingKey(after.findings[0]));
  const diff = compare(before, after);
  assert.equal(diff.summary.persisting, 1);
  assert.equal(diff.summary.added, 0);
  assert.equal(diff.summary.resolved, 0);
  assert.equal(diff.summary.messageChanged, 0);
});
test("ephemeral collider normalization does not merge distinct stable spatial endpoints", () => {
  const a = finding("error", "OVERLAP", null, "collision", { a: { id: "support:deck-1" }, b: { id: "collider:11111111-1111-4111-8111-111111111111" } });
  const b = finding("error", "OVERLAP", null, "collision", { a: { id: "support:deck-2" }, b: { id: "collider:22222222-2222-4222-8222-222222222222" } });
  assert.notEqual(stableFindingKey(a), stableFindingKey(b));
});
