# Android phone performance capture (Brave + Firefox)

This is a **read-only, in-page measurement** for the existing KEPLER REACH CyTube room. It does not log in, read credentials, change room settings, inject a new game build, or modify world entities. It measures the runtime already loaded in the tab. The report includes the runtime version so results from an unexpected/stale build can be rejected.

## One-time setup in each browser

1. Open the Kepler-Frontier room in Brave or Firefox and let the world finish loading.
2. Add a bookmark named `KR Phone Perf`.
3. Edit that bookmark's URL/location to the bookmarklet below (paste the entire line as the URL, not as the bookmark name).
4. Save it. If the browser strips the `javascript:` part, edit the bookmark again and restore it.

**Bookmarklet (immutable probe revision):**

```javascript
javascript:(()=>{const s=document.createElement('script');s.src='https://raw.githubusercontent.com/komfypools/KPR_Frontier/351bb735ba8f692d4a4f9a7431b54702cf71b507/tools/spacetool/phone-performance-probe.js';document.documentElement.appendChild(s)})()
```

To run it, return to the room tab, tap the address bar, type `KR Phone Perf`, and select the saved bookmark (or open Bookmarks and tap it). The browser may show a confirmation before running the bookmarklet.

## Capture procedure

For each browser:

1. Keep the phone on the same network, with battery saver off if practical. Close unrelated heavy tabs/apps. Keep the room in the foreground; do not lock the screen or switch apps during a sample.
2. Wait until the scene has settled. Run the bookmarklet with label `collapsed-1`. Keep the Surveyor collapsed for the full sample.
3. Copy the JSON from the final prompt and paste it into the ChatGPT project conversation.
4. Repeat as `collapsed-2`.
5. Expand the Surveyor, wait about 10 seconds for the UI to settle, then capture `expanded-1` and `expanded-2` the same way.
6. Repeat the same four captures in the other browser. Keep the same room location/camera view and avoid interacting with the world during each 33-second capture.

Each run warms up for 3 seconds and records 30 seconds of animation-frame timing. The report includes average FPS, median/p95/p99 frame interval, slow-frame counts, browser/device/display metadata, available graphics information, JavaScript heap data where exposed, runtime version, world entity counts, and page errors.

## Interpretation and safeguards

- Do not compare Brave and Firefox as if they were identical rendering engines; compare each browser's collapsed-versus-expanded change first, then compare cross-browser patterns.
- Keep phone temperature and battery state reasonably consistent. Thermal throttling, background activity, power saving, screen refresh rate, and browser scheduling can affect results.
- A 60 Hz screen generally cannot display more than 60 distinct frames per second; a 90/120 Hz screen may have a higher ceiling. The probe measures requestAnimationFrame cadence, not GPU frame presentation directly.
- If the page is backgrounded, the screen locks, or a browser throttles animation frames, discard that sample and repeat.
- If the runtime version is missing or unexpected, or entity counts change between before/after, stop and send the report rather than interpreting it as a clean result.
- Firefox may intentionally hide GPU renderer and JavaScript heap details. Missing fields are expected and are not a failure.
- These are real-device browser measurements, not a full CPU/GPU profiler. They supplement—not replace—desktop profiling and the CI acceptance suite.
