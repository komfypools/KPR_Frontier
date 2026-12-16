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
