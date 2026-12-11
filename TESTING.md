# KEPLER REACH verification

## What runs automatically

The `.github/workflows/verify-release.yml` workflow runs on pushes to `main`, pull requests targeting `main`, and manual dispatch.

The Node.js built-in test runner and JavaScript parser currently check:

- The current release exists at the canonical versioned path.
- The filename, release header and runtime version metadata agree.
- The current release parses as JavaScript. The full browser script is parsed but **not executed**.
- The previous release remains present.
- New versioned release filenames follow the repository naming convention.
- Pure world-time calculations: rational time-rate conversion, phase wrapping and day fractions.
- World-clock sample handling: authority identity, monotonic sequence, extrapolation, stale-sample status and reset behavior.
- Agent-state diagnostics distinguish world-clock state from legacy page-relative uptime.
- Fixed-step scheduler behavior: complete steps, per-frame work limits, backlog retention, dropped-time reporting and reset.

Run locally with Node.js 22 or a compatible modern Node.js release:

```sh
npm test
```

The latest recorded run for v0.6.155 completed with **25 tests passed and 0 failed**:
[GitHub Actions run 48707521171](https://github.com/komfypools/KPR_Frontier/actions/runs/48707521171).

## What this does not prove

A green workflow means the static and isolated pure-function tests passed. It does **not** prove that the browser game starts, that Three.js objects render correctly, that collision and movement work, or that gameplay is visually acceptable.

The world-clock service has no connected authoritative network/time provider yet. The fixed-step scheduler is not yet wired into live movement, train or collision updates. Astronomy remains frame-driven. There has been no live multi-client clock test, browser smoke test, seasonal lighting validation or visual gameplay acceptance test.

No large ship is required for automated verification. Integration tests should use small disposable fixtures and mock actors where possible, and must not add permanent world entities or mutate a live play session.

## Verification roadmap

1. **Static and pure-function verification (implemented):** release integrity, syntax, world-time math, world-clock sample service, agent-state clock diagnostics, fixed-step scheduler factory, timestamp-derived Haven astronomy/seasonal calculations and fixed-epoch calendar progression, HTTPS authority-client validation, monotonic resynchronization and the standalone time-authority Worker contract.
2. **Service integration tests:** world registry, coordinate transforms, terrain support, walkable surfaces, train movement, bridge interlocks, docking clearances and schedule boundaries.
3. **Clock/astronomy integration:** connect a trusted time authority, remove the unsynchronized local astronomy fallback after provider validation, and test offline catch-up.
4. **Browser smoke tests:** start the actual client in a controlled browser host and verify initialization, scene creation and clean teardown.
5. **Visual/gameplay acceptance:** capture repeatable camera viewpoints and inspect town layout, building entrances/interiors, dock landing surfaces, railway clearance, navigation, day/night and seasonal lighting.

Every report must label checks as `PASS`, `FAIL`, `NOT RUN` or `BLOCKED`. Static checks must never be described as proof of live gameplay.


The time-authority Worker tests use mocked requests and inspect response contracts. The client tests use mocked fetch responses and monotonic samples. They do not deploy the Worker, verify a live endpoint, or establish browser-to-browser synchronization. Those remain deployment and runtime acceptance checks.
