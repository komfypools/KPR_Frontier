# Public HTTPS Haven Time Synchronization — v0.6.162

## Decision

Use public HTTPS time APIs directly from each game client. Do not operate a dedicated time server, deploy the old Cloudflare Worker, or add a scheduled GitHub Action to advance the clock.

## Providers

| Priority | Endpoint | Timestamp field | Notes |
|---|---|---|---|
| Primary | `https://utctime.app/api/now` | `unix_ms` | Keyless JSON; CORS-open; published 5,000 requests/IP/day limit |
| Fallback | `https://worldtime.timezone.io/api/timezone/Etc/UTC` | `unixtime` | Keyless JSON; CORS-enabled; published 60 requests/minute/IP limit; no uptime guarantee |

The game tries the primary first and uses the fallback only if the primary fails or returns an invalid payload. A provider switch retains one internal game authority identity and a monotonic local sample sequence.

## Runtime

- Automatic first request on game initialization.
- Five-minute polling interval.
- Monotonic extrapolation between requests using `performance.now()`.
- Ten-minute sample freshness window.
- Request cache disabled.
- No credentials or API keys.
- If both providers fail, retain/extrapolate the last accepted sample; report STALE after the freshness window. If no sample has ever been accepted, remain UNSYNCED rather than claiming synchronization.

## Haven clock model (unchanged)

- Full axial rotation: six real Earth hours.
- Civil-style Haven day: 24 equal hours, displayed 00:00–23:59.
- Each Haven hour: 15 real minutes.
- World-time rate: four Haven clock-seconds per real second.
- Year: 360 Haven days, or 90 real Earth days.
- NPC and business schedules use Haven military time.

## Diagnostics

```js
window.KeplerReach.physics.time.authorityClient.status();
window.KeplerReach.physics.time.authorityClient.syncOnce();
window.KeplerReach.state().worldClock;
window.KeplerReach.state().worldCalendar;
```

## Acceptance status

- Client integration and provider parsing: covered by mocked automated tests.
- Primary/fallback logic: covered by mocked automated tests.
- Live external API availability and CORS: NOT RUN in this environment.
- Two-browser synchronization: NOT RUN.
- Third-party service accuracy/uptime: not guaranteed by this project.

The old Worker files remain for historical or optional self-hosted use only. They are not part of the default release path.
