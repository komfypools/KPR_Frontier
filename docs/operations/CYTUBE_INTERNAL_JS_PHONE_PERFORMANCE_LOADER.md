# Temporary CyTube Internal JavaScript performance loader

This is the phone-performance capture path for the existing KEPLER REACH room.

## What it does

CyTube runs this Internal JavaScript before the room's External JavaScript game runtime. The loader therefore waits until `window.KeplerReach.world.size` is populated, then fetches the immutable, read-only phone probe from commit `351bb735ba8f692d4a4f9a7431b54702cf71b507` through jsDelivr. It checks every 250 ms for up to 60 seconds.

The probe asks for a sample label and records one 3-second warm-up plus a 30-second foreground animation-frame sample. It does not change the production External JavaScript URL, game code, world entities, or room settings.

## Install temporarily

1. Open the Kepler-Frontier room's **Internal JavaScript** editor.
2. Leave the **External JavaScript** field unchanged.
3. Replace the Internal JavaScript contents with the complete loader below and save.
4. Reload the room and allow channel JavaScript using CyTube's normal permission prompt.
5. Wait for the game world to appear. The loader will then ask for a sample label.
6. Keep the room tab in the foreground and the screen unlocked for the 33-second capture.
7. Copy the JSON report from the final prompt and paste it into the KEPLER REACH project conversation.

## Corrected loader to paste

```javascript
/* KEPLER REACH — temporary CyTube Internal JavaScript performance-probe loader.
 * Internal JS executes before the External JS game runtime in this room.
 * Wait for the populated runtime, then load the immutable read-only probe from jsDelivr.
 * CyTube's existing channel-JavaScript permission is the opt-in boundary.
 * Remove this snippet from Internal JavaScript when phone captures are complete.
 */
(() => {
  "use strict";
  const probeUrl = "https://cdn.jsdelivr.net/gh/komfypools/KPR_Frontier@351bb735ba8f692d4a4f9a7431b54702cf71b507/tools/spacetool/phone-performance-probe.js";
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
        alert("KEPLER REACH performance probe could not load from jsDelivr. Check the connection and reload the room.");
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

In Brave and Firefox, run these labels with the same in-game location and camera view:

- `collapsed-1`
- `collapsed-2`
- Expand SpaceTool, wait 10 seconds, then:
- `expanded-1`
- `expanded-2`

Keep the phone on the same network, battery saver off if practical, and avoid switching apps or interacting with the game during each sample. Repeat the four captures in the second browser.

## Remove after capture

After both browsers' reports have been collected, clear the temporary Internal JavaScript contents and save. Do not change the External JavaScript setting as part of this test.
