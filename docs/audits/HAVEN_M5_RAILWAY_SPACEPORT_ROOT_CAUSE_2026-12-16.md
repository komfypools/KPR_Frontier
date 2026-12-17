# M5 Spatial Investigation — Railway / L'Astrolabe Overlap

**Date:** 2026-12-16  
**Runtime examined:** KEPLER REACH v0.6.197  
**Scope:** Source-level root-cause classification; not a mesh-level clearance certification.

## Observed live finding

The latest live SpaceTool observation supplied to this project reported 1,811 inspected entities and 107 errors. All 107 were classified as railway–spaceport overlap findings; the closest reported pair was \`support:haven-water-bridge-deck-74\` and \`l-astrolabe\`. Coverage was incomplete and the audit used an AABB broad phase.

These are 107 reported pairs/findings, not 107 independently confirmed physical penetrations.

## Source facts confirmed in v0.6.197

1. \`HavenNavigationSpatialModel.analyzeSpatialInventory()\` groups entries into railway, spaceport and settlement categories, then compares logical representatives using \`compareBounds()\`.
2. \`compareBounds()\` tests axis-aligned min/max bounds only. Each overlap finding carries the caveat: “AABB broad phase; confirm with oriented/mesh-level geometry.”
3. \`createHavenMaritimeInfrastructure()\` places L'Astrolabe at latitude \`0.02\` radians and longitude \`1.75\` radians. Its deck is 76 m by 56 m.
4. Haven's equatorial railway builds water-bridge spans from samples at latitude 0. Bridge deck modules use the railway frame at a 0.13 m height offset; land rails flank the equator by half the track gauge.
5. At Haven's 330 m radius, the port centre is approximately 6.6 m from the equator. The port deck's 56 m dimension has a 28 m half-width. Its plan footprint therefore crosses the equatorial corridor by roughly 21.4 m before accounting for the rail operating envelope.

## Root-cause classification

**Classification: one recurring site-interface conflict family, with physical penetration not yet certified.**

The 107 findings are not 107 unrelated defects. They arise from the railway/spaceport interface around L'Astrolabe and equatorial water-bridge infrastructure. Source placement confirms a plan-view footprint conflict: the port deck is centred only 6.6 m from the equator while its half-width is 28 m.

The current audit's world AABBs cannot establish whether the actual oriented surfaces, train envelope, bridge supports and port structure physically intersect. Local surface orientation and vertical separation must be measured with an oriented-box or mesh-level narrow phase before declaring every pair a collision. This is a high-priority clearance problem, but not grounds for blind relocation or deletion.

## Required M5 closure evidence

- Capture the full list of the 107 pairs from a fresh live audit and group them by logical root / bridge segment.
- Compare oriented bounds or exact collision geometry for the port deck, port substructure, bridge deck, bridge supports and moving train envelope.
- Measure minimum three-dimensional clearance in metres, including the train's full operating envelope and bridge movement states.
- Classify each pair as confirmed collision, safe vertical/rotated clearance, intentional crossing with a validated interface, or unverified.
- Only then select a master-plan correction and add regression acceptance for the chosen clearance.

## Current disposition

- Runtime release remains **v0.6.197**; no game geometry or release JavaScript was changed.
- The 107 findings remain open. Do not downgrade them to warnings or call them fixed.
- M5 source investigation has narrowed the root cause to the L'Astrolabe / equatorial railway site interface. M5 is **not complete** until pair-level 3D clearance classification is evidenced.
