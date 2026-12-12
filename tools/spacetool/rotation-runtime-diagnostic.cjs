#!/usr/bin/env node
"use strict";

// Headless live-room probe for stationary-player planetary rotation.
// It claims the local Moon Man test character to place the temporary browser actor on Haven;
// no movement input, room chat, persistent world writes or shared-session actions are issued.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { validateTargetUrl, acceptCyTubeScriptPermission } = require("./capture-runner.cjs");

const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "docs/reports/rotation-runtime");
const TARGET = process.env.SPACETOOL_TARGET_URL || "https://cytu.be/r/Kepler-Frontier";
const DURATION_MS = boundedNumber("ROTATION_PROBE_DURATION_MS", 30000, 10000, 120000);
const INTERVAL_MS = boundedNumber("ROTATION_PROBE_INTERVAL_MS", 500, 100, 5000);

function boundedNumber(name, fallback, min, max) {
  const value = process.env[name] === undefined ? fallback : Number(process.env[name]);
  if (!Number.isFinite(value) || value < min || value > max) throw new Error(name + " must be between " + min + " and " + max + ".");
  return Math.floor(value);
}
function safeJson(value) {
  try { return JSON.parse(JSON.stringify(value)); }
  catch (error) { return { serializationError: String(error && error.message || error) }; }
}
function finiteVector(value) {
  if (Array.isArray(value) && value.length >= 3 && value.slice(0, 3).every(Number.isFinite)) return value.slice(0, 3);
  if (value && ["x", "y", "z"].every(k => Number.isFinite(value[k]))) return [value.x, value.y, value.z];
  return null;
}
function vectorDistance(a, b) {
  if (!a || !b) return null;
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
async function pageEvaluateWithTimeout(page, callback, timeoutMs, label) {
  let timer;
  try {
    return await Promise.race([
      page.evaluate(callback),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(label + " timed out after " + timeoutMs + " ms")), timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
function analyze(samples) {
  const first = samples[0] || {};
  const last = samples[samples.length - 1] || {};
  const geoFirst = first.geography && (first.geography.position || first.geography);
  const geoLast = last.geography && (last.geography.position || last.geography);
  const localFirst = finiteVector(geoFirst && (geoFirst.positionM || geoFirst.bodyLocalPositionM || geoFirst.localPositionM));
  const localLast = finiteVector(geoLast && (geoLast.positionM || geoLast.bodyLocalPositionM || geoLast.localPositionM));
  const navFirst = first.navigation && (first.navigation.position || first.navigation);
  const navLast = last.navigation && (last.navigation.position || last.navigation);
  const navA = finiteVector(navFirst && (navFirst.positionM || navFirst.bodyLocalPositionM || navFirst.localPositionM));
  const navB = finiteVector(navLast && (navLast.positionM || navLast.bodyLocalPositionM || navLast.localPositionM));
  const supportLocalFirst = finiteVector(first.supportLocalPositionM);
  const supportLocalLast = finiteVector(last.supportLocalPositionM);
  const supportLocalSamples = samples.map(s => finiteVector(s.supportLocalPositionM)).filter(Boolean);
  const supportLocalMaxDeviationM = supportLocalFirst && supportLocalSamples.length
    ? Math.max(...supportLocalSamples.map(p => vectorDistance(supportLocalFirst, p)))
    : null;
  const currentSupportFirst = finiteVector(first.currentSupportLocalPositionM);
  const currentSupportLast = finiteVector(last.currentSupportLocalPositionM);
  const currentSupportSamples = samples.map(s => finiteVector(s.currentSupportLocalPositionM)).filter(Boolean);
  const currentSupportMaxDeviationM = currentSupportFirst && currentSupportSamples.length
    ? Math.max(...currentSupportSamples.map(p => vectorDistance(currentSupportFirst, p)))
    : null;
  const railwayTargetWalkableId = first.railwayTargetWalkableId || null;
  const modes = [...new Set(samples.map(s => s.mode || "unknown"))];
  const grounded = samples.filter(s => s.grounded === true).length;
  const supportGrounded = samples.filter(s => s.supportGrounded === true).length;
  const onFoot = samples.filter(s => s.onFoot === true).length;
  const validGeo = samples.filter(s => {
    const position = s.geography && (s.geography.position || s.geography);
    return !!(s.geography && s.geography.ready && position && position.ready !== false
      && finiteVector(position.bodyLocalPositionM || position.positionM || position.localPositionM));
  }).length;
  const elapsedSeconds = samples.length > 1 ? (samples[samples.length - 1].t - samples[0].t) / 1000 : 0;
  return {
    sampleCount: samples.length,
    elapsedSeconds: Number(elapsedSeconds.toFixed(3)),
    modes,
    groundedSamples: grounded,
    supportGroundedSamples: supportGrounded,
    onFootSamples: onFoot,
    validGeographySamples: validGeo,
    geographyLocalPositionDeltaM: vectorDistance(localFirst, localLast),
    navigationLocalPositionDeltaM: vectorDistance(navA, navB),
    playerWorldPositionDeltaM: vectorDistance(first.playerWorldPosition, last.playerWorldPosition),
    supportLocalPositionDeltaM: vectorDistance(supportLocalFirst, supportLocalLast),
    supportLocalPositionMaxDeviationM: supportLocalMaxDeviationM,
    supportLocalPositionSamples: supportLocalSamples.length,
    currentSupportLocalPositionDeltaM: vectorDistance(currentSupportFirst, currentSupportLast),
    currentSupportLocalPositionMaxDeviationM: currentSupportMaxDeviationM,
    currentSupportLocalPositionSamples: currentSupportSamples.length,
    railwayTargetWalkableId,
    railwayPlatformSamples: railwayTargetWalkableId ? samples.filter(s => s.supportId === railwayTargetWalkableId).length : 0,
    supportIdentityChanges: samples.slice(1).filter((s, i) => (s.supportId || null) !== (samples[i].supportId || null)).length,
    supportIds: [...new Set(samples.map(s => s.supportId || "none"))],
    characterIds: [...new Set(samples.map(s => s.character && s.character.id || "unknown"))],
    controllerSources: [...new Set(samples.map(s => s.controller && s.controller.source || "unknown"))],
    characterIdentityChanges: samples.slice(1).filter((s, i) => (s.character && s.character.id || null) !== (samples[i].character && samples[i].character.id || null)).length,
    surfaceBodySamples: samples.filter(s => s.location && s.location.surfaceBody === "haven").length,
    stationSamples: samples.filter(s => s.location && s.location.station).length,
    structures: [...new Set(samples.map(s => s.location && s.location.structure).filter(Boolean))],
    gravityFields: [...new Set(samples.map(s => s.location && s.location.gravityField).filter(Boolean))],
    pageErrors: [...new Set(samples.flatMap(s => s.pageErrors || []))].slice(0, 20)
  };
}
async function main() {
  const playwright = require("playwright");
  const targetUrl = validateTargetUrl(TARGET);
  const browser = await playwright.chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader"]
  });
  const pageErrors = [];
  const pageConsole = [];
  const requestFailures = [];
  const badResponses = [];
  let context;
  try {
    const storagePath = process.env.SPACETOOL_STORAGE_STATE_PATH;
    const storageState = storagePath ? JSON.parse(fs.readFileSync(storagePath, "utf8")) : undefined;
    context = await browser.newContext({ ...(storageState ? { storageState } : {}), viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    page.on("pageerror", e => pageErrors.push(String(e && e.message || e).slice(0, 300)));
    page.on("console", message => {
      if (message.type() === "error" || message.type() === "warning") {
        pageConsole.push({ type: message.type(), text: message.text().slice(0, 400) });
      }
    });
    page.on("requestfailed", request => requestFailures.push({
      url: request.url().slice(0, 500),
      method: request.method(),
      error: request.failure() && request.failure().errorText || null
    }));
    page.on("response", response => {
      if (response.status() >= 400) badResponses.push({ status: response.status(), url: response.url().slice(0, 500) });
    });
    const response = await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    if (response && response.status() >= 400) throw new Error("CyTube returned HTTP " + response.status());
    const permission = await acceptCyTubeScriptPermission(page);
    try {
      await page.waitForFunction(() => !!(window.KeplerReach && typeof window.KeplerReach.state === "function"), undefined, { timeout: 90000 });
    } catch (error) {
      const bootstrap = await page.evaluate(() => ({
        url: location.href,
        title: document.title,
        keplerType: typeof window.KeplerReach,
        keplerVersion: window.KeplerReach && window.KeplerReach.version || null,
        keplerKeys: window.KeplerReach ? Object.keys(window.KeplerReach).slice(0, 100) : [],
        matchingGlobals: Object.keys(window).filter(key => /kepler|cytube|script/i.test(key)).slice(0, 100),
        scriptSources: Array.from(document.scripts).map(script => script.src).filter(Boolean).slice(0, 100)
      })).catch(diagnosticError => ({ diagnosticError: String(diagnosticError && diagnosticError.message || diagnosticError) }));
      fs.mkdirSync(OUT, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const bootstrapPath = path.join(OUT, "rotation-runtime-bootstrap-failure-" + stamp + ".json");
      const details = { capturedAt: new Date().toISOString(), targetUrl, permission, bootstrap, pageErrors, pageConsole, requestFailures, badResponses, waitError: String(error && error.message || error) };
      fs.writeFileSync(bootstrapPath, JSON.stringify(details, null, 2) + "\n", { flag: "wx" });
      process.stdout.write(JSON.stringify({ bootstrapPath: path.relative(ROOT, bootstrapPath), ...details }, null, 2) + "\n");
      throw new Error("KeplerReach API did not become available; bootstrap diagnostics saved to " + path.relative(ROOT, bootstrapPath));
    }
    process.stdout.write("[rotation-probe] collecting compact initial state\\n");
    const initial = await pageEvaluateWithTimeout(page, () => {
      const api = window.KeplerReach;
      const state = api.state();
      const geography = api.geography.current();
      const navigation = api.navigation.current();
      const self = state && state.self;
      return {
        version: api.version,
        state: {
          mode: state && state.mode || null,
          self: self ? {
            positionM: self.positionM || null,
            forward: self.forward || null,
            up: self.up || null,
            grounded: self.grounded === true,
            onFoot: self.onFoot === true,
            speedMS: self.speedMS
          } : null,
          location: state && state.location || null,
          geography: state && state.geography || null,
          ship: state && state.ship || null,
          worldSimulation: state && state.world && state.world.simulation || null
        },
        geography,
        navigation,
        activeCharacter: api.characters && api.characters.active || null,
        supportSurfaceCount: api.physics && Array.isArray(api.physics.supportSurfaces) ? api.physics.supportSurfaces.length : null,
        supportDiagnostics: api.physics && api.physics.supportDiagnostics || null,
        collisionDiagnostics: api.physics && api.physics.collisionDiagnostics || null
      };
    }, 30000, "initial state snapshot");
    process.stdout.write("[rotation-probe] placing temporary Moon Man actor\\n");
    const preparation = await pageEvaluateWithTimeout(page, async () => {
      const api = window.KeplerReach;
      const compact = state => state ? {
        mode: state.mode || null,
        self: state.self ? { positionM: state.self.positionM || null, forward: state.self.forward || null, up: state.self.up || null, grounded: state.self.grounded === true, onFoot: state.self.onFoot === true, speedMS: state.self.speedMS } : null,
        location: state.location || null,
        geography: state.geography || null,
        ship: state.ship || null,
        destinations: state.destinations || [],
        kineticField: state.kineticField || null,
        events: Array.isArray(state.events) ? state.events.slice(-8) : []
      } : null;
      const characterPlacement = api.characters.claim("moonman", {
        by: "rotation-runtime-probe",
        controller: "agent"
      });
      if (!characterPlacement || characterPlacement.ok !== true) {
        throw new Error("Moon Man character claim failed: " + JSON.stringify(characterPlacement));
      }
      const vector = value => Array.isArray(value) && value.length >= 3
        ? value.slice(0, 3)
        : value && [value.x, value.y, value.z].every(Number.isFinite) ? [value.x, value.y, value.z] : null;
      const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
      const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
      const normalize = value => {
        const length = Math.hypot(value[0], value[1], value[2]);
        return length > 1e-9 ? value.map(v => v / length) : null;
      };
      const getBasis = () => {
        const state = api.state(), self = state && state.self;
        const position = vector(self && self.positionM);
        const up = normalize(vector(self && self.up) || []);
        const forwardRaw = vector(self && self.forward);
        const forward = position && up && forwardRaw
          ? normalize(forwardRaw.map((v, i) => v - up[i] * dot(forwardRaw, up)))
          : null;
        if (!position || !up || !forward) throw new Error("Live player position/up/forward basis is unavailable.");
        return { position, up, forward };
      };
      const start = api.geography.current();
      if (!start || !Number.isFinite(start.latitudeDegrees) || !Number.isFinite(start.longitudeDegrees)) {
        throw new Error("Geographic position unavailable after Moon Man spawn.");
      }
      const startBasis = getBasis();
      const distance = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
      const platformCandidates = Array.from({ length: 12 }, (_, index) => {
        const walkableId = "haven-station-platform-" + index;
        const supportId = "support:" + walkableId;
        const entity = api.world.get(supportId);
        const position = entity && entity.transform && entity.transform.position;
        if (!position || position.length !== 3 || !position.every(Number.isFinite)) return null;
        const station = api.world.get("haven-station-" + index);
        return {
          index, walkableId, supportId, position,
          stationName: station && station.metadata && station.metadata.stationName || "Railway station " + index,
          distanceM: distance(startBasis.position, position)
        };
      }).filter(Boolean).sort((a, b) => a.distanceM - b.distanceM);
      if (!platformCandidates.length) throw new Error("No live railway station platforms were found in the world registry.");
      const targetPlatform = platformCandidates[0];
      const targetSupportId = targetPlatform.supportId;
      const targetWalkableId = targetPlatform.walkableId;
      const targetStationName = targetPlatform.stationName;
      window.__krRotationProbeTargetSupportId = targetSupportId;
      window.__krRotationProbeTargetWalkableId = targetWalkableId;
      const targetNow = () => {
        const entity = api.world.get(targetSupportId);
        const position = entity && entity.transform && entity.transform.position;
        if (!position || position.length !== 3 || !position.every(Number.isFinite)) {
          throw new Error(targetStationName + " platform transform became unavailable.");
        }
        return position;
      };
      const initialDistanceM = distance(startBasis.position, targetNow());
      const turnProbeBefore = getBasis();
      await api.agent.command({
        intent: { turn: 1 }, by: "rotation-runtime-probe",
        hold: 300, ttlMs: 1300, stop: true
      });
      const turnProbeAfter = getBasis();
      const probeCross = dot(turnProbeBefore.up, cross(turnProbeBefore.forward, turnProbeAfter.forward));
      const probeTurnSign = Math.sign(probeCross);
      const probeTurnAngleDegrees = Math.atan2(
        probeCross,
        dot(turnProbeBefore.forward, turnProbeAfter.forward)
      ) * 180 / Math.PI;
      const turnRateDegreesPerSecond = Math.max(2, Math.abs(probeTurnAngleDegrees) / 0.3);
      if (!probeTurnSign) throw new Error("Could not calibrate the live turn direction.");
      let steps = 0, turnCommands = 0, walkCommands = 0;
      const movementTrace = [];
      let currentBasis = getBasis();
      let remainingM = distance(currentBasis.position, targetNow());
      const approachDeadline = Date.now() + 45000;
      while (remainingM > 4 && steps < 24 && Date.now() < approachDeadline) {
        const target = targetNow();
        const delta = target.map((v, i) => v - currentBasis.position[i]);
        const tangent = normalize(delta.map((v, i) => v - currentBasis.up[i] * dot(delta, currentBasis.up)));
        if (!tangent) throw new Error("Railway target direction collapsed to zero.");
        const angleCross = dot(currentBasis.up, cross(currentBasis.forward, tangent));
        const angleDot = Math.max(-1, Math.min(1, dot(currentBasis.forward, tangent)));
        const angleDegrees = Math.atan2(angleCross, angleDot) * 180 / Math.PI;
        if (Math.abs(angleDegrees) > 5) {
          const hold = Math.min(700, Math.max(80, Math.abs(angleDegrees) / turnRateDegreesPerSecond * 1000 * 0.65));
          const result = await api.agent.command({
            intent: { turn: Math.sign(angleDegrees) * probeTurnSign },
            by: "rotation-runtime-probe",
            hold: Math.ceil(hold), ttlMs: Math.ceil(hold + 1500), stop: false
          });
          turnCommands++;
          movementTrace.push({
            kind: "turn", angleDegrees: Number(angleDegrees.toFixed(2)),
            holdMs: Math.ceil(hold), ok: result && result.ok === true,
            controllerSource: result && result.state && result.state.controller ? result.state.controller.source : null,
            agentIntentActive: result && result.state && result.state.controller ? result.state.controller.agentIntentActive : null,
            speedMS: result && result.state && result.state.self ? result.state.self.speedMS : null,
            positionM: result && result.state && result.state.self ? result.state.self.positionM : null
          });
        } else {
          const hold = Math.min(2500, Math.max(400, remainingM / 5.2 * 1000));
          const result = await api.agent.command({
            intent: { forward: 1 },
            by: "rotation-runtime-probe",
            hold: Math.ceil(hold), ttlMs: Math.ceil(hold + 1500), stop: false
          });
          walkCommands++;
          movementTrace.push({
            kind: "walk", distanceBeforeM: Number(remainingM.toFixed(2)),
            holdMs: Math.ceil(hold), ok: result && result.ok === true,
            controllerSource: result && result.state && result.state.controller ? result.state.controller.source : null,
            agentIntentActive: result && result.state && result.state.controller ? result.state.controller.agentIntentActive : null,
            speedMS: result && result.state && result.state.self ? result.state.self.speedMS : null,
            positionM: result && result.state && result.state.self ? result.state.self.positionM : null
          });
        }
        currentBasis = getBasis();
        remainingM = distance(currentBasis.position, targetNow());
        steps++;
      }
      const finish = api.geography.current();
      void api.agent.command({ intent: {}, ttlMs: 60000, by: "rotation-runtime-probe", wait: 0, stop: true }).catch(() => {});
      await new Promise(resolve => setTimeout(resolve, 500));
      const state = api.state();
      return {
        characterPlacement,
        railwayApproach: {
          station: targetStationName,
          supportId: targetSupportId,
          walkableId: targetWalkableId,
          targetWorldPositionM: targetNow(),
          candidatePlatforms: platformCandidates.map(item => ({ station: item.stationName, walkableId: item.walkableId, distanceM: Number(item.distanceM.toFixed(2)) })),
          start: { latitudeDegrees: start.latitudeDegrees, longitudeDegrees: start.longitudeDegrees },
          finish: { latitudeDegrees: finish.latitudeDegrees, longitudeDegrees: finish.longitudeDegrees },
          initialDistanceM,
          remainingDistanceM: remainingM,
          turnProbeAngleDegrees: probeTurnAngleDegrees,
          estimatedTurnRateDegreesPerSecond: turnRateDegreesPerSecond,
          steps,
          turnCommands,
          walkCommands,
          movementTrace,
          reachedTarget: remainingM <= 4
        },
        current: compact(state),
        initialSupport: state && state.world && state.world.simulation ? state.world.simulation.support || null : null
      };
    }, 60000, "nearest railway platform approach and placement snapshot");
    process.stdout.write("[rotation-probe] beginning stationary sample window\\n");
    const samples = [];
    const start = Date.now();
    while (Date.now() - start <= DURATION_MS) {
      let sample;
      try {
        sample = await pageEvaluateWithTimeout(page, async () => {
        const api = window.KeplerReach;
        let state;
        const keepaliveNow = Date.now();
        if (!window.__krRotationProbeLastKeepalive || keepaliveNow - window.__krRotationProbeLastKeepalive >= 8000) {
          const keepalive = await api.agent.command({ intent: {}, by: "rotation-runtime-probe", wait: 0, ttlMs: 60000, stop: false });
          window.__krRotationProbeLastKeepalive = Date.now();
          window.__krRotationProbeKeepaliveCount = (window.__krRotationProbeKeepaliveCount || 0) + 1;
          state = keepalive && keepalive.state || api.state();
        } else {
          state = api.state();
        }
        const geography = api.geography.current();
        const navigation = api.navigation.current();
        const player = state && (state.self || state.player || state.character || state.actor || state);
        const vector = value => value && Number.isFinite(value.x) && Number.isFinite(value.y) && Number.isFinite(value.z)
          ? [value.x, value.y, value.z]
          : Array.isArray(value) && value.length >= 3 ? value.slice(0, 3) : null;
        const position = player && (player.positionM || player.position || player.worldPosition);
        const support = player && (player.support || player.supportSurface || player.groundSupport);
        const simulation = state && state.world && state.world.simulation;
        const sampledSupport = simulation && simulation.support;
        const supportDiagnostics = api.physics && api.physics.supportDiagnostics;
        const playerPosition = vector(position);
        const supportPosition = sampledSupport && vector(sampledSupport.position);
        const supportDistanceM = playerPosition && supportPosition
          ? Math.hypot(playerPosition[0] - supportPosition[0], playerPosition[1] - supportPosition[1], playerPosition[2] - supportPosition[2])
          : null;
        const toObjectLocal = (worldPosition, transform) => {
          const p = transform && vector(transform.position);
          const q = transform && transform.quaternion;
          const scale = transform && vector(transform.scale) || [1, 1, 1];
          if (!worldPosition || !p || !Array.isArray(q) || q.length !== 4 || !q.every(Number.isFinite) || !scale.every(Number.isFinite)) return null;
          const v = worldPosition.map((value, i) => value - p[i]);
          const inverse = [-q[0], -q[1], -q[2], q[3]];
          const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
          const u = inverse.slice(0, 3);
          const t = cross(u, v).map(value => value * 2);
          const rotated = v.map((value, i) => value + inverse[3] * t[i] + cross(u, t)[i]);
          const local = rotated.map((value, i) => scale[i] ? value / scale[i] : null);
          return local.every(Number.isFinite) ? local : null;
        };
        const targetSupportId = window.__krRotationProbeTargetSupportId;
        const targetEntity = targetSupportId && api.world.get(targetSupportId);
        const supportLocalPositionM = toObjectLocal(playerPosition, targetEntity && targetEntity.transform);
        const currentSupportEntity = sampledSupport && sampledSupport.supportId
          ? api.world.get("support:" + sampledSupport.supportId)
          : null;
        const currentSupportLocalPositionM = toObjectLocal(playerPosition, currentSupportEntity && currentSupportEntity.transform);
        const railwayTargetWalkableId = window.__krRotationProbeTargetWalkableId || null;
        return {
          t: Date.now(),
          stateKeys: state && Object.keys(state),
          mode: state && state.mode || player && (player.mode || player.controlMode || player.state) || "unknown",
          character: state && state.character || null,
          controller: state && state.controller || null,
          onFoot: !!(player && (player.onFoot === true || player.mode === "on-foot" || player.mode === "foot")),
          grounded: !!(player && (player.grounded === true || player.isGrounded === true)),
          speedMS: player && Number.isFinite(player.speedMS) ? player.speedMS : null,
          playerWorldPosition: playerPosition,
          supportId: sampledSupport && sampledSupport.supportId || support && (support.id || support.name || support.userData && support.userData.krWalkableSurface) || null,
          supportGrounded: sampledSupport ? sampledSupport.grounded === true : null,
          supportPosition,
          supportNormal: sampledSupport && sampledSupport.normal || null,
          supportSlopeDegrees: sampledSupport && Number.isFinite(sampledSupport.slopeDegrees) ? sampledSupport.slopeDegrees : null,
          supportTerrain: sampledSupport && sampledSupport.terrain || null,
          supportDistanceM,
          supportLocalPositionM,
          currentSupportLocalPositionM,
          railwayTargetWalkableId,
          support: support && typeof support === "object" ? { id: support.id || null, name: support.name || null, distance: support.distance || null } : support || null,
          location: state && state.location ? { station: state.location.station || null, structure: state.location.structure || null, surfaceBody: state.location.surfaceBody || null, gravityField: state.location.gravityField || null } : null,
          selfSnapshot: player ? { onFoot: player.onFoot === true, grounded: player.grounded === true, speedMS: Number.isFinite(player.speedMS) ? player.speedMS : null, positionM: vector(player.positionM) } : null,
          supportDiagnostics: supportDiagnostics ? JSON.parse(JSON.stringify(supportDiagnostics)) : null,
          geography: state && state.geography ? JSON.parse(JSON.stringify(state.geography)) : (geography == null ? geography : JSON.parse(JSON.stringify(geography))),
          navigation: navigation == null ? navigation : JSON.parse(JSON.stringify(navigation)),
          pageErrors: []
        };
        }, 15000, "runtime sample");
      } catch (error) {
        pageErrors.push(String(error && error.message || error));
        break;
      }
      sample.pageErrors = pageErrors.slice(-5);
      samples.push(sample);
      if (Date.now() - start >= DURATION_MS) break;
      await new Promise(resolve => setTimeout(resolve, INTERVAL_MS));
    }
    const summary = analyze(samples);
    const result = {
      schema: "kepler-rotation-runtime-probe/1",
      capturedAt: new Date().toISOString(),
      targetOrigin: new URL(targetUrl).origin,
      runtimeVersion: initial.version,
      permission,
      durationRequestedMs: DURATION_MS,
      intervalMs: INTERVAL_MS,
      initial,
      preparation,
      summary,
      classification: summary.onFootSamples > 0 && summary.groundedSamples > 0 && summary.geographyLocalPositionDeltaM !== null
        ? (summary.railwayPlatformSamples > 0 ? "GROUNDED_RAILWAY_PLATFORM_OBSERVATION" : summary.surfaceBodySamples > 0 ? "ON_FOOT_GROUNDED_HAVEN_SURFACE_OBSERVATION" : "ON_FOOT_GROUNDED_NON_SURFACE_OBSERVATION")
        : "NO_GROUNDED_ON_FOOT_PLAYER_OBSERVED",
      samples
    };
    fs.mkdirSync(OUT, { recursive: true });
    const stamp = result.capturedAt.replace(/[:.]/g, "-");
    const jsonPath = path.join(OUT, "rotation-runtime-" + stamp + ".json");
    const mdPath = path.join(OUT, "rotation-runtime-" + stamp + ".md");
    fs.writeFileSync(jsonPath, JSON.stringify(result, null, 2) + "\n", { flag: "wx" });
    const md = [
      "# Planetary rotation runtime probe",
      "",
      "- Captured: " + result.capturedAt,
      "- Runtime: " + result.runtimeVersion,
      "- Classification: " + result.classification,
      "- Samples: " + summary.sampleCount + " over " + summary.elapsedSeconds + " s",
      "- On-foot samples: " + summary.onFootSamples,
      "- Grounded samples: " + summary.groundedSamples,
      "- Physics support-grounded samples: " + summary.supportGroundedSamples,
      "- Valid geography samples: " + summary.validGeographySamples,
      "- Geography local-position delta: " + summary.geographyLocalPositionDeltaM,
      "- Navigation local-position delta: " + summary.navigationLocalPositionDeltaM,
      "- Player world-position delta: " + summary.playerWorldPositionDeltaM,
      "- Nearest railway platform-local player delta: " + summary.supportLocalPositionDeltaM,
      "- Platform-local maximum deviation: " + summary.supportLocalPositionMaxDeviationM,
      "- Target platform-local samples: " + summary.supportLocalPositionSamples,
      "- Current support-local player delta: " + summary.currentSupportLocalPositionDeltaM,
      "- Current support-local maximum deviation: " + summary.currentSupportLocalPositionMaxDeviationM,
      "- Current support-local samples: " + summary.currentSupportLocalPositionSamples,
      "- Target railway platform: " + (summary.railwayTargetWalkableId || "not identified"),
      "- Railway platform samples: " + summary.railwayPlatformSamples,
      "- Support identity changes: " + summary.supportIdentityChanges,
      "- Support IDs: " + summary.supportIds.join(", "),
      "- Nearest railway platform samples: " + summary.railwayPlatformSamples,
      "- Character IDs: " + summary.characterIds.join(", "),
      "- Controller sources: " + summary.controllerSources.join(", "),
      "- Character identity changes: " + summary.characterIdentityChanges,
      "- Haven surface samples: " + summary.surfaceBodySamples,
      "- Station samples: " + summary.stationSamples,
      "- Structures: " + summary.structures.join(", "),
      "- Gravity fields: " + summary.gravityFields.join(", "),
      "- Moon Man Haven-surface placement: " + (preparation.characterPlacement && preparation.characterPlacement.ok ? "succeeded" : "not confirmed"),
      "",
      "## Interpretation limits",
      "",
      "The probe claims Moon Man, walks the temporary headless-browser actor to the nearest live railway station platform, then sends neutral zero-input agent keepalives to prevent the 20-second controller handoff. It does not send room messages or apply movement input.",
      "",
      "The geography/navigation deltas are calculated only when the public API exposes a stable body-local position field. Raw samples and initial API state are retained in the JSON report.",
      ""
    ].join("\n");
    fs.writeFileSync(mdPath, md, { flag: "wx" });
    process.stdout.write(JSON.stringify({ jsonPath: path.relative(ROOT, jsonPath), mdPath: path.relative(ROOT, mdPath), classification: result.classification, summary }, null, 2) + "\n");
  } finally {
    if (context) await context.close().catch(() => {});
    await browser.close();
  }
}
if (require.main === module) main().catch(error => { process.stderr.write("Rotation runtime probe failed: " + String(error && error.stack || error) + "\n"); process.exitCode = 1; });
module.exports = { analyze, finiteVector, vectorDistance, boundedNumber, safeJson };
