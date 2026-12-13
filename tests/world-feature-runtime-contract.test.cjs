"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const packageJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../package.json"), "utf8"));
const sourcePath = path.resolve(__dirname, "../v-0-6-XXX/KEPLER-REACH_v" + packageJson.version + ".js");
const source = fs.readFileSync(sourcePath, "utf8");

test("current release exposes the existing One World registry as the identity authority", () => {
  assert.match(source, /register:\s*registerWorldEntity/);
  assert.match(source, /get:\s*getWorldEntity/);
  assert.match(source, /remove:\s*removeWorldEntity/);
  assert.match(source, /setTransform:\s*setWorldEntityTransform/);
  assert.match(source, /const id = String\(profile\.id \|\| object\.name \|\| object\.uuid \|\| ""\)/);
  assert.match(source, /already owned by a different object/);
});
test("current release preserves explicit logical parentage and separately tracks render parentage", () => {
  assert.ok(source.includes("e.parentId = profile.parentId !== undefined ? profile.parentId : (e.parentId || null);"));
  assert.ok(source.includes("if(profile.parentId!==undefined){e.logicalParentId=profile.parentId;e.logicalParentExplicit=true;}"));
  assert.ok(source.includes("const parent=o.parent && worldObjectIds.get(o.parent); e.renderParentId=parent||null; if(e.logicalParentExplicit)e.parentId=e.logicalParentId; else if(parent)e.parentId=parent;"));
  assert.ok(source.includes("logicalParentId:e.logicalParentExplicit?e.logicalParentId:null,renderParentId:e.renderParentId||null"));
  assert.ok(source.includes("e.metadata = { ...(e.metadata || {}), ...profile.metadata }"));
});
test("current release exposes canonical geographic axes and coordinate model", () => {
  assert.match(source, /\+Y north pole/);
  assert.match(source, /\+X at 0° latitude\/0° longitude/);
  assert.match(source, /increasing east longitude toward \+Z/);
  assert.match(source, /const HavenCoordinateModel = \(\(\) =>/);
  assert.match(source, /longitudeDegrees: Math\.abs\(Math\.abs\(y \/ r\) - 1\) < 1e-12 \? 0 : wrapLongitude/);
});
test("current terrain API accepts Luna aliases but internal terrain body ID remains moon", () => {
  assert.match(source, /if \(id === "moon" \|\| id === "luna"\) return \{id:"moon"/);
  assert.match(source, /geography: \{/);
  assert.match(source, /model: HavenCoordinateModel/);
});
test("terrain sample east tangent uses a cross-product order opposite the declared east axis", () => {
  assert.match(source, /let east=new THREE\.Vector3\(0,1,0\)\.cross\(radial\)/);
  const yCrossRadialAtPrimeMeridian = [0,1,0].map((value,index) => value);
  const radial = [1,0,0];
  const cross = [
    yCrossRadialAtPrimeMeridian[1]*radial[2]-yCrossRadialAtPrimeMeridian[2]*radial[1],
    yCrossRadialAtPrimeMeridian[2]*radial[0]-yCrossRadialAtPrimeMeridian[0]*radial[2],
    yCrossRadialAtPrimeMeridian[0]*radial[1]-yCrossRadialAtPrimeMeridian[1]*radial[0]
  ];
  assert.deepEqual(cross, [0,0,-1], "at the prime meridian this expression points toward -Z (west), not declared +Z east");
});
test("current generic transform setter explicitly excludes instanced entities", () => {
  assert.match(source, /e\.instanceId!==null/);
  assert.match(source, /function setWorldEntityTransform\(id,patch=\{\}\)/);
});
