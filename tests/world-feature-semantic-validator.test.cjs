"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { validateFeature, validateCatalog } = require("../tools/world-feature/semantic-validator.cjs");

function feature(overrides = {}) {
  return {
    schema: "kepler-world-feature/1", id: "haven.body", name: "Haven", kind: "body", version: 1,
    parentId: null, bodyId: "haven", coordinateFrame: "body-local", units: "m",
    transform: { frame: "body-local", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] },
    bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] } },
    physical: { collision: [], support: [], navigation: [], interactions: [] },
    lifecycle: { state: "defined", removalPolicy: "cascade" },
    ...overrides
  };
}
function child(overrides = {}) {
  return feature({
    id: "haven.district.central", name: "Central", kind: "district", parentId: "haven.body",
    physical: { collision: [], support: [], navigation: [], interactions: [] },
    ...overrides
  });
}

test("accepts a valid single feature and valid nested catalog", () => {
  assert.deepEqual(validateFeature(feature()), []);
  const result = validateCatalog([feature(), child()]);
  assert.equal(result.valid, true, JSON.stringify(result.errors));
});

test("rejects non-finite transforms, non-normalized quaternions and non-positive scales", () => {
  const bad = feature({ transform: { frame: "body-local", positionM: [0, Infinity, 0], rotationQuaternion: [0,0,0,2], scale: [1,0,1] } });
  const result = validateFeature(bad);
  const rules = result.map((e) => e.ruleId);
  assert.ok(rules.includes("FINITE_POSITION"));
  assert.ok(rules.includes("NORMALIZED_QUATERNION"));
  assert.ok(rules.includes("POSITIVE_SCALE"));
});

test("rejects inverted AABB bounds and frame mismatch", () => {
  const bad = feature({ coordinateFrame: "body-local", transform: { frame: "world", positionM: [0,0,0], rotationQuaternion: [0,0,0,1], scale: [1,1,1] }, bounds: { frame: "body-local", aabb: { min: [2,0,0], max: [1,1,1] } } });
  const rules = validateFeature(bad).map((e) => e.ruleId);
  assert.ok(rules.includes("FRAME_MISMATCH"));
  assert.ok(rules.includes("BOUNDS_FRAME_MISMATCH"));
  assert.ok(rules.includes("ORDERED_AABB"));
});

test("rejects duplicate feature IDs, missing parents and parent cycles", () => {
  const a = feature({ id: "haven.alpha", parentId: "haven.beta" });
  const b = child({ id: "haven.beta", parentId: "haven.alpha" });
  const duplicate = child({ id: "haven.duplicate", parentId: "haven.body" });
  const duplicateAgain = child({ id: "haven.duplicate", parentId: "haven.body" });
  const result = validateCatalog([feature(),a,b,duplicate,duplicateAgain]);
  const rules = result.errors.map((e) => e.ruleId);
  assert.ok(rules.includes("DUPLICATE_FEATURE_ID"));
  assert.ok(rules.includes("PARENT_CYCLE"));
  assert.ok(!rules.includes("MISSING_PARENT"));
  assert.equal(validateCatalog([child({ parentId: "haven.missing" })]).errors.some((e) => e.ruleId === "MISSING_PARENT"), true);
});

test("rejects duplicate component IDs and dangling component owners", () => {
  const component = { id: "haven.collider.main", role: "solid", ownerId: "haven.missing" };
  const root = feature({ physical: { collision: [component], support: [], navigation: [], interactions: [] } });
  const nested = child({ physical: { collision: [{ ...component, ownerId: "haven.body" }], support: [], navigation: [], interactions: [] } });
  const rules = validateCatalog([root,nested]).errors.map((e) => e.ruleId);
  assert.ok(rules.includes("DUPLICATE_COMPONENT_ID"));
  assert.ok(rules.includes("MISSING_COMPONENT_OWNER"));
});

test("rejects non-body roots and cross-body parentage", () => {
  const badRoot = child({ parentId: null });
  const crossBody = child({ bodyId: "luna" });
  const rules = validateCatalog([feature(),badRoot,crossBody]).errors.map((e) => e.ruleId);
  assert.ok(rules.includes("ROOT_KIND"));
  assert.ok(rules.includes("CROSS_BODY_PARENT"));
});

test("rejects missing required fields and unknown fields", () => {
  const bad = feature({ unexpected: true, transform: { frame: "body-local" } });
  const rules = validateFeature(bad).map((e) => e.ruleId);
  assert.ok(rules.includes("UNKNOWN_FIELD"));
  assert.ok(rules.includes("REQUIRED_FIELD"));
  assert.ok(rules.includes("FINITE_POSITION"));
});

test("requires exactly one body root for every represented body", () => {
  const missing = validateCatalog([child()]);
  assert.ok(missing.errors.some((e) => e.ruleId === "MISSING_BODY_ROOT"));
  const duplicate = validateCatalog([feature(), feature({ id: "haven.other.body", name: "Second Haven root" })]);
  assert.ok(duplicate.errors.some((e) => e.ruleId === "DUPLICATE_BODY_ROOT"));
});

test("rejects self-parenting and body roots with parents", () => {
  const self = child({ parentId: "haven.district.central" });
  const bodyWithParent = feature({ parentId: "haven.district.central" });
  const rules = validateCatalog([feature(), self, bodyWithParent]).errors.map((e) => e.ruleId);
  assert.ok(rules.includes("SELF_PARENT"));
  assert.ok(rules.includes("BODY_PARENT"));
});

test("rejects malformed oriented bounds", () => {
  const bad = feature({ bounds: { frame: "body-local", aabb: { min: [-1,-1,-1], max: [1,1,1] }, obb: { centerM: [0,0,0], halfExtentsM: [1,1,1], rotationQuaternion: [0,0,0,1], unexpected: true } } });
  assert.ok(validateFeature(bad).some((e) => e.ruleId === "VALID_OBB"));
});
