# Haven Navigation and Spatial Developer Tool — v0.6.165

## Visibility fix

The WORLD DATA toggle is explicitly ordered immediately after the explorer selector in the leading portion of the existing horizontally scrolling top action row. This prevents it from being appended after later contextual controls where it could sit outside the visible scroll viewport. It remains present while the panel is collapsed.

The diagnostic panel remains a separate overlay below the top controls and starts closed.

## Included developer tools

- Haven clock, calendar, local solar state, coordinates and location readout.
- Browser-local waypoint saving and listing.
- Same-body, terrain-sampled route checks with CLEAR, BLOCKED and UNVERIFIED outcomes.
- Read-only spatial audit of registered world entities, colliders and walkable surfaces.
- Railway/spaceport and settlement/railway broad-phase AABB comparisons.
- Copy JSON for the latest spatial report where clipboard access is permitted.

## Limitations

The spatial audit cannot inspect unregistered scene objects and AABB comparisons are broad-phase only. Route checks are not turn-by-turn navigation, do not search alternate routes, do not move the player and do not provide validated ETAs. Manual browser verification is still required for visual placement and actual scene coverage.

## Verification

The automated release suite includes an assertion that the WORLD DATA toggle is ordered at the leading edge of the top action row, alongside the existing navigation and spatial tests.
