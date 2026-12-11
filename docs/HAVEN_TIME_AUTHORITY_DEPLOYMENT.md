# Haven World-Time Authority Deployment

## Purpose

KEPLER REACH now has a fixed world epoch, a deterministic 4:1 game-time rate, a 24-hour Haven clock with a six-real-hour axial rotation, timestamp-derived orbital/seasonal calculations and a browser client that can consume a trusted UTC timestamp.

The game repository does not host a server. This small Cloudflare Worker must be separately deployed as the UTC timestamp endpoint before the game has shared live time. Until then the game remains unsynchronized and the local animation is only a compatibility fallback. It does not store player data, game state or credentials.

## Deploy the Worker

Requirements: a Cloudflare account and Node.js/npm on the machine used for deployment.

From a terminal:

```sh
cd services/haven-time-authority
npx wrangler@latest login
npx wrangler@latest deploy
```

Wrangler prints a deployment URL similar to:

```text
https://haven-world-time-authority.<your-account>.workers.dev
```

The game endpoint is the URL plus `/time`:

```text
https://haven-world-time-authority.<your-account>.workers.dev/time
```

The Worker:
- Accepts read-only `GET /time` and browser CORS preflight.
- Returns `schema`, stable `authorityId`, `sequence` and server-generated `unixTimeMs`.
- Uses server-side `Date.now()`; it never reads a player's device clock.
- Sends `Cache-Control: no-store` so intermediaries should not reuse old samples.
- Has no authentication because it exposes only the current public UTC timestamp.

## Connect the game

Before the KEPLER REACH script loads, set:

```js
window.KEPLER_WORLD_TIME_AUTHORITY_URL =
  "https://haven-world-time-authority.<your-account>.workers.dev/time";
```

The game detects this setting and starts the client automatically.

Alternatively, after the game has loaded, start it from the browser console or the host page's integration code:

```js
window.KeplerReach.physics.time.authorityClient.start({
  endpoint: "https://haven-world-time-authority.<your-account>.workers.dev/time"
});
```

Useful diagnostics:

```js
window.KeplerReach.physics.time.authorityClient.status();
window.KeplerReach.state().worldClock;
window.KeplerReach.state().worldCalendar;
```

Stop polling without clearing the last accepted sample:

```js
window.KeplerReach.physics.time.authorityClient.stop();
```

## Synchronization behavior

- First request happens immediately.
- Default polling interval is five minutes.
- A sample remains fresh for up to ten minutes.
- Request round-trip time is measured with `performance.now()`; the midpoint is used as the monotonic receive reference and half the round-trip is reported as uncertainty.
- UTC Unix milliseconds are converted through the repository's fixed epoch and 4:1 rate. No client timezone or daylight-saving logic participates.
- Between samples, the game extrapolates with monotonic elapsed time.
- Small sample jitter is clamped so the world clock cannot move backward. Large regressions, duplicate sequences and old samples are rejected.
- If the authority becomes stale, timestamp-derived celestial transforms freeze. They do not silently revert to each client's frame clock.
- If no authority has ever synchronized, the legacy local animation remains as a temporary compatibility fallback. Multi-client agreement is not guaranteed until the authority is connected.

## Operational notes

This Worker is a small clock endpoint, not a full authoritative game server. It does not synchronize NPC state, inventory, ownership, trains, ships, transactions or player positions. Those systems still need their own shared-state and persistence design.

For a production-scale world, monitor the Worker and consider a dedicated time service or a more resilient provider strategy. The game client is endpoint-configurable so the time source can be replaced without changing the calendar or astronomy mathematics.

## Two-client acceptance

After deployment, load the game in two independent browser sessions with the same configured HTTPS endpoint. In both consoles run:

```js
window.KeplerReach.physics.time.authorityClient.status();
window.KeplerReach.state().worldClock;
window.KeplerReach.state().worldCalendar;
```

Both clients should report a fresh SYNCED clock and matching calendar values. Reload one client and confirm it converges again. Let one client miss the ten-minute freshness window and confirm the status becomes STALE and the shared celestial transforms freeze instead of falling back to its local frame clock. Record this as browser acceptance evidence; the automated mocks do not substitute for it.

## Verification

The Worker is covered by `tests/time-authority-worker.test.cjs`. The browser client is covered by `tests/world-time-authority-client.test.cjs`. These tests validate contracts with mocked fetch responses; they do not deploy the Worker or prove live network availability.


## Canonical Haven periods

The synchronized design is 86,400 Haven clock-seconds per rotation (24 equal Haven hours) at four game clock-seconds per real second. That equals one full Haven rotation every 21,600 real seconds (six real Earth hours). Each Haven hour lasts 15 real minutes; NPC schedules use military time (for example, 17:00). The year remains 360 Haven days and therefore lasts 90 real Earth days. The local fallback uses the same physical periods but remains client-local and is not authoritative or multiplayer-safe.
