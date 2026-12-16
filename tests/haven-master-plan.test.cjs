"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {validatePlan} = require("../tools/world-feature/haven-master-plan-validator.cjs");
const root = path.join(__dirname,"..");
const plan = JSON.parse(fs.readFileSync(path.join(root,"docs/design/HAVEN_MASTER_PLAN_M8.json"),"utf8"));
const survey = JSON.parse(fs.readFileSync(path.join(root,"docs/reports/spatial/HAVEN_GEOGRAPHIC_TRANSPORT_SURVEY_2026-12-12.json"),"utf8"));
const candidateCapturePath=path.join(root,"docs/reports/spatial/m8/haven-m8-geospatial-latest.json");
const candidateCapture=fs.existsSync(candidateCapturePath)?JSON.parse(fs.readFileSync(candidateCapturePath,"utf8")):null;

test("M8 master plan defines all required Haven districts and networks", () => {
  const result = validatePlan(plan,survey,candidateCapture);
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
  const result = validatePlan(plan,survey,candidateCapture);
  assert.equal(result.coordinateAssignmentsApproved,false);
  assert.equal(plan.parcelReservations.length,0);
  assert.equal(plan.liveWorldChangesAuthorized,false);
  assert.equal(plan.resetExecutionAuthorized,false);
  assert.match(survey.source.caveat,/planetary transform rotates/i);
});

test("M8-C source audit separates legacy labels from persistent feature identity", () => {
  const audit=plan.evidence.gameplayDependencyRegister.sourceAudit;
  assert.equal(audit.runtime,"0.6.195");
  assert.match(audit.identityCaveat,/not proof of persistent immutable World Feature IDs/);
  assert.equal(audit.shopCatalogs.reduce((sum,item)=>sum+item.itemCount,0),11);
  assert.equal(audit.quest.id,"observatory-run");
  assert.equal(audit.quest.rewardCredits,75);
  for(const id of ["moonman-rx","sanchos-armory","whizz-dance-house"]){
    const item=audit.sourceIdentifiers.find(x=>x.id===id);
    assert.match(item.physicalReferenceStatus,/initialized null/);
  }
  assert.deepEqual(audit.npcBodyStatus.map(x=>x.characterId),["moonman","sancho"]);
  assert.equal(audit.unresolvedNaming.aliasConfirmed,false);
  assert.equal(audit.npcScheduleAudit.npcSpecificScheduleDefinitionsFound,false);
  assert.equal(audit.npcScheduleAudit.characterScheduleBindingsFound,false);
  assert.equal(audit.npcScheduleAudit.trainRouteScheduleTagFound,true);
});

test("M8-A reconciles the historical three buildings as absent from the identified 0.6.195 candidate inventory", () => {
  const capturePath=path.join(root,"docs/reports/spatial/m8/haven-m8-geospatial-latest.json");
  if(!fs.existsSync(capturePath)) return;
  const capture=JSON.parse(fs.readFileSync(capturePath,"utf8"));
  assert.equal(capture.spatialReport.counts.buildings,0);
  assert.equal(plan.planningGates.find(x=>x.id==="M8-A").openIssues.some(x=>x==="Settlement/building inventory reconciliation remains unresolved."),false);
  const owners=new Set(capture.spatialReport.meshInventory.meshes.map(x=>x.stableOwnerId));
  for(const legacyId of ["haven:building:moon-man-s-rx","haven:building:sancho-s-armory","haven:building:whizz-dance-house"]){
    assert.equal(owners.has(legacyId),false);
  }
});
test("M8-C records clean-slate physical dispositions without retiring gameplay before replacement acceptance", () => {
  const audit=plan.evidence.gameplayDependencyRegister.sourceAudit;
  assert.equal(audit.migrationPolicy.physicalStructures,"REDESIGN_FROM_SCRATCH");
  assert.equal(audit.migrationPolicy.gameplay,"PRESERVE_AND_REMAP_VALID_FUNCTIONS");
  assert.equal(audit.migrationDispositions.length,6);
  for(const item of audit.migrationDispositions){
    assert.equal(item.physicalDisposition,"REDESIGN");
    assert.ok(item.plannedFeatureId);
  }
  for(const name of ["Lemmy's Ranch","Moon Man's Rx","Sancho's Armory","Whizz's Dance House"]){
    const item=audit.migrationDispositions.find(x=>x.name===name);
    assert.equal(item.gameplayDisposition,"PRESERVE_AND_REMAP");
    assert.match(item.retirementPolicy,/only after its replacement passes acceptance/);
  }
  assert.equal(audit.migrationDispositions.find(x=>x.name==="Whiz Waffle Hut").aliasStatus,"UNRESOLVED_NOT_MERGED_WITH_WHIZZ_DANCE_HOUSE");
});

test("M8-B source geometry audit records provisional vessel envelopes without inventing air draft", () => {
  const audit=plan.evidence.transportGeometryAudit;
  const launch=audit.vessels.find(x=>x.id==="haven-passenger-launch");
  assert.equal(launch.renderGeometryEnvelopeM.maximumBeam,8.0);
  assert.equal(launch.renderGeometryEnvelopeM.overallLength,28.9);
  assert.equal(launch.airDraftVerified,false);
  assert.equal(launch.renderWaterSurfaceRadiusDefined,true);
  assert.equal(launch.hullWaterlineValidated,false);
  const ski=audit.vessels.find(x=>x.id==="haven-personal-watercraft");
  assert.equal(ski.renderGeometryEnvelopeM.maximumBeam,1.44);
  assert.equal(ski.renderGeometryEnvelopeM.overallLength,4.64);
});

test("M8-C complete dependency map covers all runtime action and entity inventories", () => {
  const map=plan.evidence.gameplayDependencyRegister.sourceAudit.dependencyMap;
  assert.equal(map.status,"COMPLETE_FOR_MASTER_PLAN");
  assert.equal(map.actionInventory.domains.flatMap(x=>x.actions).length,40);
  assert.equal(new Set(map.actionInventory.domains.flatMap(x=>x.actions)).size,40);
  assert.equal(map.characters.count,4);
  assert.equal(map.destinations.count,6);
  assert.equal(map.vehicles.count,5);
  assert.equal(map.shopAndEconomy.crafting.runtimeActionsFound,0);
  assert.equal(map.npcScheduleAndInteraction.npcScheduleRegistryFound,false);
  const ids=map.migrationDispositions.map(x=>x.plannedFeatureId).concat(map.destinations.records.map(x=>x.plannedFeatureId));
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(ids.every(x=>/^[a-z0-9][a-z0-9._:-]{2,159}$/.test(x)));
  assert.equal(map.migrationDispositions.find(x=>x.name==="Whiz Waffle Hut").aliasStatus,"UNRESOLVED_NOT_MERGED_WITH_WHIZZ_DANCE_HOUSE");
});

test("M8 reports explicit evidence blockers instead of falsely accepting the master plan", () => {
  const result = validatePlan(plan,survey,candidateCapture);
  assert.equal(result.status,"IN_PROGRESS");
  assert.deepEqual(result.blockers.map(x=>x.id),["M8-B","M8-D"]);
  assert.equal(plan.planningGates.find(x=>x.id==="M8-C").status,"PASS");
  assert.equal(plan.planningGates.find(x=>x.id==="M8-A").status,"PASS");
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

function validCandidateCapture(){
  const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  return {
    schema:"kepler-haven-m8-geospatial-capture/1",
    runtimeLoaded:"0.6.195",
    capture:{candidateRuntime:"0.6.195"},
    pageErrors:[],
    spatialReport:{
      schema:"kepler-spatial-inspection/3",
      coordinateFrames:{havenPlanet:{bodyId:"haven",coordinateFrame:"haven-planet-local",worldMatrixElements:identity}},
      inventoryReconciliation:{accountingComplete:true},
      meshInventory:{available:true,totals:{meshes:2},meshes:[{boundsVerified:true,planetLocalBoundsM:{min:[0,0,0],max:[1,1,1]},worldBoundsM:{min:[0,0,0],max:[1,1,1]}},{boundsVerified:true,planetLocalBoundsM:{min:[1,1,1],max:[2,2,2]},worldBoundsM:{min:[1,1,1],max:[2,2,2]}}]},
      objects:[{id:"haven.fixture",planetLocalPositionM:[1,2,3]}]
    },
    terrainAtlas:{
      schema:"kepler-haven-terrain-atlas/1",
      summary:{globalSamples:612,candidateSiteSamples:289},
      globalGrid:{samples:Array(612).fill({land:true})},
      legacyAnchorProbes:{settlement:Array(81).fill({}),offshorePort:Array(81).fill({})},
      provisionalCoastalCandidateSiteSearch:{samples:Array(289).fill({})},
      equatorialCorridorContext:{samples:Array(72).fill({})}
    },
    gameplayDependencies:{actions:[{name:"shop.open"}],characters:[],controllables:[],destinations:[],vehicles:[],observations:{railway:{available:true,result:{bridges:{activePassages:[],bridges:[]}}},bridgePassageAcceptance:{result:{ok:true,result:{pass:true,checks:{temporaryPassageCleanedUp:true}}}},railwayAfterBridgeTest:{ok:true,result:{bridges:{activePassages:[],bridges:[]}}}}},
    waterSceneInventory:{schema:"kepler-haven-water-scene-inventory/1",meshes:Array(43).fill({planetLocalBoundsM:{min:[0,0,0],max:[1,1,1]}}),summary:{oceanMeshes:1,lakeMeshes:10,riverMeshes:16,shorelineMeshes:0,dockMeshes:16,meshesWithPlanetLocalBounds:43}},
    transportFeatures:[{id:"haven-station-0",kind:"railway-station"},{id:"haven-bridge-0",kind:"railway-bridge"},{id:"haven-port",kind:"coastal-port"},{id:"haven-spaceport",kind:"offshore-spaceport"},{id:"haven-vehicle",kind:"vehicle"}],
    transportSupportCoverage:{pass:true,expectedCount:5,capturedCount:5,expectedTransportSupportCount:0,capturedTransportSupportCount:0,missingIds:[]}
  };
}
test("M8 candidate capture rejects incomplete transport-owned support-surface coverage",()=>{
  const broken=validCandidateCapture();
  broken.transportSupportCoverage={pass:false,expectedCount:6,capturedCount:5,expectedTransportSupportCount:1,capturedTransportSupportCount:0,missingIds:["support:haven-long-haul-gangway-0"]};
  const result=validatePlan(plan,survey,broken);
  assert.equal(result.candidateCapture.valid,false);
  assert.ok(result.candidateCapture.errors.some(x=>x.includes("Transport-owned support-surface inventory")));
});
test("M8 archived 0.6.195 transport capture reconciles all support surfaces and train gangways",()=>{
  if(!fs.existsSync(candidateCapturePath))return;
  const capture=JSON.parse(fs.readFileSync(candidateCapturePath,"utf8"));
  const coverage=capture.transportSupportCoverage;
  const supportIds=capture.transportFeatures.filter(x=>x.kind==="support-surface").map(x=>x.id);
  assert.equal(coverage.pass,true);
  assert.equal(coverage.expectedCount,capture.transportFeatures.length);
  assert.equal(coverage.capturedCount,capture.transportFeatures.length);
  assert.equal(coverage.expectedTransportSupportCount,coverage.capturedTransportSupportCount);
  assert.equal(coverage.capturedTransportSupportCount,supportIds.length);
  assert.deepEqual(coverage.missingIds,[]);
  assert.equal(supportIds.filter(id=>/^support:haven-long-haul-gangway-/.test(id)).length,5);
});
test("M8-B transport topology audit reconciles 0.6.195 geometry and retains unresolved engineering blockers",()=>{
  if(!candidateCapture)return;
  const audit=plan.evidence.transportTopologyAudit;
  assert.equal(audit.runtime,"0.6.195");
  assert.equal(audit.runtimeSha256,candidateCapture.capture?.runtimeSha256??candidateCapture.runtimeSha256??candidateCapture.releaseSha256);
  assert.equal(audit.runtimeSha256,plan.evidence.transportGeometryAudit.sourceReleaseSha256);
  assert.equal(audit.inventory.transportFeatureRecords,candidateCapture.transportFeatures.length);
  assert.equal(audit.inventory.transportOwnedSupportSurfaces,candidateCapture.transportSupportCoverage.capturedTransportSupportCount);
  assert.equal(audit.inventory.railwayStations,candidateCapture.transportFeatures.filter(x=>x.kind==="railway-station").length);
  assert.equal(audit.inventory.railwayBridgeSpans,candidateCapture.transportFeatures.filter(x=>x.kind==="railway-bridge").length);

  const spaceportComponent=audit.spaceportInterface.orientedOverlapAudit.intersectingSpaceportComponent;
  assert.equal(spaceportComponent.logicalSurfaceId,"l-astrolabe-shed-roof");
  assert.equal(spaceportComponent.componentRole,"registered walkable shed-roof support surface");
  assert.deepEqual(spaceportComponent.localCenterM,[22,5.5,17]);
  assert.equal(spaceportComponent.sourceGeometry,"BoxGeometry(17,5,8)");
  assert.equal(audit.spaceportInterface.meshLevelAudit.intersectingComponentId,"l-astrolabe-shed-roof");

  const supportIds=candidateCapture.transportFeatures.filter(x=>x.kind==="support-surface").map(x=>x.id);
  assert.equal(audit.inventory.bridgeDeckSupports,supportIds.filter(id=>id.startsWith("support:haven-water-bridge-deck-")).length);
  assert.equal(audit.inventory.bridgeWalkwaySupports,supportIds.filter(id=>id.startsWith("support:haven-water-bridge-walkway-")).length);
  assert.equal(audit.inventory.stationPlatformSupports,supportIds.filter(id=>id.startsWith("support:haven-station-platform-")).length);
  assert.equal(audit.inventory.trainSupportSurfaces,supportIds.filter(id=>id.startsWith("support:haven-long-haul-")).length);
  assert.equal(audit.railway.baseRadiusM,330);
  assert.equal(audit.railway.routeSegments,720);
  assert.equal(audit.railway.referenceCircumferenceM,2073.451);
  assert.equal(audit.railway.stationAngularSpacingDegrees,30);
  assert.equal(audit.railway.waterBridgeSpanCount,203);
  assert.equal(Object.values(audit.railway.bridgeTypeCounts).reduce((sum,value)=>sum+value,0),203);
  assert.equal(audit.railway.trackGaugeM,4.6);
  assert.equal(audit.railway.navigationChannelWidthM,18);
  assert.equal(audit.railway.bridgeClearanceM,5.8);
  assert.equal(audit.railway.bridgeDeckWidthM,26);
  assert.equal(audit.railway.bridgeWalkways.count,406);
  assert.equal(audit.railway.bridgeWalkways.widthM,2);
  assert.equal(audit.railway.stationPlatforms.widthM,18);
  assert.equal(audit.railway.stationPlatforms.lengthM,46);
  assert.equal(audit.vesselGeometry.passengerLaunch.renderTopAboveWaterSurfaceM,4.65);
  assert.equal(audit.vesselGeometry.passengerLaunch.approvedForClearanceDesign,false);
  const observations=candidateCapture.gameplayDependencies.observations;
  const bridge=observations.bridgePassageAcceptance.result.result;
  assert.equal(bridge.pass,true);
  assert.equal(bridge.vessel.airDraftUnits,audit.bridgePassageAcceptance.testVessel.airDraftM);
  assert.equal(bridge.vessel.beamUnits,audit.bridgePassageAcceptance.testVessel.beamM);
  assert.equal(bridge.checks.movableSpanOpened,true);
  assert.equal(bridge.checks.trainInterlocked,true);
  assert.equal(bridge.checks.closureBlockedDuringPassage,true);
  assert.equal(bridge.checks.temporaryPassageCleanedUp,true);
  assert.equal(audit.bridgePassageAcceptance.pass,true);
  assert.equal(observations.railway.result.result.acceptance.ok,true);
  assert.equal(observations.railway.result.result.acceptance.checks.stationPlatformsHaveWalkableDecks,true);
  assert.equal(observations.railway.result.result.acceptance.checks.gangwaysHaveWalkableDecks,true);
  const post=observations.railwayAfterBridgeTest.result;
  assert.equal(post.bridges.activePassages.length,0);
  assert.equal(post.bridges.bridges.some(item=>item.open),false);
  assert.equal(audit.bridgePassageAcceptance.postTestState.activePassages,0);
  assert.equal(audit.bridgePassageAcceptance.postTestState.openSpans,0);
  const overlaps=candidateCapture.spatialReport.findings.filter(x=>x.code==="RAILWAY_SPACEPORT_OVERLAP");
  assert.equal(audit.spaceportInterface.broadPhaseFindingCountIsSnapshotOnly,true);
  assert.match(audit.spaceportInterface.broadPhaseVarianceReason,/rotation/i);
  assert.ok(overlaps.length>0);
  const bridges=[...new Set(overlaps.flatMap(x=>[x.evidence?.a?.id,x.evidence?.b?.id]).filter(id=>/^haven-water-rail-bridge-\d+$/.test(id||"")))].sort();
  assert.ok(bridges.includes("haven-water-rail-bridge-76"));
  const exactObbBridgeIds=[...new Set(candidateCapture.orientedOverlapAudit.overlappingBridgePairs.map(item=>item.bridgeId))].sort();
  assert.ok(exactObbBridgeIds.every(id=>bridges.includes(id)));
  assert.equal(audit.routeSeparation.status,"INCOMPLETE");
  assert.equal(plan.planningGates.find(x=>x.id==="M8-B").status,"IN_PROGRESS");
});

test("M8-B requires complete triangle-level evidence for the confirmed spaceport/bridge-76 overlap",()=>{
  if(!candidateCapture)return;
  const planned=plan.evidence.transportTopologyAudit.spaceportInterface.meshLevelAudit;
  const audit=candidateCapture.triangleOverlapAudit;
  assert.equal(audit.schema,"kepler-triangle-overlap-audit/1");
  assert.equal(audit.complete,true);
  assert.equal(audit.result,planned.result);
  assert.equal(audit.testedMeshPairs,planned.testedMeshPairs);
  assert.equal(audit.confirmedGeometryOverlapPairs,planned.confirmedGeometryOverlapPairs);
  assert.equal(audit.meshPairs.reduce((sum,item)=>sum+item.triangleSurfaceIntersectionCount,0),planned.triangleSurfaceIntersectionCount);
  assert.equal(audit.meshPairs.reduce((sum,item)=>sum+item.bridgeVerticesInsidePortBox,0),planned.bridgeVerticesInsidePortBox);
  assert.deepEqual([...new Set(audit.meshPairs.filter(item=>item.geometryOverlapConfirmed).map(item=>item.bridgeId))].sort(),planned.affectedBridgeIds);
  const broken=structuredClone(candidateCapture);
  broken.triangleOverlapAudit.meshPairs[0].complete=false;
  const invalid=validatePlan(plan,survey,broken);
  assert.equal(invalid.candidateCapture.valid,false);
  assert.ok(invalid.candidateCapture.errors.some(item=>item.includes("triangle-level spaceport/railway overlap audit is missing or incomplete")));
});

test("M8 candidate capture is accepted only when frame, terrain, transport and gameplay evidence are complete",()=>{
  const result=validatePlan(plan,survey,validCandidateCapture());
  assert.equal(result.candidateCapture.available,true);
  assert.equal(result.candidateCapture.valid,true,result.candidateCapture.errors.join("; "));
  assert.equal(result.candidateCapture.globalTerrainSamples,612);
  assert.equal(result.candidateCapture.renderMeshes,2);
  assert.equal(result.candidateCapture.renderMeshBoundsVerified,2);
  assert.equal(result.candidateCapture.renderMeshBoundsMissing,0);
  assert.equal(result.candidateCapture.transportFeatures,5);
  assert.equal(result.candidateCapture.valid,true);
  assert.ok(result.candidateCapture.warnings.some(x=>x.includes("shoreline")));
  assert.equal(result.candidateCapture.warnings.some(x=>x.includes("dock")),false);
});
test("M8 candidate capture fails closed when planet-local coordinates or terrain atlas are incomplete",()=>{
  const broken=validCandidateCapture();
  broken.spatialReport.objects[0].planetLocalPositionM=null;
  broken.terrainAtlas.globalGrid.samples=[];
  broken.waterSceneInventory.summary.riverMeshes=0;
  const result=validatePlan(plan,survey,broken);
  assert.equal(result.candidateCapture.valid,false);
  assert.equal(result.valid,false);
  assert.ok(result.candidateCapture.errors.some(x=>x.includes("lack finite planet-local coordinates")));
  assert.ok(result.candidateCapture.errors.some(x=>x.includes("Global terrain/slope atlas")));
  assert.ok(result.candidateCapture.errors.some(x=>x.includes("Rendered water-scene geometry")));
});

test("M8 candidate capture rejects render meshes without verified world and Haven-local bounds",()=>{
  const broken=validCandidateCapture();
  broken.spatialReport.meshInventory.meshes[1].planetLocalBoundsM=null;
  const result=validatePlan(plan,survey,broken);
  assert.equal(result.candidateCapture.valid,false);
  assert.ok(result.candidateCapture.errors.some(x=>x.includes("meshes without verified finite world-space and Haven-local bounds")));
});
test("M8 archived 0.6.195 capture verifies bounds for every render mesh",()=>{
  const capturePath=path.join(root,"docs/reports/spatial/m8/haven-m8-geospatial-latest.json");
  if(!fs.existsSync(capturePath)) return;
  const capture=JSON.parse(fs.readFileSync(capturePath,"utf8"));
  const result=validatePlan(plan,survey,capture);
  assert.equal(result.candidateCapture.valid,true,result.candidateCapture.errors.join("; "));
  assert.equal(result.candidateCapture.renderMeshes,4967);
  assert.equal(result.candidateCapture.renderMeshBoundsVerified,4967);
  assert.equal(result.candidateCapture.renderMeshBoundsMissing,0);
});

test("M8-A cannot be marked PASS without a valid current-runtime capture",()=>{
  const result=validatePlan(plan,survey,null);
  assert.equal(result.valid,false);
  assert.ok(result.errors.some(x=>x.includes("M8-A cannot be marked PASS")));
});

test("M8 reports candidate capture as unavailable until a real browser report exists",()=>{
  const result=validatePlan(plan,survey,null);
  assert.equal(result.candidateCapture.available,false);
  assert.equal(result.candidateCapture.valid,false);
  assert.equal(result.valid,false);
  assert.ok(result.errors.some(x=>x.includes("M8-A cannot be marked PASS")));
});
