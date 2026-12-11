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
- Haven's six-hour day, 360-day year, axial tilt, equinoxes, solstices, solar declination, daylight length, polar day/night and solar altitude.
- Fixed UTC-backed epoch, 4:1 time rate, Haven calendar rollover and seasons.
- HTTPS authority-client payload validation, UTC-to-world-time conversion and synchronization diagnostics.
- Daily schedule interval evaluation, overnight shifts, priority conflicts, calendar/season filters and next-transition calculations.
- Standalone time-authority Worker response, CORS, no-store behavior and method/path validation.

Run locally with Node.js 22 or a compatible modern Node.js release:

```sh
npm test
```

The latest recorded verification for v0.6.158 completed with **53 tests passed and 0 failed**:
[GitHub Actions run 48709181590](https://github.com/komfypools/KPR_Frontier/actions/runs/48709181590).

## What this does not prove

A green workflow means static release verification and isolated deterministic/service-contract tests passed. It does **not** prove that the browser game starts, that Three.js objects render correctly, that collision and movement work, or that gameplay is visually acceptable.

The UTC Worker source is committed but **not deployed**. No live authority URL has been configured. Until the Worker (or another trusted HTTPS UTC provider) is deployed and connected, the game has no shared live time authority and retains its documented unsynchronized legacy astronomy fallback. The timestamp-derived astronomy path is implemented but has not been visually validated in a browser.

The fixed-step scheduler is a tested factory but is not yet wired into live movement, train, vehicle or collision updates. NPC, business, ecology, economy, inventory, ownership, train and ship systems do not yet perform persistent offline catch-up from the Haven calendar.

No large ship is required for automated verification. Integration tests should use small disposable fixtures and mock actors where possible, and must not add permanent world entities or mutate a live play session.

## Verification roadmap

1. **Static and deterministic tests (implemented):** release integrity, syntax, time math, world clock, calendar, astronomy, authority client, Worker contract and fixed-step scheduler factory.
2. **Deploy and connect time authority:** deploy the Worker, configure the endpoint, verify live samples, clock monotonicity and agreement between separate browsers/devices.
3. **Browser and visual astronomy acceptance:** start the actual client, verify timestamp-derived orbital transforms, player support-frame carry, axial tilt, sunlight, terminator, sunrise/sunset and seasonal lighting at repeatable viewpoints.
4. **Fixed-step simulation integration:** introduce the scheduler subsystem-by-subsystem with movement/collision/train regression fixtures and measured frame-time budgets.
5. **Persistent world progression:** connect NPC schedules, jobs, businesses, production, inventory, economy, ecology, railway and maritime systems to the permanent world calendar and bounded offline catch-up.
6. **Spatial observation and visual regression:** camera checkpoint capture, coordinate metadata, persistent map markers, view restoration and repeatable image comparisons.

Every report must label checks as `PASS`, `FAIL`, `NOT RUN` or `BLOCKED`. Static checks must never be described as proof of live gameplay.

The Worker tests use mocked requests and inspect response contracts. The client tests use mocked fetch responses and monotonic samples. They do not deploy the Worker, verify a live endpoint, or establish browser-to-browser synchronization.
