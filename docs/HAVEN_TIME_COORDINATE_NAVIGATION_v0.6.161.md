# Haven Time, Coordinates and Navigation Milestone — v0.6.161

## Design decisions locked

- One complete Haven axial rotation takes six real Earth hours.
- Haven's clock divides each rotation into 24 equal Haven hours, displayed in military time (00:00–23:59).
- Each Haven clock hour lasts 15 real minutes; 12:00 is the clock midpoint and 17:00 is a valid evening schedule time.
- The world clock advances at 4 Haven clock-seconds per real second; one full rotation is 86,400 world seconds.
- A 360-day Haven year lasts 90 real Earth days.
- Haven's year remains 360 Haven days, divided into four 90-day seasons.
- Axial tilt remains 23.44 degrees.
- Geographic coordinates are body-local and follow the terrain generator's existing axes: +Y north, +X at 0° latitude/0° longitude, +Z east. Latitude is geocentric; longitude is east-positive in [-180°, 180°).
- Surface altitude is measured from the deterministic terrain profile, not from the rendered mesh.

## Implemented in v0.6.160

- Pure geographic conversion functions: latitude/longitude to radial direction and back.
- Great-circle surface distance, initial bearing and destination-point calculations.
- Public KeplerReach.geography API: describe(), at({body, position}), current(), and deterministic model.
- Public KeplerReach.navigation observations: current() returns live geographic position and local compass heading; destinations() returns curated scene destinations with direct distance/bearing and body coordinates where applicable; to(destinationId) resolves a known destination and returns direct world-space distance/bearing.
- Agent state now includes live geography data.
- In-game Haven World Data panel reports synchronized Haven calendar/time, solar altitude, local sunrise/sunset, daylight duration scaled to Haven's six-hour day, player coordinates, terrain-relative altitude, landform, body-relative compass heading and nearest curated destination. It distinguishes an unconfigured authority from an expired sample.
- The unsynchronized local astronomy fallback now uses a six-real-hour Haven rotation, 360-day year, 30-day Luna orbit and 2-day Last Stop orbit periods. It remains local-only and is not a substitute for the shared authority.
- Automated tests cover the coordinate convention, representative coordinate round trips, great-circle distance, bearing, destination calculation, local Haven sunrise/sunset, polar day/night, canonical fallback periods, stale calendar suppression, invalid input handling and public API/HUD presence.
- GitHub Actions static verification: 74 tests passed, 0 failed in run 48720185695. This is not browser or multiplayer acceptance. This is not browser or multiplayer acceptance.

## Not yet complete — do not represent as complete

### Shared permanent time

- The time-authority Worker source exists, but it is not deployed.
- No live HTTPS endpoint is configured in the game host.
- Browser-to-browser agreement and reconnect/recovery have not been verified against a deployed authority.
- The current legacy unsynchronized astronomy fallback is transitional and is not a substitute for persistent shared time.

### Player navigation

- The current destination list is a set of curated scene markers.
- Current distance/bearing is a direct world-space observation, not a navigable route.
- No terrain-following route planner, obstruction/clearance-tested route, waypoint save/restore, multi-leg route, travel-time estimate or route recalculation exists yet.
- The UI panel currently identifies the nearest curated destination; interactive map/compass/waypoint controls remain to be built.

### Spatial inspection

- A full spatial survey/inspection interface is not yet implemented.
- No settlement-wide building/rail/spaceport clearance audit is yet wired into a reusable acceptance report.
- Camera bookmarks, repeatable viewpoints and visual regression checks remain future work.

### Verification

- Node-based deterministic tests cover pure coordinate math and source/API contracts.
- They do not validate rendered Three.js positions, actual player orientation, HUD legibility across screen sizes, live world-clock synchronization, multiplayer agreement or route safety.
- Browser visual/gameplay acceptance is NOT RUN until an actual browser session is tested.
- Time-authority deployment is BLOCKED until a deployment target and endpoint are configured.

## Completion gate

This milestone is complete only when all of the following are demonstrated:

1. A deployed authority advances one canonical Haven timeline continuously, independent of active clients.
2. Two independent browser clients converge on the same calendar, solar state and celestial transforms, including reconnect and stale-sample behavior.
3. Coordinates are verified against known landmarks and terrain samples across Haven and Luna, including pole and antimeridian cases.
4. Player HUD and developer inspection views show live, correctly labeled data without confusing world-space and body-local coordinates.
5. Navigation supports saved waypoints and terrain/obstruction-aware routes with repeatable distance, bearing and ETA checks.
6. Spatial diagnostics detect the known railway/spaceport and settlement/rail corridor conflicts and report measurable clearances.
7. Automated tests pass and browser acceptance evidence is recorded separately.

Only after this gate should we treat the time/coordinate/navigation/inspection tools as complete and move the primary workstream to the Haven town/building/railway rebuild.


## v0.6.161 clock correction

The v0.6.160 implementation mistakenly treated six conventional 3,600-second hours as the entire Haven day and, at 4× world-time rate, produced a 90-minute real rotation. The corrected model treats the day as 24 Haven hours: 86,400 world seconds per rotation at 4× rate, which equals six real Earth hours. The calendar's existing hour/minute/second fields now naturally produce 00:00–23:59. Schedules continue to use seconds from Haven midnight, so a 17:00 shift begins at world-second offset 61,200 within the day. The local unsynchronized frame fallback uses real-time periods: 21,600 seconds per rotation, 7,776,000 seconds per year, 648,000 seconds per Luna orbit and 43,200 seconds per Last Stop orbit.
