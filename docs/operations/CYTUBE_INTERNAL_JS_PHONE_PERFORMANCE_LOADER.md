# Temporary CyTube Internal JavaScript performance loader

This is the phone-performance capture path for the existing KEPLER REACH room.

## What it does

When CyTube's existing channel-JavaScript permission is granted, this small loader fetches the immutable, read-only phone probe from commit `351bb735ba8f692d4a4f9a7431b54702cf71b507`. The probe asks for a sample label and records one 3-second warm-up plus a 30-second foreground animation-frame sample.

It does not change the production External JavaScript URL, game code, world entities, or room settings. The probe does not begin until the channel's JavaScript permission has been granted by the viewer.

## Install temporarily

1. Open the Kepler-Frontier room's **Internal JavaScript** editor.
2. Leave the **External JavaScript** field unchanged.
3. Replace the Internal JavaScript contents with the complete loader below and save.
4. Reload the room. If CyTube asks to allow channel JavaScript, use its normal permission prompt.
5. The probe will ask for a sample label. Keep the room tab in the foreground and the screen unlocked for the 33-second capture.
6. Copy the JSON report from the final prompt and paste it into the KEPLER REACH project conversation.

## Loader to paste

```javascript
/* KEPLER REACH — temporary CyTube Internal JavaScript performance-probe loader.
 * CyTube's existing channel-JavaScript permission is the opt-in boundary.
 * Loads one immutable, read-only probe revision; does not touch the game or room settings.
 * Remove this snippet from Internal JavaScript when phone captures are complete.
 */
(() => {
  "use strict";
  const probeUrl = "https://raw.githubusercontent.com/komfypools/KPR_Frontier/351bb735ba8f692d4a4f9a7431b54702cf71b507/tools/spacetool/phone-performance-probe.js";
  if (window.__KR_PHONE_PERF_LOADER) return;
  window.__KR_PHONE_PERF_LOADER = true;

  const script = document.createElement("script");
  script.src = probeUrl;
  script.async = true;
  script.onerror = () => {
    window.__KR_PHONE_PERF_LOADER = false;
    alert("KEPLER REACH performance probe could not load. Check the connection and reload the room.");
  };
  (document.head || document.documentElement).appendChild(script);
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
