"use strict";
const fs = require("node:fs");
const path = require("node:path");
function finiteVector(value, length) { return Array.isArray(value) && value.length === length && value.every(Number.isFinite); }
function validatePlan(plan, survey, candidateCapture = null) {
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
  const captureErrors=[];
  const captureWarnings=[];
  let renderMeshes=null;
  let renderMeshBoundsMissing=null;
  if(candidateCapture){
    if(candidateCapture.schema!=="kepler-haven-m8-geospatial-capture/1")captureErrors.push("Candidate capture schema is unsupported.");
    if(candidateCapture.capture?.candidateRuntime!==plan?.candidateRuntime)captureErrors.push("Candidate capture runtime does not match the master plan.");
    if(candidateCapture.runtimeLoaded!==plan?.candidateRuntime)captureErrors.push("Candidate runtime was not confirmed in the browser.");
    if(candidateCapture.pageErrors?.length)captureErrors.push("Candidate browser capture contains page errors.");
    const spatial=candidateCapture.spatialReport,frame=spatial?.coordinateFrames?.havenPlanet;
    if(spatial?.schema!=="kepler-spatial-inspection/3")captureErrors.push("Candidate spatial inspection schema is missing.");
    if(!frame||frame.bodyId!=="haven"||frame.coordinateFrame!=="haven-planet-local"||!Array.isArray(frame.worldMatrixElements)||frame.worldMatrixElements.length!==16)captureErrors.push("Authoritative Haven planet-local transform is missing.");
    if(!spatial?.inventoryReconciliation?.accountingComplete)captureErrors.push("Spatial entity inventory accounting is incomplete.");
    const meshInventory=spatial?.meshInventory;
    renderMeshes=meshInventory?.meshes;
    renderMeshBoundsMissing=Array.isArray(renderMeshes)?renderMeshes.filter(item=>
      !finiteVector(item.planetLocalBoundsM?.min,3)||!finiteVector(item.planetLocalBoundsM?.max,3)||
      !finiteVector(item.worldBoundsM?.min,3)||!finiteVector(item.worldBoundsM?.max,3)||
      item.boundsVerified!==true
    ).length:null;
    if(!meshInventory?.available||!Number.isFinite(meshInventory.totals?.meshes)||meshInventory.totals.meshes<=0)captureErrors.push("Render-scene mesh inventory is unavailable.");
    else if(!Array.isArray(renderMeshes)||renderMeshes.length!==meshInventory.totals.meshes)captureErrors.push("Render-scene mesh inventory count does not reconcile to its declared total.");
    else if(renderMeshBoundsMissing>0)captureErrors.push("Render-scene mesh inventory has "+renderMeshBoundsMissing+" meshes without verified finite world-space and Haven-local bounds.");
    if(!Array.isArray(spatial?.objects)||spatial.objects.length===0)captureErrors.push("Candidate spatial report contains no registered entities.");
    else if(spatial.objects.some(item=>!Array.isArray(item.planetLocalPositionM)||item.planetLocalPositionM.length!==3||item.planetLocalPositionM.some(value=>!Number.isFinite(value))))captureErrors.push("One or more registered entities lack finite planet-local coordinates.");
    const atlas=candidateCapture.terrainAtlas;
    if(atlas?.schema!=="kepler-haven-terrain-atlas/1"||atlas.summary?.globalSamples<600||atlas.globalGrid?.samples?.length<600)captureErrors.push("Global terrain/slope atlas is incomplete.");
    if(atlas?.legacyAnchorProbes?.settlement?.length!==81||atlas?.legacyAnchorProbes?.offshorePort?.length!==81)captureErrors.push("Higher-resolution local terrain probes are incomplete.");
    if(atlas?.provisionalCoastalCandidateSiteSearch?.samples?.length!==289||atlas?.summary?.candidateSiteSamples!==289)captureErrors.push("Provisional coastal candidate-site terrain grid is incomplete.");
    const water=candidateCapture.waterSceneInventory;
    if(water?.schema!=="kepler-haven-water-scene-inventory/1"||!Array.isArray(water.meshes)||water.summary?.oceanMeshes<1||water.summary?.lakeMeshes!==10||water.summary?.riverMeshes!==16||!Number.isInteger(water.summary?.shorelineMeshes)||!Number.isInteger(water.summary?.dockMeshes)||water.summary?.meshesWithPlanetLocalBounds!==water.meshes.length)captureErrors.push("Rendered water-scene geometry inventory evidence is missing or internally inconsistent.");
    else {
      if(water.summary.shorelineMeshes===0)captureWarnings.push("No dedicated shoreline render meshes are currently present; shoreline representation remains a Haven build requirement.");
      if(water.summary.dockMeshes===0)captureWarnings.push("No dedicated dock render meshes are currently present; port/berthing geometry remains a Haven build requirement.");
    }
    const transportKinds=new Set((candidateCapture.transportFeatures||[]).map(item=>item.kind));
    for(const kind of ["railway-station","railway-bridge","coastal-port","offshore-spaceport","vehicle"])if(!transportKinds.has(kind))captureErrors.push("Transport feature inventory is missing kind: "+kind);
    if(atlas?.equatorialCorridorContext?.samples?.length!==72)captureErrors.push("Equatorial corridor terrain context is incomplete.");
    const gameplay=candidateCapture.gameplayDependencies;
    if(!Array.isArray(gameplay?.actions)||gameplay.actions.length===0)captureErrors.push("Runtime gameplay action registry is missing.");
    if(!Array.isArray(gameplay?.characters)||!Array.isArray(gameplay?.controllables)||!Array.isArray(gameplay?.destinations)||!Array.isArray(gameplay?.vehicles))captureErrors.push("Runtime character, controllable, destination or vehicle inventories are missing.");
    if(!gameplay?.observations?.railway?.available||!gameplay.observations.railway.result)captureErrors.push("Read-only frontier railway observation is missing.");
    const bridgeTest=gameplay?.observations?.bridgePassageAcceptance?.result?.result;
    if(!bridgeTest?.pass||!bridgeTest.checks?.temporaryPassageCleanedUp)captureErrors.push("Temporary bridge-passage acceptance or cleanup failed.");
    const postBridge=gameplay?.observations?.railwayAfterBridgeTest?.result;
    if(!gameplay?.observations?.railwayAfterBridgeTest?.ok||postBridge?.bridges?.activePassages?.length!==0||postBridge?.bridges?.bridges?.some(item=>item.open))captureErrors.push("Railway state was not restored after the bridge-passage test.");
    if(!Array.isArray(candidateCapture.transportFeatures)||candidateCapture.transportFeatures.length===0)captureErrors.push("No transport/port feature identities were captured.");
    const transportCoverage=candidateCapture.transportSupportCoverage;
    const capturedSupportCount=Array.isArray(candidateCapture.transportFeatures)?candidateCapture.transportFeatures.filter(item=>item.kind==="support-surface").length:0;
    if(!transportCoverage||transportCoverage.pass!==true||
      transportCoverage.expectedCount!==candidateCapture.transportFeatures?.length||
      transportCoverage.capturedCount!==candidateCapture.transportFeatures?.length||
      transportCoverage.expectedTransportSupportCount!==transportCoverage.capturedTransportSupportCount||
      transportCoverage.capturedTransportSupportCount!==capturedSupportCount||
      !Array.isArray(transportCoverage.missingIds)||transportCoverage.missingIds.length>0){
      captureErrors.push("Transport-owned support-surface inventory is incomplete or internally inconsistent.");
    }
    if(candidateCapture.capture?.sourceCommit){
      const topology=plan?.evidence?.transportTopologyAudit;
    if(!topology||topology.schema!=="kepler-haven-transport-topology-audit/1"||topology.runtime!==plan?.candidateRuntime){
      captureErrors.push("M8 transport topology audit is missing or targets a different runtime.");
    }else{
      const features=candidateCapture.transportFeatures||[];
      const countKind=kind=>features.filter(item=>item.kind===kind).length;
      const supportIds=features.filter(item=>item.kind==="support-surface").map(item=>String(item.id||""));
      const countPrefix=prefix=>supportIds.filter(id=>id.startsWith(prefix)).length;
      const findings=(spatial?.findings||[]).filter(item=>item.code===topology.spaceportInterface?.broadPhaseFindingCode);
      const affectedIds=new Set();
      const affectedStations=new Set();
      for(const finding of findings)for(const id of [finding.evidence?.a?.id,finding.evidence?.b?.id]){
        if(/^haven-water-rail-bridge-\d+$/.test(String(id||"")))affectedIds.add(id);
        if(/^haven-station-\d+$/.test(String(id||"")))affectedStations.add(id);
      }
      const expectedBridgeIds=(topology.spaceportInterface?.affectedBridgeIds||[]).slice().sort();
      const actualBridgeIds=[...affectedIds].sort();
      const expectedStationIds=(topology.spaceportInterface?.affectedStationIds||[]).slice().sort();
      const actualStationIds=[...affectedStations].sort();
      const inventory=topology.inventory||{};
      const bridgeDeckCount=countPrefix("support:haven-water-bridge-deck-");
      const bridgeWalkwayCount=countPrefix("support:haven-water-bridge-walkway-");
      const stationPlatformCount=countPrefix("support:haven-station-platform-");
      const trainSupportCount=countPrefix("support:haven-long-haul-");
      const portVehicleSupportCount=capturedSupportCount-bridgeDeckCount-bridgeWalkwayCount-stationPlatformCount-trainSupportCount;
      if(topology.runtimeSha256!==(candidateCapture.capture?.runtimeSha256??candidateCapture.runtimeSha256??candidateCapture.releaseSha256)||topology.runtimeSha256!==plan?.evidence?.transportGeometryAudit?.sourceReleaseSha256)captureErrors.push("M8 transport topology audit runtime hash does not match the immutable 0.6.195 candidate baseline.");
      if(inventory.transportFeatureRecords!==features.length||inventory.transportOwnedSupportSurfaces!==capturedSupportCount)captureErrors.push("M8 transport topology inventory does not reconcile to the candidate capture.");
      if(inventory.railwayStations!==countKind("railway-station")||inventory.railwayBridgeSpans!==countKind("railway-bridge"))captureErrors.push("M8 transport topology station/bridge counts do not reconcile.");
      if(inventory.bridgeDeckSupports!==bridgeDeckCount||inventory.bridgeWalkwaySupports!==bridgeWalkwayCount||inventory.stationPlatformSupports!==stationPlatformCount||inventory.trainSupportSurfaces!==trainSupportCount||inventory.portAndVehicleSupportSurfaces!==portVehicleSupportCount)captureErrors.push("M8 transport topology support-surface classes do not reconcile.");
      if(topology.railway?.stationCount!==inventory.railwayStations||topology.railway?.waterBridgeSpanCount!==inventory.railwayBridgeSpans||Object.values(topology.railway?.bridgeTypeCounts||{}).reduce((sum,value)=>sum+value,0)!==inventory.railwayBridgeSpans)captureErrors.push("M8 railway geometry constants or bridge type inventory do not reconcile.");
      if(!features.some(item=>item.id===topology.spaceportInterface?.portId&&item.kind==="offshore-spaceport"))captureErrors.push("M8 spaceport overlap audit references an unknown spaceport identity.");
      if(topology.vesselGeometry?.passengerLaunch?.airDraftVerified!==false||topology.vesselGeometry?.passengerLaunch?.approvedForClearanceDesign!==false)captureErrors.push("M8 passenger-launch envelope must remain explicitly provisional and unapproved.");
      if(topology.status!=="IN_PROGRESS"||plan?.planningGates?.find(item=>item.id==="M8-B")?.status==="PASS")captureErrors.push("M8-B cannot pass while transport separation, vessel and spaceport interface blockers remain open.");
      const obbCandidateBridgeIds=[...new Set((candidateCapture.orientedOverlapAudit?.overlappingBridgePairs||[]).map(item=>item.bridgeId))].sort();
      if(!topology.spaceportInterface?.broadPhaseFindingCountIsSnapshotOnly||!topology.spaceportInterface?.broadPhaseVarianceReason)captureErrors.push("M8 spaceport broad-phase AABB findings must be explicitly marked as rotation-sensitive snapshot evidence.");
      if(findings.length===0||obbCandidateBridgeIds.some(id=>!actualBridgeIds.includes(id)))captureErrors.push("M8 oriented spaceport/railway overlap candidates do not reconcile to the current broad-phase spatial findings.");
      if(findings.length!==topology.spaceportInterface?.broadPhaseFindingCount||JSON.stringify(expectedBridgeIds)!==JSON.stringify(actualBridgeIds)||JSON.stringify(expectedStationIds)!==JSON.stringify(actualStationIds))captureWarnings.push("M8 conservative AABB finding count or affected IDs differ from the stored snapshot; planet/world rotation can change these broad-phase bounds, while OBB and triangle-level audits remain authoritative.");
      const obb=candidateCapture.orientedOverlapAudit;
      const plannedObb=topology.spaceportInterface?.orientedOverlapAudit;
      const obbBridgeIds=[...new Set((obb?.overlappingBridgePairs||[]).map(item=>item.bridgeId))].sort();
      const plannedObbBridgeIds=(plannedObb?.overlappingBridgeIds||[]).slice().sort();
      const colliderPairs=(obb?.overlappingBridgePairs||[]).filter(item=>item.portRegisteredCollider===true&&item.portRegisteredWalkable===true&&item.portOwnerKind==="support-surface"&&item.portParentName==="KR_L_ASTROLABE_OFFSHORE_SPACEPORT"&&item.portGeometry==="BoxGeometry");
      const halfExtentsMatch=(actual,expected)=>Array.isArray(actual)&&Array.isArray(expected)&&actual.length===3&&expected.length===3&&actual.every((value,index)=>Number.isFinite(value)&&Math.abs(value-expected[index])<=0.01);
      if(!obb||obb.schema!=="kepler-oriented-overlap-audit/1"||obb.missingObjectCount!==0||obb.unsupportedShearCount!==0)captureErrors.push("M8 oriented spaceport/railway overlap audit is missing or incomplete.");
      if(obb?.result!==plannedObb?.result||obb?.spaceportMeshCount!==plannedObb?.spaceportMeshCount||obb?.bridgeMeshCount!==plannedObb?.bridgeMeshCount||obb?.stationMeshCount!==plannedObb?.stationMeshCount||obb?.testedPortBridgePairs!==plannedObb?.testedPortBridgePairs||obb?.testedPortStationPairs!==plannedObb?.testedPortStationPairs||obb?.overlappingBridgePairs?.length!==plannedObb?.overlappingBridgeMeshPairCount||obb?.overlappingStationPairs?.length!==plannedObb?.overlappingStationMeshPairCount||JSON.stringify(obbBridgeIds)!==JSON.stringify(plannedObbBridgeIds))captureErrors.push("M8 oriented overlap result does not reconcile to the recorded transport topology audit.");
      if(plannedObb?.result==="POTENTIAL_OBB_OVERLAP"&&(colliderPairs.length!==plannedObb.overlappingBridgeMeshPairCount||colliderPairs.some(item=>!item.portStableOwnerId?.startsWith(plannedObb.intersectingSpaceportComponent?.stableOwnerIdPrefix||"collider:")||!halfExtentsMatch(item.portHalfExtentsM,plannedObb.intersectingSpaceportComponent?.halfExtentsM)||item.bridgeId!=="haven-water-rail-bridge-76")))captureErrors.push("M8 bridge-76 overlap is not the recorded registered spaceport support-surface component.");

      const triangleAudit=candidateCapture.triangleOverlapAudit;
      const plannedTriangle=topology.spaceportInterface?.meshLevelAudit;
      const confirmedTrianglePairs=(triangleAudit?.meshPairs||[]).filter(item=>item.complete===true&&item.geometryOverlapConfirmed===true);
      const confirmedBridgeIds=[...new Set(confirmedTrianglePairs.map(item=>item.bridgeId))].sort();
      const triangleSurfaceIntersectionCount=confirmedTrianglePairs.reduce((sum,item)=>sum+(Number(item.triangleSurfaceIntersectionCount)||0),0);
      const bridgeVerticesInsidePortBox=confirmedTrianglePairs.reduce((sum,item)=>sum+(Number(item.bridgeVerticesInsidePortBox)||0),0);
      const incompleteTrianglePairs=(triangleAudit?.meshPairs||[]).filter(item=>item.complete!==true);
      if(!triangleAudit||triangleAudit.schema!=="kepler-triangle-overlap-audit/1"||triangleAudit.complete!==true||triangleAudit.incompleteMeshPairs!==0||!Array.isArray(triangleAudit.meshPairs)||triangleAudit.meshPairs.length!==triangleAudit.testedMeshPairs||incompleteTrianglePairs.length!==triangleAudit.incompleteMeshPairs)captureErrors.push("M8 triangle-level spaceport/railway overlap audit is missing or incomplete.");
      if(triangleAudit?.result!==plannedTriangle?.result||triangleAudit?.testedMeshPairs!==plannedTriangle?.testedMeshPairs||triangleAudit?.confirmedGeometryOverlapPairs!==plannedTriangle?.confirmedGeometryOverlapPairs||confirmedTrianglePairs.length!==plannedTriangle?.confirmedGeometryOverlapPairs||triangleSurfaceIntersectionCount!==plannedTriangle?.triangleSurfaceIntersectionCount||bridgeVerticesInsidePortBox!==plannedTriangle?.bridgeVerticesInsidePortBox||JSON.stringify(confirmedBridgeIds)!==JSON.stringify(plannedTriangle?.affectedBridgeIds))captureErrors.push("M8 triangle-level overlap evidence does not reconcile to the recorded transport topology audit.");
      if(plannedTriangle?.result==="GEOMETRY_OVERLAP_CONFIRMED"&&confirmedTrianglePairs.some(item=>item.bridgeId!=="haven-water-rail-bridge-76"))captureErrors.push("M8 confirmed spaceport/railway geometry overlap is not isolated to the recorded bridge-76 interface.");

      if(topology.routeSeparation?.status!=="INCOMPLETE")captureErrors.push("M8 route-separation audit must remain explicitly incomplete until independent service/emergency geometry is proven.");
      const observations=candidateCapture.gameplayDependencies?.observations||{};
      const bridgeTest=observations.bridgePassageAcceptance;
      const bridgeResult=bridgeTest?.result?.result;
      const postBridge=observations.railwayAfterBridgeTest;
      const postResult=postBridge?.result;
      const railwayAcceptance=observations.railway?.result?.result?.acceptance;
      const postOpenBridges=postResult?.bridges?.bridges?.filter(item=>item.open).length;
      if(!bridgeTest?.available||!bridgeTest.result?.ok||!bridgeResult?.pass||bridgeResult.checks?.temporaryPassageCleanedUp!==true)captureErrors.push("M8 live bridge-passage acceptance did not pass or clean up its temporary state.");
      if(!postBridge?.ok||postResult?.bridges?.activePassages?.length!==0||postOpenBridges!==0)captureErrors.push("M8 live bridge-passage test left an active passage or open span.");
      if(!railwayAcceptance?.ok||railwayAcceptance.checks?.waterBridgeCount!==inventory.railwayBridgeSpans||railwayAcceptance.checks?.stationPlatformCount!==inventory.railwayStations||railwayAcceptance.checks?.gangwaysHaveWalkableDecks!==true||railwayAcceptance.checks?.stationPlatformsHaveWalkableDecks!==true||railwayAcceptance.checks?.supportRegistrationFailures?.length!==0)captureErrors.push("M8 live railway runtime acceptance does not reconcile to the captured bridge, station and support inventory.");
      if(topology.bridgePassageAcceptance?.pass!==true||topology.railwayRuntimeAcceptance?.ok!==true)captureErrors.push("M8 plan does not record successful live railway/bridge acceptance evidence.");
      if(bridgeResult?.vessel?.airDraftUnits!==topology.bridgePassageAcceptance?.testVessel?.airDraftM||bridgeResult?.vessel?.beamUnits!==topology.bridgePassageAcceptance?.testVessel?.beamM)captureErrors.push("M8 bridge acceptance test vessel envelope does not match the recorded synthetic test envelope.");
    }
    }
  }
  const candidateCaptureEvidence={available:!!candidateCapture,valid:!!candidateCapture&&captureErrors.length===0,errors:captureErrors,warnings:captureWarnings,missingWaterGeometry:candidateCapture?{shorelineMeshes:candidateCapture.waterSceneInventory?.summary?.shorelineMeshes??null,dockMeshes:candidateCapture.waterSceneInventory?.summary?.dockMeshes??null}:null,globalTerrainSamples:candidateCapture?.terrainAtlas?.summary?.globalSamples||0,registeredEntities:candidateCapture?.spatialReport?.objects?.length||0,renderMeshes:Array.isArray(renderMeshes)?renderMeshes.length:0,renderMeshBoundsVerified:Array.isArray(renderMeshes)&&renderMeshBoundsMissing===0?renderMeshes.length:null,renderMeshBoundsMissing,gameplayActions:candidateCapture?.gameplayDependencies?.actions?.length||0,transportFeatures:candidateCapture?.transportFeatures?.length||0,transportSupportSurfaces:candidateCapture?.transportSupportCoverage?.capturedTransportSupportCount||0,bridgePassageAcceptancePass:candidateCapture?.gameplayDependencies?.observations?.bridgePassageAcceptance?.result?.result?.pass===true,railwayRuntimeAcceptancePass:candidateCapture?.gameplayDependencies?.observations?.railway?.result?.result?.acceptance?.ok===true,orientedOverlapAuditResult:candidateCapture?.orientedOverlapAudit?.result||"MISSING",triangleOverlapAuditResult:candidateCapture?.triangleOverlapAudit?.result||"MISSING",triangleOverlapMeshPairs:candidateCapture?.triangleOverlapAudit?.testedMeshPairs||0,confirmedTriangleSurfacePairs:(candidateCapture?.triangleOverlapAudit?.meshPairs||[]).reduce((sum,item)=>sum+(Number(item.triangleSurfaceIntersectionCount)||0),0),bridgeVerticesInsidePortBox:(candidateCapture?.triangleOverlapAudit?.meshPairs||[]).reduce((sum,item)=>sum+(Number(item.bridgeVerticesInsidePortBox)||0),0)};
  if(candidateCapture&&captureErrors.length)errors.push(...captureErrors.map(message=>"Candidate capture: "+message));
  if(candidateCapture&&captureWarnings.length)warnings.push(...captureWarnings);
  const gateA=(plan?.planningGates||[]).find(x=>x.id==="M8-A");
  if(gateA?.status==="PASS"&&(!candidateCapture||!candidateCaptureEvidence.valid))errors.push("M8-A cannot be marked PASS without a valid current-runtime candidate capture.");
  const pending = (plan?.planningGates || []).filter(x => x.status !== "PASS");
  for (const gate of pending) warnings.push(gate.id + " " + gate.name + " is " + gate.status + ".");
  const blockers = pending.map(x => ({id:x.id,name:x.name,requiredEvidence:x.requiredEvidence || []}));
  return {schema:"kepler-haven-master-plan-validation/1",status:errors.length ? "INVALID" : (blockers.length ? "IN_PROGRESS" : "PASS"),valid:errors.length===0,errors,warnings,blockers,candidateCapture:candidateCaptureEvidence,inventory:survey ? {stations:survey.stations?.length||0,bridges:survey.bridges?.length||0,buildings:survey.existingBuildings?.length||0,portNodes:survey.portAndMaritimeNodes?.length||0,sourceRuntime:survey.source?.runtimeRelease||null} : null,coordinateAssignmentsApproved:plan?.coordinateAssignmentsApproved===true};
}
if (require.main === module) {
  const root = path.resolve(__dirname,"../..");
  const planPath = process.argv[2] || path.join(root,"docs/design/HAVEN_MASTER_PLAN_M8.json");
  const surveyPath = process.argv[3] || path.join(root,"docs/reports/spatial/HAVEN_GEOGRAPHIC_TRANSPORT_SURVEY_2026-12-12.json");
  const capturePath = process.argv[4] || path.join(root,"docs/reports/spatial/m8/haven-m8-geospatial-latest.json");
  const candidateCapture = fs.existsSync(capturePath) ? JSON.parse(fs.readFileSync(capturePath,"utf8")) : null;
  const result = validatePlan(JSON.parse(fs.readFileSync(planPath,"utf8")),JSON.parse(fs.readFileSync(surveyPath,"utf8")),candidateCapture);
  process.stdout.write(JSON.stringify(result,null,2)+"\\n");
  if (!result.valid) process.exitCode = 1;
}
module.exports = {validatePlan};
