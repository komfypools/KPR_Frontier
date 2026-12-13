"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const spec = fs.readFileSync(path.join(root, "docs/architecture/KEPLER_REACH_UNIFIED_WORLD_ARCHITECTURE_2026-12-12.md"), "utf8");
const schema = JSON.parse(fs.readFileSync(path.join(root, "docs/schemas/kepler-world-feature-v1.schema.json"), "utf8"));

test("unified architecture makes One World the sole runtime authority", () => {
  assert.match(spec, /will not create a parallel entity registry/i);
  assert.match(spec, /One World remains authoritative/i);
  assert.match(spec, /single WorldFeature adapter/i);
});

test("architecture keeps definition, logical, render and physical representations distinct", () => {
  for (const term of ["Definition", "Logical entity", "Render representation", "Physical representation"]) {
    assert.ok(spec.includes(term), "missing representation: " + term);
  }
  assert.match(spec, /A mesh does not become solid/i);
});

test("canonical feature schema requires identity, hierarchy, body, transform, bounds, physics and lifecycle", () => {
  assert.equal(schema.$schema, "https://json-schema.org/draft/2020-12/schema");
  assert.equal(schema.properties.schema.const, "kepler-world-feature/1");
  for (const key of ["id", "name", "kind", "version", "parentId", "bodyId", "coordinateFrame", "units", "transform", "bounds", "physical", "lifecycle"]) {
    assert.ok(schema.required.includes(key), "schema must require " + key);
  }
  assert.equal(schema.properties.bodyId.enum.join(","), "haven,luna");
});

test("transforms and bounds are explicitly frame-labelled and metric", () => {
  assert.equal(schema.properties.units.const, "m");
  assert.ok(schema.properties.transform.required.includes("frame"));
  assert.ok(schema.properties.bounds.required.includes("frame"));
  assert.ok(schema.properties.bounds.properties.aabb.required.includes("min"));
  assert.ok(schema.properties.bounds.properties.aabb.required.includes("max"));
  assert.ok(schema.properties.bounds.properties.obb);
});

test("physical roles have stable component identity and logical ownership", () => {
  for (const role of ["collision", "support", "navigation", "interactions"]) {
    assert.ok(schema.properties.physical.required.includes(role));
  }
  const roleSchema = schema.$defs.roleList.items;
  for (const key of ["id", "role", "ownerId"]) assert.ok(roleSchema.required.includes(key));
});

test("lifecycle defines explicit construction states and removal policies", () => {
  assert.deepEqual(schema.properties.lifecycle.properties.removalPolicy.enum, ["cascade", "reject-if-children", "reparent"]);
  assert.ok(schema.properties.lifecycle.properties.state.enum.includes("active"));
  assert.ok(schema.properties.lifecycle.properties.state.enum.includes("retired"));
});

test("architecture requires instanced identity, rollback, actor-aware physics and evidence-class separation", () => {
  assert.match(spec, /stable pair of feature ID and instance key/i);
  assert.match(spec, /rollback every created entity/i);
  assert.match(spec, /Actor support queries must be body\/context-aware/i);
  assert.match(spec, /Static\/source tests, deterministic simulation tests, headless browser integration and live user-session observations must be reported as separate evidence classes/i);
});

test("legacy railway repair is explicitly demoted while core world-system findings are retained", () => {
  assert.match(spec, /no longer a legacy-railway repair priority/i);
  assert.match(spec, /gravity ownership/i);
  assert.match(spec, /immutable reference material/i);
});
