/* KEPLER REACH read-only Android browser performance diagnostic probe.
 * Adds passive Long Tasks API observation to the RAF baseline. It does not modify
 * the game, world, or room settings. Runs in the current CyTube tab.
 */
(() => {
  "use strict";
  if (window.__KR_PHONE_PERF_RUNNING) {
    alert("KEPLER REACH phone performance probe is already running.");
    return;
  }
  window.__KR_PHONE_PERF_RUNNING = true;
  const api = window.KeplerReach;
  const label = prompt("Sample label (e.g. collapsed-diagnostic-1):", "collapsed-diagnostic-1");
  if (label === null) {
    window.__KR_PHONE_PERF_RUNNING = false;
    return;
  }

  const durationMs = 30000;
  const warmupMs = 3000;
  const startedAt = new Date().toISOString();
  const errors = [];
  const longTasks = [];
  let longTaskObserver = null;
  let longTaskSupported = false;
  const onError = event => errors.push(String(event.message || "window error").slice(0, 240));
  const onRejection = event => errors.push(String(event.reason || "unhandled rejection").slice(0, 240));
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);

  try {
    const supported = typeof PerformanceObserver !== "undefined" &&
      Array.isArray(PerformanceObserver.supportedEntryTypes) &&
      PerformanceObserver.supportedEntryTypes.includes("longtask");
    if (supported) {
      longTaskObserver = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          longTasks.push({
            startTimeMs: Number(entry.startTime.toFixed(2)),
            durationMs: Number(entry.duration.toFixed(2)),
            attribution: Array.isArray(entry.attribution)
              ? entry.attribution.slice(0, 4).map(item => ({
                  name: item.name || null,
                  entryType: item.entryType || null,
                  containerType: item.containerType || null,
                  containerName: item.containerName || null,
                  containerId: item.containerId || null
                }))
              : []
          });
        }
      });
      longTaskObserver.observe({ type: "longtask", buffered: true });
      longTaskSupported = true;
    }
  } catch (_) {
    longTaskSupported = false;
    longTaskObserver = null;
  }

  const worldSizeBefore = api && api.world && Number.isFinite(api.world.size) ? api.world.size : null;
  const version = api && api.version || null;
  const glInfo = (() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
      if (!gl) return null;
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      return ext ? {
        vendor: gl.getParameter(ext.UNMASKED_VENDOR_WEBGL),
        renderer: gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
      } : { renderer: "restricted by browser" };
    } catch (_) { return null; }
  })();

  const deltas = [];
  let previous = null;
  let warmupStart = null;
  let sampleStart = null;
  let rafId = 0;

  const finish = () => {
    window.cancelAnimationFrame(rafId);
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
    if (longTaskObserver) {
      try { longTaskObserver.takeRecords().forEach(entry => longTasks.push({
        startTimeMs: Number(entry.startTime.toFixed(2)),
        durationMs: Number(entry.duration.toFixed(2)),
        attribution: Array.isArray(entry.attribution)
          ? entry.attribution.slice(0, 4).map(item => ({
              name: item.name || null,
              entryType: item.entryType || null,
              containerType: item.containerType || null,
              containerName: item.containerName || null,
              containerId: item.containerId || null
            }))
          : []
      })); } catch (_) {}
      longTaskObserver.disconnect();
    }
    const sorted = deltas.slice().sort((a,b) => a-b);
    const percentile = (values, p) => values.length
      ? Number(values[Math.min(values.length - 1, Math.floor((values.length - 1) * p))].toFixed(2))
      : null;
    const sum = deltas.reduce((a,b) => a+b, 0);
    const taskDurations = longTasks.map(task => task.durationMs).sort((a,b) => a-b);
    const report = {
      schema: "kepler-reach-android-browser-performance-diagnostic/1",
      startedAt,
      finishedAt: new Date().toISOString(),
      label,
      durationSeconds: durationMs / 1000,
      warmupSeconds: warmupMs / 1000,
      runtimeVersion: version,
      target: location.origin + location.pathname,
      browser: {
        userAgent: navigator.userAgent,
        language: navigator.language,
        platform: navigator.platform || null,
        hardwareConcurrency: navigator.hardwareConcurrency || null,
        deviceMemoryGB: navigator.deviceMemory || null
      },
      display: {
        screen: screen.width + "x" + screen.height,
        viewport: innerWidth + "x" + innerHeight,
        devicePixelRatio,
        orientation: screen.orientation && screen.orientation.type || null
      },
      graphics: glInfo,
      sample: {
        frames: deltas.length,
        averageFps: sum ? Number((deltas.length * 1000 / sum).toFixed(2)) : null,
        frameTimeMs: {
          median: percentile(sorted, 0.5),
          p95: percentile(sorted, 0.95),
          p99: percentile(sorted, 0.99)
        },
        over16_7ms: deltas.filter(x => x > 16.7).length,
        over33_3ms: deltas.filter(x => x > 33.3).length,
        over50ms: deltas.filter(x => x > 50).length,
        over100ms: deltas.filter(x => x > 100).length
      },
      longTasks: {
        supported: longTaskSupported,
        count: longTasks.length,
        totalDurationMs: Number(longTasks.reduce((total, task) => total + task.durationMs, 0).toFixed(2)),
        maxDurationMs: taskDurations.length ? taskDurations[taskDurations.length - 1] : null,
        p95DurationMs: percentile(taskDurations, 0.95),
        entries: longTasks.slice(0, 100)
      },
      memory: performance.memory ? {
        usedJSHeapSize: performance.memory.usedJSHeapSize,
        totalJSHeapSize: performance.memory.totalJSHeapSize,
        jsHeapSizeLimit: performance.memory.jsHeapSizeLimit
      } : null,
      world: {
        entityCountBefore: worldSizeBefore,
        entityCountAfter: api && api.world && Number.isFinite(api.world.size) ? api.world.size : null
      },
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
