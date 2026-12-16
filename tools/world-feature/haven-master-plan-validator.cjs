"use strict";
const fs = require("node:fs");
const path = require("node:path");
function validatePlan(plan, survey) {
  const errors = [];
  const warnings = [];
  const requiredDistricts = ["haven-civic-heart","haven-commercial-core","haven-culture-recreation","haven-residential-reservation","haven-workshop-logistics","haven-green-ecological","haven-arrival-interchange","haven-port-spaceport"];
  const requiredNetworks = ["haven-equatorial-rail-corridor","haven-water-crossings","haven-pedestrian-public-realm","haven-service-emergency-network","haven-ecological-network"];
  if (!plan || plan.schema !== "kepler-haven-master-plan/1") errors.push("Unsupported or missing master-plan schema.");
  if (plan && plan.candidateRuntime !== "0.6.195") errors.push("Candidate runtime must be 0.6.195 for this planning baseline.");
  if(plan?.evidence?.candidateSurvey?.runtime!==plan?.candidateRuntime)errors.push("Candidate survey evidence must target the plan's current runtime.");
  if(!plan?.evidence?.candidateSurvey?.path||!Array.isArray(plan.evidence.candidateSurvey.outputs)||plan.evidence.candidateSurvey.outputs.length<6)errors.push("Candidate survey evidence contract is incomplete.");
  for (const id of requiredDistricts) if (!plan.districts?.some(x => x.id === id)) errors.push("Missing district: " + id);
  for (const id of requiredNetworks) if (!plan.networks?.some(x => x.id === id)) errors.push("Missing network: " + id);
  const requiredEdges=[["haven-civic-heart","haven-commercial-core"],["haven-civic-heart","haven-arrival-interchange"],["haven-commercial-core","haven-culture-recreation"],["haven-arrival-interchange","haven-equatorial-rail-corridor"],["haven-workshop-logistics","haven-port-spaceport"],["haven-port-spaceport","haven-water-crossings"]];
  for(const [from,to] of requiredEdges)if(!plan.adjacency?.some(edge=>edge.from===from&&edge.to===to))errors.push("Missing district/network interface: "+from+" -> "+to);
  const requiredInterfaces=["rail-settlement","rail-water","port-shore","spaceport-maritime","ecology-settlement"];
  for(const id of requiredInterfaces)if(!plan.interfaceContracts?.some(item=>item.id===id))errors.push("Missing interface contract: "+id);
  if(!Array.isArray(plan.separationRules)||plan.separationRules.length<5)errors.push("Master plan must preserve all five circulation/ecology separation rules.");
  if (plan?.coordinateAssignmentsApproved !== false) errors.push("Coordinates must remain unapproved until M8-A passes.");
  if (plan?.liveWorldChangesAuthorized !== false || plan?.resetExecutionAuthorized !== false) errors.push("M8 planning must not authorize live-world edits or reset execution.");
  if (!Array.isArray(plan?.parcelReservations) || plan.parcelReservations.length !== 0) errors.push("No parcel reservations may be assigned before M8-A through M8-C pass.");
  for (const gate of ["M8-A","M8-B","M8-C","M8-D"]) if (!plan?.planningGates?.some(x => x.id === gate)) errors.push("Missing planning gate: " + gate);
  if (!survey || survey.schema !== "haven-geographic-transport-survey/1") errors.push("Initial geographic survey is missing or has an unsupported schema.");
  else {
    if (survey.inventory?.stationCount !== 12 || survey.stations?.length !== 12) errors.push("Station inventory does not reconcile to 12.");
    if (survey.inventory?.bridgeSpanCount !== 203 || survey.bridges?.length !== 203) errors.push("Bridge inventory does not reconcile to 203.");
    const bridgeCounts = survey.bridges.reduce((a,b) => { a[b.bridgeType]=(a[b.bridgeType]||0)+1; return a; },{});
    for (const [kind,count] of Object.entries({fixed:120,drawbridge:42,bascule:41})) if (bridgeCounts[kind] !== count) errors.push("Bridge type count mismatch for " + kind + ".");
    if (survey.inventory?.classifiedBuildings !== 3 || survey.existingBuildings?.length !== 3) errors.push("Registered building inventory does not reconcile to 3.");
    if (survey.portAndMaritimeNodes?.length !== 2) errors.push("Port/spaceport node inventory does not reconcile to 2.");
    if (survey.source?.runtimeRelease !== "0.6.179") errors.push("The documented initial survey source release changed; review the evidence baseline.");
    if (survey.source?.reportCoverage?.complete !== false || survey.source?.reportCoverage?.registeredInventoryOnly !== true) errors.push("Initial survey coverage caveats changed; review the evidence classification.");
    if (!/world[ -]space/i.test(survey.source?.coordinateFrame || "") || !/not yet normalized/i.test(survey.source?.caveat || "")) errors.push("Survey coordinate-frame caveat is missing.");
  }
  const pending = (plan?.planningGates || []).filter(x => x.status !== "PASS");
  for (const gate of pending) warnings.push(gate.id + " " + gate.name + " is " + gate.status + ".");
  const blockers = pending.map(x => ({id:x.id,name:x.name,requiredEvidence:x.requiredEvidence || []}));
  return {schema:"kepler-haven-master-plan-validation/1",status:errors.length ? "INVALID" : (blockers.length ? "IN_PROGRESS" : "PASS"),valid:errors.length===0,errors,warnings,blockers,inventory:survey ? {stations:survey.stations?.length||0,bridges:survey.bridges?.length||0,buildings:survey.existingBuildings?.length||0,portNodes:survey.portAndMaritimeNodes?.length||0,sourceRuntime:survey.source?.runtimeRelease||null} : null,coordinateAssignmentsApproved:plan?.coordinateAssignmentsApproved===true};
}
if (require.main === module) {
  const root = path.resolve(__dirname,"../..");
  const planPath = process.argv[2] || path.join(root,"docs/design/HAVEN_MASTER_PLAN_M8.json");
  const surveyPath = process.argv[3] || path.join(root,"docs/reports/spatial/HAVEN_GEOGRAPHIC_TRANSPORT_SURVEY_2026-12-12.json");
  const result = validatePlan(JSON.parse(fs.readFileSync(planPath,"utf8")),JSON.parse(fs.readFileSync(surveyPath,"utf8")));
  process.stdout.write(JSON.stringify(result,null,2)+"\\n");
  if (!result.valid) process.exitCode = 1;
}
module.exports = {validatePlan};
