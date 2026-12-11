# KEPLER REACH verification

## What runs automatically

The `.github/workflows/verify-release.yml` workflow runs on pushes to `main`, pull requests targeting `main`, and manual dispatch.

The Node.js built-in test runner and JavaScript parser currently check:

- Canonical release path, filename, header, runtime version and historical release preservation.
- JavaScript syntax of the full browser script without executing browser/gameplay code.
- Pure world-time rate conversion and phase wrapping.
- World-clock authority identity, sequence validation, monotonic extrapolation, stale samples, regression rejection and reset.
- Agent-state clock and calendar diagnostics.
- Fixed-step scheduler step emission, bounded catch-up, backlog, dropped-time reporting and reset.
- Haven's 24-hour military clock, six-real-hour axial rotation, 360-day year, axial tilt, equinoxes, solstices, solar declination, daylight length, polar day/night and solar altitude.
- Fixed UTC-backed epoch, 4:1 time rate, Haven calendar rollover and seasons.
- Public HTTPS time-provider payload parsing, primary-to-fallback behavior, sequence continuity, UTC-to-world-time conversion and synchronization diagnostics.
- Daily schedule interval evaluation, overnight shifts, priority conflicts, calendar/season filters and next-transition calculations.
- Haven geographic coordinate convention, latitude/longitude round trips, great-circle distance, initial bearing, destination-point calculations, and public geography/navigation API presence.
- Legacy standalone Worker response contract, CORS, no-store behavior and method/path validation.

Run locally with Node.js 22 or a compatible modern Node.js release:

```sh
npm test
```

## v0.6.162 time synchronization design

The game now requests UTC directly from public HTTPS JSON services. Primary: `https://utctime.app/api/now` (`unix_ms`). Fallback: `https://worldtime.timezone.io/api/timezone/Etc/UTC` (`unixtime`, seconds). It synchronizes on startup, polls every five minutes, and extrapolates between samples using `performance.now()`. No project-owned server, Cloudflare Worker deployment, Linux time daemon, API key or scheduled GitHub Action is required.

If both providers fail, the last accepted sample is extrapolated until it becomes stale; with no accepted sample the game remains explicitly UNSYNCED and uses its documented local compatibility fallback. The legacy Worker remains in the repository but is not used by the default v0.6.162 client.

## What tests do not prove

A green workflow means static release verification and isolated deterministic/service-contract tests passed. It does **not** prove that the browser game starts, that Three.js objects render correctly, that collision and movement work, or that gameplay is visually acceptable. Mocked provider responses do not prove live provider uptime, accuracy, CORS behavior or two-browser synchronization.

The fixed-step scheduler is a tested factory but is not yet wired into live movement, train, vehicle or collision updates. NPC, business, ecology, economy, inventory, ownership, train and ship systems do not yet perform persistent offline catch-up from the Haven calendar.

No large ship is required for automated verification. Integration tests should use small disposable fixtures and mock actors where possible, and must not add permanent world entities or mutate a live play session.

## Verification roadmap

1. **Static and deterministic tests:** release integrity, syntax, time math, world clock, calendar, astronomy, public HTTPS provider client, coordinate math and API/HUD source contracts.
2. **Live time-provider acceptance:** verify both public endpoints from a real browser, record response/CORS behavior, confirm primary/fallback operation and compare two independent browser clients.
3. **Browser and visual astronomy acceptance:** verify timestamp-derived orbital transforms, player support-frame carry, axial tilt, sunlight, terminator, sunrise/sunset and seasonal lighting at repeatable viewpoints.
4. **Complete player-facing navigation:** add waypoint selection, terrain/obstruction-aware path checks, multi-leg route planning, route recalculation and travel-time estimates.
5. **Spatial inspection and visual regression:** add building/rail/spaceport clearance reports, camera checkpoints, coordinate metadata, persistent map markers, view restoration and repeatable visual comparisons.
6. **Fixed-step simulation integration:** introduce the scheduler subsystem-by-subsystem with movement/collision/train regression fixtures and measured frame-time budgets.
7. **Persistent world progression:** connect NPC schedules, jobs, businesses, production, inventory, economy, ecology, railway and maritime systems to the permanent world calendar and bounded offline catch-up.

Every report must label checks as `PASS`, `FAIL`, `NOT RUN` or `BLOCKED`. Static checks must never be described as proof of live gameplay.

## Canonical Haven clock

Haven completes one full axial rotation every **six real Earth hours**. The Haven clock divides that rotation into **24 equal Haven hours**, displayed in military time from 00:00 through 23:59. Each Haven hour lasts 15 real minutes; 12:00 is the clock midpoint and 17:00 is a valid evening NPC shift time. The world-time rate remains 4 Haven clock-seconds per real second, while the astronomy model's day is 86,400 world seconds. One Haven year remains 360 Haven rotations (90 real Earth days).
