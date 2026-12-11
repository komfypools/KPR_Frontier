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
- HTTPS authority-client payload validation, UTC-to-world-time conversion and synchronization diagnostics.
- Daily schedule interval evaluation, overnight shifts, priority conflicts, calendar/season filters and next-transition calculations.
- Haven geographic coordinate convention, latitude/longitude round trips, great-circle distance, initial bearing, destination-point calculations, and public geography/navigation API presence.
- Standalone time-authority Worker response, CORS, no-store behavior and method/path validation.

Run locally with Node.js 22 or a compatible modern Node.js release:

```sh
npm test
```

The v0.6.160 static suite completed with **73 tests passed and 0 failed**: [GitHub Actions run 48717005393](https://github.com/komfypools/KPR_Frontier/actions/runs/48717005393).

## What this does not prove

A green workflow means static release verification and isolated deterministic/service-contract tests passed. It does **not** prove that the browser game starts, that Three.js objects render correctly, that collision and movement work, or that gameplay is visually acceptable.

The UTC Worker source is committed but **not deployed**. No live authority URL has been configured. Until the Worker (or another trusted HTTPS UTC provider) is deployed and connected, the game has no shared live time authority and retains its documented unsynchronized legacy astronomy fallback. The timestamp-derived astronomy path is implemented but has not been visually validated in a browser.

The fixed-step scheduler is a tested factory but is not yet wired into live movement, train, vehicle or collision updates. NPC, business, ecology, economy, inventory, ownership, train and ship systems do not yet perform persistent offline catch-up from the Haven calendar.

No large ship is required for automated verification. Integration tests should use small disposable fixtures and mock actors where possible, and must not add permanent world entities or mutate a live play session.

## Verification roadmap

1. **Static and deterministic tests:** release integrity, syntax, time math, world clock, calendar, astronomy, authority client, Worker contract, coordinate math and API/HUD source contracts.
2. **Deploy and connect time authority:** deploy the Worker, configure the endpoint, verify live samples, clock monotonicity and agreement between separate browsers/devices.
3. **Browser and visual astronomy acceptance:** start the actual client, verify timestamp-derived orbital transforms, player support-frame carry, axial tilt, sunlight, terminator, sunrise/sunset and seasonal lighting at repeatable viewpoints.
4. **Complete player-facing navigation:** add waypoint selection, terrain/obstruction-aware path checks, multi-leg route planning, route recalculation and travel-time estimates. v0.6.160 currently reports live destinations with direct world-space distance/bearing only.
5. **Spatial inspection and visual regression:** add building/rail/spaceport clearance reports, camera checkpoints, coordinate metadata, persistent map markers, view restoration and repeatable visual comparisons.
6. **Fixed-step simulation integration:** introduce the scheduler subsystem-by-subsystem with movement/collision/train regression fixtures and measured frame-time budgets.
7. **Persistent world progression:** connect NPC schedules, jobs, businesses, production, inventory, economy, ecology, railway and maritime systems to the permanent world calendar and bounded offline catch-up.

Every report must label checks as `PASS`, `FAIL`, `NOT RUN` or `BLOCKED`. Static checks must never be described as proof of live gameplay.

The Worker tests use mocked requests and inspect response contracts. The client tests use mocked fetch responses and monotonic samples. They do not deploy the Worker, verify a live endpoint, or establish browser-to-browser synchronization.


## v0.6.160 geography and HUD additions

The release now publishes `KeplerReach.geography` and `KeplerReach.navigation`, adds geographic coordinates to agent state, and displays a compact in-game Haven World Data panel. The panel reports synchronized calendar/time and solar data only when a trusted world-clock sample is fresh; otherwise it explicitly displays the unsynchronized state. It also reports live player latitude/longitude, terrain-relative altitude, landform, heading and the nearest curated destination.

The geographic convention is body-local and matches the existing terrain/landing-site generator: +Y is north, +X is the 0° longitude meridian, and +Z is east; longitude is east-positive. Surface distances use a great-circle calculation against the supplied body radius.

The navigation API currently exposes curated scene destinations and direct world-space distance/bearing observations. Terrain-following routes, obstacle clearance, waypoint persistence, route ETA and multi-client browser acceptance remain unfinished. The HUD is not evidence of a deployed shared time authority: the Worker still must be deployed and its HTTPS URL configured.


## v0.6.161 Haven clock correction

Haven completes one full axial rotation every **six real Earth hours**. The local civil-style Haven clock divides that rotation into **24 equal hours**, displayed in military time from 00:00 through 23:59. Therefore each Haven hour lasts 15 real minutes; 12:00 is the clock midpoint and 17:00 is a valid evening NPC shift time. The world-time rate remains 4 Haven clock-seconds per real second, while the astronomy model's day is 86,400 world seconds. One Haven year remains 360 Haven rotations (90 real Earth days). This correction supersedes the mistaken 90-minute rotation recorded in v0.6.160.
