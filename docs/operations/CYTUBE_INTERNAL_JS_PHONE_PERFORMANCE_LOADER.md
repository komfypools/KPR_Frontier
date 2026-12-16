# Temporary CyTube Internal JavaScript performance diagnostic loader

This is the next phone-performance capture path for the existing KEPLER REACH room. The initial four-capture baseline is recorded in [ANDROID_BROWSER_BASELINE_2026-12-16.md](../reports/performance/ANDROID_BROWSER_BASELINE_2026-12-16.md).

## What changed

The first probe measured animation-frame cadence, browser/device metadata, heap endpoint values, world entity count and page errors. Four real-device captures showed repeatable p99 frame intervals near 66.7 ms, while collapsed and expanded SpaceTool averages were effectively identical (48.055 vs 47.990 FPS).

The next probe adds passive **Long Tasks API** observation, when supported by the browser. It reports support status, count, total duration, maximum duration, p95 task duration, and up to 100 task entries with timing and browser-provided attribution metadata. If unsupported, it reports `supported: false` rather than presenting a misleading zero-task result.

It continues to collect the RAF metrics and does not modify the game, world, or room settings. Long Tasks data can help distinguish main-thread blocking from other causes of missed frames, but it is not a CPU/GPU profiler and browser attribution may be limited.

## Install temporarily

1. Open the Kepler-Frontier room's **Internal JavaScript** editor.
2. Leave the **External JavaScript** field unchanged.
3. Replace the Internal JavaScript contents with the complete loader below and save.
4. Reload the room and allow channel JavaScript using CyTube's normal permission prompt.
5. Wait for the game world to appear. The loader waits for `window.KeplerReach.world.size > 0`, then loads the immutable diagnostic from jsDelivr.
6. Keep the room tab in the foreground and the screen unlocked for the 33-second capture.
7. Copy the JSON report from the final prompt and paste it into the KEPLER REACH project conversation.

## Corrected loader to paste

```javascript
/* KEPLER REACH — temporary CyTube Internal JavaScript performance-diagnostic loader.
 * Internal JS executes before the External JS game runtime in this room.
 * Wait for the populated runtime, then load the immutable read-only diagnostic from jsDelivr.
 * CyTube's existing channel-JavaScript permission is the opt-in boundary.
 * Remove this snippet from Internal JavaScript when phone captures are complete.
 */
(() => {
  "use strict";
  const probeUrl = "https://cdn.jsdelivr.net/gh/komfypools/KPR_Frontier@b95f0dce9d38bbd91224da4d1788ab347e796ffe/tools/spacetool/phone-performance-diagnostic.js";
  if (window.__KR_PHONE_PERF_LOADER) return;
  window.__KR_PHONE_PERF_LOADER = true;

  let elapsedMs = 0;
  const waitMs = 250;
  const maxWaitMs = 60000;
  const timer = setInterval(() => {
    elapsedMs += waitMs;
    const api = window.KeplerReach;
    const worldReady =
      api &&
      api.world &&
      Number.isFinite(api.world.size) &&
      api.world.size > 0;

    if (worldReady) {
      clearInterval(timer);
      const script = document.createElement("script");
      script.src = probeUrl;
      script.async = true;
      script.onerror = () => {
        window.__KR_PHONE_PERF_LOADER = false;
        alert("KEPLER REACH performance diagnostic could not load from jsDelivr. Check the connection and reload the room.");
      };
      (document.head || document.documentElement).appendChild(script);
      return;
    }

    if (elapsedMs >= maxWaitMs) {
      clearInterval(timer);
      window.__KR_PHONE_PERF_LOADER = false;
      alert("KEPLER REACH is still initializing. Reload the room and try again after the game world appears.");
    }
  }, waitMs);
})();
```

## Diagnostic capture sequence

Use the same browser, in-game location, camera view, network and display orientation as the initial baseline. Keep the tab foregrounded and avoid interaction during each capture.

- `collapsed-diagnostic-1`
- `collapsed-diagnostic-2`
- Expand SpaceTool, wait 10 seconds:
- `expanded-diagnostic-1`
- `expanded-diagnostic-2`

Repeat the sequence in the second browser (Brave and Firefox, if both are available). Firefox may not expose the Long Tasks API or JS heap metrics; the report explicitly records API support.

## Remove after capture

After diagnostic reports are collected, clear the temporary Internal JavaScript contents and save. Do not change the External JavaScript setting as part of this test.
