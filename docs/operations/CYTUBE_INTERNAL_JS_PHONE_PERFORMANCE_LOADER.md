# KEPLER REACH browser performance source-attribution diagnostic

The first four-capture Android baseline and the follow-up Long Tasks comparison are recorded in [ANDROID_BROWSER_BASELINE_2026-12-16.md](../reports/performance/ANDROID_BROWSER_BASELINE_2026-12-16.md).

## Why this next probe

The accepted phone captures showed a repeatable long-frame tail, while confirmed SpaceTool expansion changed average FPS by only about 0.9%. The Long Tasks API detected 66–76 ms tasks but reported `unknown` attribution.

The next diagnostic adds the **Long Animation Frames (LoAF) API**. In supported Chromium browsers, LoAF can report the duration and blocking duration of long animation frames, render/style-layout timing, and script-level attribution such as source URL, function name, invoker and script duration. It is more useful for identifying whether game JavaScript, other page scripts, or rendering/layout work contributes to delayed frames. Attribution can still be absent for cross-origin frames, workers, extensions, or scripts whose source details are restricted. See the [Chrome Long Animation Frames documentation](https://developer.chrome.com/docs/web-platform/long-animation-frames).

The probe remains passive and read-only. It does not modify game state, world entities, room settings, or the production External JavaScript. The report schema is now `kepler-reach-android-browser-performance-diagnostic/2`.

## Install the updated temporary loader

1. Open the Kepler-Frontier room's **Internal JavaScript** editor.
2. Leave the **External JavaScript** field unchanged.
3. Replace the Internal JavaScript contents with the complete loader below and save.
4. Reload the room and accept CyTube's normal channel-JavaScript permission prompt.
5. Wait for the populated game world. The loader waits for `window.KeplerReach.world.size > 0`, then loads the immutable probe.
6. Keep the room tab foregrounded and the screen unlocked for about 33 seconds.
7. Copy the JSON from the final prompt and paste it into the KEPLER REACH project conversation.

## Loader to paste

```javascript
/* KEPLER REACH — temporary CyTube Internal JavaScript performance-diagnostic loader.
 * Internal JS executes before the External JS game runtime in this room.
 * Wait for the populated runtime, then load the immutable read-only diagnostic from jsDelivr.
 * CyTube's existing channel-JavaScript permission is the opt-in boundary.
 * Remove this snippet from Internal JavaScript when phone captures are complete.
 */
(() => {
  "use strict";
  const probeUrl = "https://cdn.jsdelivr.net/gh/komfypools/KPR_Frontier@a4c898a08a01562b016e4b4a85c7dca5c0f7a52f/tools/spacetool/phone-performance-diagnostic.js";
  if (window.__KR_PHONE_PERF_LOADER) return;
  window.__KR_PHONE_PERF_LOADER = true;

  let elapsedMs = 0;
  const waitMs = 250;
  const maxWaitMs = 60000;
  const timer = setInterval(() => {
    elapsedMs += waitMs;
    const api = window.KeplerReach;
    const worldReady = api && api.world && Number.isFinite(api.world.size) && api.world.size > 0;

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

## Capture sequence

Use the same browser, in-game location, camera view, network and display orientation. Do not switch apps, lock the screen, or interact during the sample.

1. `collapsed-profile-1`
2. `collapsed-profile-2`
3. Expand SpaceTool fully and visibly; wait 10 seconds.
4. `expanded-profile-1`
5. `expanded-profile-2`

The report records actual `runtimeVersion`, browser metadata, GPU renderer, RAF metrics, Long Tasks support/data, LoAF support/data and script attribution, heap endpoint, world entity count and page errors. If the browser does not support LoAF, the report says `supported: false`; that is not treated as zero LoAFs.

## Interpretation guardrails

- `durationMs` measures the full long animation frame; `blockingDurationMs` estimates the portion blocking input/high-priority work.
- Script attribution is reported for qualifying main-thread scripts, not as a complete stack trace. A missing script entry does not prove that JavaScript was uninvolved.
- A high render/style-layout portion points toward rendering work, but requires confirmation with a browser performance trace before changing code.
- Source URLs may be incomplete for cross-origin scripts without CORS-enabled loading.
- RAF/LoAF observations do not measure GPU utilization or guarantee a user-perceived input-latency result.

## Remove after capture

After the reports are collected, clear the temporary Internal JavaScript contents and save. Do not change the production External JavaScript setting as part of this test.
