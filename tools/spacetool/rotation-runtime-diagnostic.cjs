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
    supportIdentityChanges: samples.slice(1).filter((s, i) => (s.supportId || null) !== (samples[i].supportId || null)).length,
    supportIds: [...new Set(samples.map(s => s.supportId || "none"))],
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
  let context;
  try {
    const storagePath = process.env.SPACETOOL_STORAGE_STATE_PATH;
    const storageState = storagePath ? JSON.parse(fs.readFileSync(storagePath, "utf8")) : undefined;
    context = await browser.newContext({ ...(storageState ? { storageState } : {}), viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    page.on("pageerror", e => pageErrors.push(String(e && e.message || e).slice(0, 300)));
    const response = await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 180000 });
    if (response && response.status() >= 400) throw new Error("CyTube returned HTTP " + response.status());
    const permission = await acceptCyTubeScriptPermission(page);
    await page.waitForFunction(() => !!(window.KeplerReach && window.KeplerReach.version === "0.6.179" && typeof window.KeplerReach.state === "function"), undefined, { timeout: 180000 });
    const initial = await page.evaluate(() => {
      const api = window.KeplerReach;
      let state;
      try { state = api.state(); } catch (e) { state = { error: String(e && e.message || e) }; }
      let geography;
      try { geography = api.geography.current(); } catch (e) { geography = { error: String(e && e.message || e) }; }
      let navigation;
      try { navigation = api.navigation.current(); } catch (e) { navigation = { error: String(e && e.message || e) }; }
      const activeCharacter = api.characters && api.characters.active;
      let agentDescription, inputSchema, actions, destinations;
      try { agentDescription = api.agent && api.agent.describe(); } catch (e) { agentDescription = { error: String(e && e.message || e) }; }
      try { inputSchema = api.input && api.input.schema; } catch (e) { inputSchema = { error: String(e && e.message || e) }; }
      try { actions = api.actions && api.actions.list(); } catch (e) { actions = { error: String(e && e.message || e) }; }
      try { destinations = api.navigation && api.navigation.destinations(); } catch (e) { destinations = { error: String(e && e.message || e) }; }
      return {
        version: api.version,
        apiKeys: Object.keys(api).sort(),
        state: state == null ? state : JSON.parse(JSON.stringify(state)),
        geography: geography == null ? geography : JSON.parse(JSON.stringify(geography)),
        navigation: navigation == null ? navigation : JSON.parse(JSON.stringify(navigation)),
        activeCharacter: activeCharacter == null ? activeCharacter : JSON.parse(JSON.stringify(activeCharacter)),
        agentDescription: agentDescription == null ? agentDescription : JSON.parse(JSON.stringify(agentDescription)),
        inputSchema: inputSchema == null ? inputSchema : JSON.parse(JSON.stringify(inputSchema)),
        actions: actions == null ? actions : JSON.parse(JSON.stringify(actions)),
        destinations: destinations == null ? destinations : JSON.parse(JSON.stringify(destinations)),
        supportSurfaces: api.physics && api.physics.supportSurfaces,
        supportDiagnostics: api.physics && api.physics.supportDiagnostics,
        collisionDiagnostics: api.physics && api.physics.collisionDiagnostics
      };
    });
    const preparation = await page.evaluate(async () => {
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
      let characterPlacement = null, railwayObservation = null;
      const boundedCommand = async (command, timeoutMs, label) => {
        try {
          return await Promise.race([
            api.agent.command(command),
            new Promise(resolve => setTimeout(() => resolve({ ok: false, timedOut: true, error: label + " exceeded " + timeoutMs + " ms" }), timeoutMs))
          ]);
        } catch (error) {
          return { ok: false, error: String(error && error.message || error) };
        }
      };
      // The default Explorer is placed aboard the Space RV. Claiming Moon Man
      // uses the game's supported character-spawn path to put the probe actor
      // on Haven's surface, rather than accidentally sampling ship mode.
      characterPlacement = await boundedCommand({
        character: "moonman",
        by: "rotation-runtime-probe",
        controller: "agent",
        wait: 300,
        stop: true
      }, 10000, "Moon Man surface placement");
      const availableActions = () => {
        try { return api.actions.list().map(item => ({ name: item.name, available: item.available === true, reason: item.reason || null })); }
        catch (error) { return [{ error: String(error && error.message || error) }]; }
      };
      railwayObservation = await boundedCommand({ action: "observe_frontier_railway", wait: 500, stop: true }, 5000, "railway observation");
      const actionAvailability = availableActions();
      const current = api.state();
      let nearbySupports = null, nearbyColliders = null, liveFrontier = null;
      const center = current && current.self && current.self.positionM;
      if (center && api.world && typeof api.world.supports === "function") {
        try { nearbySupports = api.world.supports({ center, radius: 120, limit: 100 }); }
        catch (error) { nearbySupports = { error: String(error && error.message || error) }; }
      }
      if (center && api.world && typeof api.world.colliders === "function") {
        try { nearbyColliders = api.world.colliders({ center, radius: 120, limit: 100 }); }
        catch (error) { nearbyColliders = { error: String(error && error.message || error) }; }
      }
      try { liveFrontier = api.frontier && typeof api.frontier.observe === "function" ? api.frontier.observe() : null; }
      catch (error) { liveFrontier = { error: String(error && error.message || error) }; }
      return {
        characterPlacement: characterPlacement && {
          ok: characterPlacement.ok === true,
          timedOut: characterPlacement.timedOut === true,
          error: characterPlacement.error || null,
          character: characterPlacement.character || null,
          state: compact(characterPlacement.state),
          keys: Object.keys(characterPlacement)
        },
        railwayObservation: railwayObservation && {
          ok: railwayObservation.ok === true,
          timedOut: railwayObservation.timedOut === true,
          error: railwayObservation.error || null,
          state: compact(railwayObservation.state),
          keys: Object.keys(railwayObservation)
        },
        current: compact(current),
        nearbySupports: nearbySupports == null ? nearbySupports : JSON.parse(JSON.stringify(nearbySupports)),
        nearbyColliders: nearbyColliders == null ? nearbyColliders : JSON.parse(JSON.stringify(nearbyColliders)),
        liveFrontier: liveFrontier == null ? liveFrontier : JSON.parse(JSON.stringify(liveFrontier)),
        actionAvailability
      };
    });
    const samples = [];
    const start = Date.now();
    while (Date.now() - start <= DURATION_MS) {
      const sample = await page.evaluate(() => {
        const api = window.KeplerReach;
        const state = api.state();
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
        return {
          t: Date.now(),
          stateKeys: state && Object.keys(state),
          mode: state && state.mode || player && (player.mode || player.controlMode || player.state) || "unknown",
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
          support: support && typeof support === "object" ? { id: support.id || null, name: support.name || null, distance: support.distance || null } : support || null,
          location: state && state.location ? { station: state.location.station || null, structure: state.location.structure || null, surfaceBody: state.location.surfaceBody || null, gravityField: state.location.gravityField || null } : null,
          selfSnapshot: player ? { onFoot: player.onFoot === true, grounded: player.grounded === true, speedMS: Number.isFinite(player.speedMS) ? player.speedMS : null, positionM: vector(player.positionM) } : null,
          supportDiagnostics: supportDiagnostics ? JSON.parse(JSON.stringify(supportDiagnostics)) : null,
          geography: state && state.geography ? JSON.parse(JSON.stringify(state.geography)) : (geography == null ? geography : JSON.parse(JSON.stringify(geography))),
          navigation: navigation == null ? navigation : JSON.parse(JSON.stringify(navigation)),
          pageErrors: []
        };
      });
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
        ? (summary.surfaceBodySamples > 0 ? "ON_FOOT_GROUNDED_HAVEN_SURFACE_OBSERVATION" : "ON_FOOT_GROUNDED_NON_SURFACE_OBSERVATION")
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
      "- Support identity changes: " + summary.supportIdentityChanges,
      "- Support IDs: " + summary.supportIds.join(", "),
      "- Haven surface samples: " + summary.surfaceBodySamples,
      "- Station samples: " + summary.stationSamples,
      "- Structures: " + summary.structures.join(", "),
      "- Gravity fields: " + summary.gravityFields.join(", "),
      "- Moon Man Haven-surface placement: " + (preparation.characterPlacement && preparation.characterPlacement.ok ? "succeeded" : "not confirmed"),
      "- Railway observation action: " + (preparation.railwayObservation && preparation.railwayObservation.ok ? "succeeded" : "not confirmed"),
      "",
      "## Interpretation limits",
      "",
      "The probe claims the local Moon Man roster character to place its temporary headless-browser actor on Haven. It does not inject movement or send room messages. A no-grounded-player classification means the placement did not expose a grounded on-foot avatar; it is not a pass or fail of the railway drift hypothesis.",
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
