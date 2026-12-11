# Haven Public HTTPS Time Synchronization

## Current design (v0.6.162)

KEPLER REACH uses public HTTPS JSON time APIs directly from the browser. No project-owned server, Cloudflare Worker deployment, Linux host, NTP daemon, API key or GitHub Action is required.

Default providers, in priority order:

1. Primary: `https://utctime.app/api/now` — reads the `unix_ms` field.
2. Fallback: `https://worldtime.timezone.io/api/timezone/Etc/UTC` — reads the `unixtime` field (seconds, converted to milliseconds).

Both endpoints are requested over HTTPS. The client sends `Accept: application/json` and `cache: no-store`. If the primary request fails or returns an invalid payload, the fallback is tried immediately. If both fail, the last accepted sample continues to extrapolate using `performance.now()`; if no sample has ever been accepted, the existing local unsynchronized fallback remains active and the HUD must not label it SYNCED.

## Polling and clock behavior

- The first synchronization attempt happens automatically when the game script initializes.
- Default polling interval is five minutes.
- The client extrapolates between network samples with the browser monotonic clock, not repeated wall-clock reads.
- Samples older than ten minutes become STALE.
- The same internal authority identity is used across providers so a provider failover does not create an artificial authority-change event.
- A local monotonically increasing sequence is assigned to accepted provider samples.
- Round-trip time is measured with `performance.now()`; half the round-trip is reported as a rough uncertainty estimate.
- The permanent Haven epoch and 4:1 game-time rate remain unchanged.
- Haven completes one rotation every six real Earth hours; the civil-style clock divides it into 24 military-time hours.
- No API response is treated as an atomic-clock guarantee. These are ordinary public web APIs, adequate for casual game-world synchronization but dependent on third-party availability and clock quality.

## Diagnostics

Open the browser console:

```js
window.KeplerReach.physics.time.authorityClient.status();
window.KeplerReach.state().worldClock;
window.KeplerReach.state().worldCalendar;
```

Status includes provider order, last successful provider, fallback use, last provider errors, round-trip time, estimated uncertainty, sample age and SYNCED/STALE/UNSYNCED state.

To force a one-off synchronization:

```js
window.KeplerReach.physics.time.authorityClient.syncOnce();
```

To stop periodic requests for the current page session:

```js
window.KeplerReach.physics.time.authorityClient.stop();
```

## Provider limits and operational caveats

- UTCtime.app documents keyless browser CORS access, a 10-requests-per-second per-IP limit, and a 5,000-requests-per-IP-per-UTC-day limit. Five-minute polling is approximately 288 requests per day per active browser tab.
- Timezone.io documents a 60-requests-per-minute per-IP keyless limit and explicitly provides the service without an uptime guarantee. It is only contacted when the primary provider fails.
- These limits and service terms can change. The game uses low-frequency polling and has a provider list that can be replaced in a future release.
- A public API can fail, be blocked by a content filter, or return an inaccurate timestamp. The client reports failure and does not fabricate a successful sync.
- This is a casual shared game clock, not a high-precision scientific or financial time service.

## Legacy Worker

The previous `services/haven-time-authority/worker.mjs` and `wrangler.toml` are retained for historical/optional self-hosted use. v0.6.162 does not call them by default and does not require their deployment. The old `window.KEPLER_WORLD_TIME_AUTHORITY_URL` bootstrap setting is no longer required.

## Verification boundary

Automated tests use mocked fetch responses to verify parsing, primary/fallback selection, monotonic sample sequencing, timestamp-to-Haven conversion, stale-state reporting and malformed-response rejection. They do not prove third-party uptime or accuracy. Live endpoint checks and two-browser agreement must be recorded separately when network/browser testing is available.
