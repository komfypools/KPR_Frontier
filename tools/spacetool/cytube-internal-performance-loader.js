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
