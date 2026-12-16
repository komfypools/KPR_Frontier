/* KEPLER REACH read-only browser performance probe.
 * Records RAF cadence plus passive Long Tasks and Long Animation Frames attribution.
 * Does not modify game state, world entities, or room settings.
 */
(() => {
  "use strict";
  if (window.__KR_PHONE_PERF_RUNNING) {
    alert("KEPLER REACH performance probe is already running.");
    return;
  }
  window.__KR_PHONE_PERF_RUNNING = true;
  const api = window.KeplerReach;
  const label = prompt("Sample label (e.g. collapsed-profile-1):", "collapsed-profile-1");
  if (label === null) {
    window.__KR_PHONE_PERF_RUNNING = false;
    return;
  }

  const durationMs = 30000;
  const warmupMs = 3000;
  const startedAt = new Date().toISOString();
  const errors = [];
  const longTasks = [];
  const longAnimationFrames = [];
  let longTaskObserver = null;
  let loafObserver = null;
  let longTaskSupported = false;
  let loafSupported = false;
  const onError = event => errors.push(String(event.message || "window error").slice(0, 240));
  const onRejection = event => errors.push(String(event.reason || "unhandled rejection").slice(0, 240));
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);

  const copyTask = entry => ({
    startTimeMs: Number(entry.startTime.toFixed(2)),
    durationMs: Number(entry.duration.toFixed(2)),
    attribution: Array.isArray(entry.attribution) ? entry.attribution.slice(0, 4).map(item => ({
      name: item.name || null, entryType: item.entryType || null,
      containerType: item.containerType || null, containerName: item.containerName || null,
      containerId: item.containerId || null
    })) : []
  });
  const copyLoaf = entry => ({
    startTimeMs: Number(entry.startTime.toFixed(2)),
    durationMs: Number(entry.duration.toFixed(2)),
    blockingDurationMs: Number((entry.blockingDuration || 0).toFixed(2)),
    renderStartMs: Number((entry.renderStart || 0).toFixed(2)),
    styleAndLayoutStartMs: Number((entry.styleAndLayoutStart || 0).toFixed(2)),
    firstUIEventTimestampMs: Number((entry.firstUIEventTimestamp || 0).toFixed(2)),
    scripts: Array.isArray(entry.scripts) ? entry.scripts.slice(0, 12).map(script => ({
      startTimeMs: Number((script.startTime || 0).toFixed(2)),
      durationMs: Number((script.duration || 0).toFixed(2)),
      executionStartMs: Number((script.executionStart || 0).toFixed(2)),
      forcedStyleAndLayoutDurationMs: Number((script.forcedStyleAndLayoutDuration || 0).toFixed(2)),
      pauseDurationMs: Number((script.pauseDuration || 0).toFixed(2)),
      invoker: script.invoker || null,
      invokerType: script.invokerType || null,
      sourceURL: script.sourceURL || null,
      sourceFunctionName: script.sourceFunctionName || null,
      sourceCharPosition: Number.isFinite(script.sourceCharPosition) ? script.sourceCharPosition : null,
      windowAttribution: script.windowAttribution || null
    })) : []
  });

  try {
    const types = typeof PerformanceObserver !== "undefined" && Array.isArray(PerformanceObserver.supportedEntryTypes)
      ? PerformanceObserver.supportedEntryTypes : [];
    if (types.includes("longtask")) {
      longTaskObserver = new PerformanceObserver(list => list.getEntries().forEach(entry => longTasks.push(copyTask(entry))));
      longTaskObserver.observe({ type: "longtask", buffered: true });
      longTaskSupported = true;
    }
    if (types.includes("long-animation-frame")) {
      loafObserver = new PerformanceObserver(list => list.getEntries().forEach(entry => longAnimationFrames.push(copyLoaf(entry))));
      loafObserver.observe({ type: "long-animation-frame", buffered: true });
      loafSupported = true;
    }
  } catch (_) {
    if (longTaskObserver) longTaskObserver.disconnect();
    if (loafObserver) loafObserver.disconnect();
    longTaskObserver = null;
    loafObserver = null;
    longTaskSupported = false;
    loafSupported = false;
  }

  const worldSizeBefore = api && api.world && Number.isFinite(api.world.size) ? api.world.size : null;
  const version = api && api.version || null;
  const glInfo = (() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
      if (!gl) return null;
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      return ext ? { vendor: gl.getParameter(ext.UNMASKED_VENDOR_WEBGL), renderer: gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) }
        : { renderer: "restricted by browser" };
    } catch (_) { return null; }
  })();

  const deltas = [];
  let previous = null, warmupStart = null, sampleStart = null, rafId = 0;
  const percentile = (values, p) => values.length
    ? Number(values[Math.min(values.length - 1, Math.floor((values.length - 1) * p))].toFixed(2)) : null;
  const finish = () => {
    window.cancelAnimationFrame(rafId);
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    if (longTaskObserver) {
      try { longTaskObserver.takeRecords().forEach(entry => longTasks.push(copyTask(entry))); } catch (_) {}
      longTaskObserver.disconnect();
    }
    if (loafObserver) {
      try { loafObserver.takeRecords().forEach(entry => longAnimationFrames.push(copyLoaf(entry))); } catch (_) {}
      loafObserver.disconnect();
    }
    const sorted = deltas.slice().sort((a,b) => a-b);
    const taskDurations = longTasks.map(x => x.durationMs).sort((a,b) => a-b);
    const loafDurations = longAnimationFrames.map(x => x.durationMs).sort((a,b) => a-b);
    const blockingDurations = longAnimationFrames.map(x => x.blockingDurationMs).sort((a,b) => a-b);
    const scripts = new Map();
    for (const frame of longAnimationFrames) for (const script of frame.scripts) {
      const source = script.sourceURL || script.invoker || "unattributed";
      const item = scripts.get(source) || { source, count: 0, totalDurationMs: 0 };
      item.count += 1;
      item.totalDurationMs += script.durationMs;
      scripts.set(source, item);
    }
    const topScripts = Array.from(scripts.values()).sort((a,b) => b.totalDurationMs-a.totalDurationMs)
      .slice(0, 10).map(x => ({ ...x, totalDurationMs: Number(x.totalDurationMs.toFixed(2)) }));
    const sum = deltas.reduce((a,b) => a+b, 0);
    const report = {
      schema: "kepler-reach-android-browser-performance-diagnostic/2",
      startedAt, finishedAt: new Date().toISOString(), label,
      durationSeconds: durationMs / 1000, warmupSeconds: warmupMs / 1000,
      runtimeVersion: version, target: location.origin + location.pathname,
      browser: { userAgent: navigator.userAgent, language: navigator.language,
        platform: navigator.platform || null, hardwareConcurrency: navigator.hardwareConcurrency || null,
        deviceMemoryGB: navigator.deviceMemory || null },
      display: { screen: screen.width + "x" + screen.height, viewport: innerWidth + "x" + innerHeight,
        devicePixelRatio, orientation: screen.orientation && screen.orientation.type || null },
      graphics: glInfo,
      sample: { frames: deltas.length, averageFps: sum ? Number((deltas.length * 1000 / sum).toFixed(2)) : null,
        frameTimeMs: { median: percentile(sorted, 0.5), p95: percentile(sorted, 0.95), p99: percentile(sorted, 0.99) },
        over16_7ms: deltas.filter(x => x > 16.7).length, over33_3ms: deltas.filter(x => x > 33.3).length,
        over50ms: deltas.filter(x => x > 50).length, over100ms: deltas.filter(x => x > 100).length },
      longTasks: { supported: longTaskSupported, count: longTasks.length,
        totalDurationMs: Number(longTasks.reduce((a,x) => a+x.durationMs, 0).toFixed(2)),
        maxDurationMs: taskDurations.length ? taskDurations[taskDurations.length-1] : null,
        p95DurationMs: percentile(taskDurations, 0.95), entries: longTasks.slice(0, 100) },
      longAnimationFrames: { supported: loafSupported, count: longAnimationFrames.length,
        totalDurationMs: Number(longAnimationFrames.reduce((a,x) => a+x.durationMs, 0).toFixed(2)),
        totalBlockingDurationMs: Number(longAnimationFrames.reduce((a,x) => a+x.blockingDurationMs, 0).toFixed(2)),
        maxDurationMs: loafDurations.length ? loafDurations[loafDurations.length-1] : null,
        p95DurationMs: percentile(loafDurations, 0.95),
        maxBlockingDurationMs: blockingDurations.length ? blockingDurations[blockingDurations.length-1] : null,
        p95BlockingDurationMs: percentile(blockingDurations, 0.95), topScripts, entries: longAnimationFrames.slice(0, 50) },
      memory: performance.memory ? { usedJSHeapSize: performance.memory.usedJSHeapSize,
        totalJSHeapSize: performance.memory.totalJSHeapSize, jsHeapSizeLimit: performance.memory.jsHeapSizeLimit } : null,
      world: { entityCountBefore: worldSizeBefore,
        entityCountAfter: api && api.world && Number.isFinite(api.world.size) ? api.world.size : null },
      pageErrors: errors
    };
    window.removeEventListener("pagehide", onHide);
    window.__KR_PHONE_PERF_RUNNING = false;
    const json = JSON.stringify(report, null, 2);
    console.log("KEPLER REACH PHONE PERFORMANCE DIAGNOSTIC REPORT\n" + json);
    prompt("Copy this diagnostic report and paste it into ChatGPT:", json);
  };
  const onHide = () => {
    window.cancelAnimationFrame(rafId);
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    if (longTaskObserver) longTaskObserver.disconnect();
    if (loafObserver) loafObserver.disconnect();
    window.__KR_PHONE_PERF_RUNNING = false;
  };
  window.addEventListener("pagehide", onHide);
  const tick = timestamp => {
    if (warmupStart === null) warmupStart = timestamp;
    if (timestamp - warmupStart >= warmupMs && sampleStart === null) {
      sampleStart = timestamp;
      previous = timestamp;
    } else if (sampleStart !== null) {
      deltas.push(timestamp - previous);
      previous = timestamp;
      if (timestamp - sampleStart >= durationMs) return finish();
    }
    rafId = requestAnimationFrame(tick);
  };
  alert("Diagnostic sample starting. Keep this tab visible and do not switch apps or lock the screen for about 33 seconds.");
  rafId = requestAnimationFrame(tick);
})();
