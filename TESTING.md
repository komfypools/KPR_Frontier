# KEPLER REACH verification

## What runs automatically

The `.github/workflows/verify-release.yml` workflow runs on pushes to `main`, pull requests targeting `main`, and manual dispatch.

The first verification layer uses Node.js' built-in test runner and JavaScript parser. It checks:

- The current release exists at the canonical versioned path.
- The filename, release header, and runtime version metadata agree.
- The current release parses as JavaScript. The script is parsed but **not executed**.
- The previous release remains present.
- New versioned release filenames follow the repository naming convention.

Run locally with Node.js 22 or a compatible modern Node.js release:

```sh
npm test
```

## What this does not prove

A green workflow currently means **static verification passed**. It does not prove that the browser game starts, that Three.js objects render correctly, that collision and movement work, or that gameplay is visually acceptable.

No large ship is required for this verification layer. Future tests should use small deterministic fixtures and mock actors where possible, and should exercise existing services without adding permanent world entities or mutating a live play session.

## Verification roadmap

1. **Static verification (implemented):** syntax, release naming, version metadata, historical release preservation.
2. **Pure unit tests:** extract or expose small deterministic calculations and test them without a browser or Three.js scene.
3. **Service integration tests:** use disposable fixtures for world registration, terrain support, walkable surfaces, train movement, bridge interlocks, and docking clearances.
4. **Browser smoke tests:** start the actual client in a controlled browser host and verify initialization, scene creation, and clean teardown.
5. **Visual/gameplay acceptance:** capture repeatable camera viewpoints and inspect town layout, building entrances/interiors, dock landing surfaces, railway clearance, and navigation.

Every report must label checks as `PASS`, `FAIL`, `NOT RUN`, or `BLOCKED`. Static checks must never be described as proof of live gameplay.
