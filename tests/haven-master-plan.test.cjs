"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {validatePlan} = require("../tools/world-feature/haven-master-plan-validator.cjs");
const root = path.join(__dirname,"..");
const plan = JSON.parse(fs.readFileSync(path.join(root,"docs/design/HAVEN_MASTER_PLAN_M8.json"),"utf8"));
const survey = JSON.parse(fs.readFileSync(path.join(root,"docs/reports/spatial/HAVEN_GEOGRAPHIC_TRANSPORT_SURVEY_2026-12-12.json"),"utf8"));

test("M8 master plan defines all required Haven districts and networks", () => {
  const result = validatePlan(plan,survey);
  assert.equal(result.valid,true,result.errors.join("\\n"));
  assert.equal(result.inventory.stations,12);
  assert.equal(result.inventory.bridges,203);
  assert.equal(result.inventory.buildings,3);
  assert.equal(result.inventory.portNodes,2);
  assert.equal(plan.adjacency.length,12);
  assert.equal(plan.interfaceContracts.length,5);
  assert.equal(plan.separationRules.length,5);
  assert.equal(plan.evidence.candidateSurvey.runtime,plan.candidateRuntime);
  assert.ok(plan.evidence.candidateSurvey.outputs.includes("global terrain and slope grid"));
});

test("M8 does not promote rotating world-space legacy measurements into parcel coordinates", () => {
  const result = validatePlan(plan,survey);
  assert.equal(result.coordinateAssignmentsApproved,false);
  assert.equal(plan.parcelReservations.length,0);
  assert.equal(plan.liveWorldChangesAuthorized,false);
  assert.equal(plan.resetExecutionAuthorized,false);
  assert.match(survey.source.caveat,/planetary transform rotates/i);
});

test("M8 reports explicit evidence blockers instead of falsely accepting the master plan", () => {
  const result = validatePlan(plan,survey);
  assert.equal(result.status,"IN_PROGRESS");
  assert.deepEqual(result.blockers.map(x=>x.id),["M8-A","M8-B","M8-C","M8-D"]);
});

test("M8 validator rejects missing district/network and unauthorized reset", () => {
  const broken = structuredClone(plan);
  broken.districts = broken.districts.filter(x=>x.id!=="haven-civic-heart");
  broken.networks = broken.networks.filter(x=>x.id!=="haven-water-crossings");
  broken.resetExecutionAuthorized = true;
  const result = validatePlan(broken,survey);
  assert.equal(result.valid,false);
  assert.ok(result.errors.some(x=>x.includes("haven-civic-heart")));
  assert.ok(result.errors.some(x=>x.includes("haven-water-crossings")));
  assert.ok(result.errors.some(x=>x.includes("must not authorize")));
});

test("M8 validator detects inconsistent station and bridge evidence", () => {
  const brokenSurvey = structuredClone(survey);
  brokenSurvey.inventory.stationCount = 11;
  brokenSurvey.bridges.pop();
  const result = validatePlan(plan,brokenSurvey);
  assert.equal(result.valid,false);
  assert.ok(result.errors.some(x=>x.includes("Station inventory")));
  assert.ok(result.errors.some(x=>x.includes("Bridge inventory")));
});

test("M8 validator rejects missing critical district adjacency and infrastructure interface",()=>{
  const broken=structuredClone(plan);
  broken.adjacency=broken.adjacency.filter(x=>!(x.from==="haven-arrival-interchange"&&x.to==="haven-equatorial-rail-corridor"));
  broken.interfaceContracts=broken.interfaceContracts.filter(x=>x.id!=="rail-water");
  const result=validatePlan(broken,survey);
  assert.equal(result.valid,false);
  assert.ok(result.errors.some(x=>x.includes("haven-arrival-interchange -> haven-equatorial-rail-corridor")));
  assert.ok(result.errors.some(x=>x.includes("rail-water")));
});
