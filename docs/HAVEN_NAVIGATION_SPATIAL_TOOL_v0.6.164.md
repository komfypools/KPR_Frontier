# Haven Navigation and Spatial Developer Tool — v0.6.164

## Purpose

This is a developer-facing inspection instrument for building and validating Haven. It is not required for ordinary gameplay and does not steer or move the player. Its collapsed control is placed in the existing responsive top action bar alongside HOME, LANDING ASSIST and the character selector. The panel starts collapsed; opening it displays the diagnostic surface below the top bar.

## Included

- Live Haven calendar, local solar state, body coordinates, altitude, landform, heading and nearest curated destination.
- Browser-local waypoints. They persist in the current browser profile only; they are not account- or device-synchronized.
- Terrain-sampled surface route checks with CLEAR, BLOCKED and UNVERIFIED outcomes.
- Route checks reject cross-body paths and do not claim a travel-time estimate.
- A read-only spatial audit that reports registered world-object counts and broad-phase AABB comparisons for railway/spaceport and settlement/railway groups.
- Copy JSON for the latest spatial audit when the browser grants clipboard access.

## How the developer instrument is used

1. Load the v0.6.164 release in the game.
2. Leave WORLD DATA collapsed during ordinary play. Its control shares the top action bar with the other top-level buttons.
3. Open WORLD DATA only when inspecting the world.
4. Use RUN SPATIAL AUDIT to capture the current registered-scene survey. The report shows category counts, pairwise comparison counts, overlaps and minimum measured AABB clearance.
5. Use CHECK ROUTE only to test a surface path from the current player position to a selected same-body destination or saved waypoint.
6. Save waypoints to mark repeatable inspection locations.

## Interpretation and limitations

- Spatial coverage is intentionally reported as incomplete. Only active registered world entities, registered solid colliders and registered walkable surfaces are considered. Unregistered scene objects are invisible to this survey.
- AABB comparisons are broad-phase measurements. Rotated structures and complex meshes require oriented-box or mesh-level checks before a clearance can be accepted.
- A route marked CLEAR means only that the sampled terrain and registered collider checks found no blocker. It is not turn-by-turn navigation, a guarantee of physical traversability, or an alternate-route search.
- BLOCKED means a sampled slope, non-land surface or registered collider blocks the tested path. UNVERIFIED means required terrain or collider coverage is unavailable.
- Cross-body routes are not supported. No route line, auto-walk, steering or ETA is implemented.
- Browser-local waypoint storage is not shared between browsers or devices.
- The audit is read-only and does not modify world geometry.

## Verification status

The automated Node test suite checks the coordinate/navigation model, waypoint persistence, route outcomes, AABB comparison, runtime API presence, and the collapsed top-action-bar integration. Passing automated tests do not replace a live browser survey. Manual in-game checks of layout, spatial coverage and route behavior must be recorded separately.
