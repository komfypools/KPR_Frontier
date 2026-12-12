# Haven Spatial Reference System

**Project:** KEPLER REACH / Haven Equatorial Frontier  
**Repository:** `komfypools/KPR_Frontier`  
**Branch:** `main`  
**Design baseline:** `v-0-6-XXX/KEPLER-REACH_v0.6.177.js`  
**Status:** DRAFT v0.1 — source conventions verified; runtime alias cleanup and live validation remain open  
**Purpose:** Establish one unambiguous way for players, ChatGPT, Grok, SpaceTool and future construction tools to identify, locate, measure and discuss physical features.

---

## 1. Design goals

The spatial reference system must make a location unambiguous across:
- the live Three.js scene;
- One World entity snapshots;
- geographic and terrain queries;
- player navigation and route planning;
- the Surveyor overlay and selection tool;
- screenshots, JSON evidence and GitHub audit records;
- future procedural generation and other planetary bodies.

Every measurement must state its coordinate frame and unit. Every persistent feature must have a stable identity independent of its name, mesh hierarchy or position. Every live observation must identify the runtime release and capture/session context.

This document specifies the target contract. It does not claim that every feature is currently registered or that the Surveyor is implemented.

## 2. Existing coordinate convention in v0.6.177

**SOURCE VERIFIED**

The existing `HavenCoordinateModel` uses a body-local, geocentric spherical convention:

| Axis / value | Meaning |
|---|---|
| +Y | North pole |
| +X | 0° latitude, 0° longitude (prime meridian) |
| +Z | East at the equator |
| Latitude | Geocentric latitude, −90° through +90° |
| Longitude | East-positive, normalized to [−180°, +180°) |
| Distance | Metres; current world scale declares 1 unit per metre |
| Altitude | Metres above the deterministic terrain surface, not above the mean sphere or rendered mesh |

Direction conversion:

```js
x = cos(latitude) * cos(longitude)
y = sin(latitude)
z = cos(latitude) * sin(longitude)
```

The source provides direction/latitude-longitude conversion, great-circle distance, initial bearing and destination-point calculations.

Sources:
- [Coordinate model and conventions](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L919-L990)
- [Terrain body normalization and world sampling](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L8993-L9044)
- [World-space geographic position conversion](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17165-L17231)

### 2.1 Coordinate frame labels

The Surveyor and exported records must distinguish at least:

- `body-geographic`: latitude, longitude, altitude above deterministic terrain.
- `body-local`: XYZ relative to the body's Object3D frame, metres.
- `world`: XYZ in the game engine's world frame, metres.
- `local-enu`: East/North/Up relative to an explicitly identified survey origin.
- `object-local`: XYZ relative to a selected feature's local transform.

Never display an unlabeled XYZ triplet.

### 2.2 Altitude semantics

The current geographic API computes altitude as:

`distance(body centre, body-local position) − body radius − sampled terrain elevation`

This is a terrain-relative value. Survey records should include all three fields:
- `altitudeM`: height above deterministic terrain;
- `terrainElevationM`: terrain elevation relative to the body's base radius;
- `bodyRadiusM`: configured reference radius.

Do not silently substitute sea level, geoid height or rendered-mesh height.

## 3. Canonical body identity

### 3.1 Target public IDs

Use these canonical IDs in persisted data and new public APIs:

- `haven`
- `luna`

Accept `planet` as an alias for `haven`, and `moon` as an alias for `luna`, only at input boundaries. Normalize immediately before generating IDs, writing records or comparing bodies.

### 3.2 Existing inconsistency to resolve

v0.6.177 internally normalizes both `moon` and `luna` to terrain body ID `moon`. Terrain region queries and planetary ecology region identity both use that normalized ID, producing `moon-latXX-lonYY` regardless of input alias. Public geography reports the body as `luna`, so the mismatch is between the public body name and internal region-ID prefix—not between alias calls.

**Identity cleanup finding:** `GEO-001` in the [full code audit](https://github.com/komfypools/KPR_Frontier/blob/main/docs/audits/KEPLER_REACH_FULL_CODE_AUDIT_v0.6.177.md).

New persisted feature IDs should use `luna`, not `moon`. Do not change the existing runtime until a compatibility and migration plan is approved.

## 4. Geographic region identity

The current source defines a 30° latitude × 30° longitude grid:
- six latitude bands;
- twelve longitude bands;
- 72 regions per body;
- latitude bands numbered south to north;
- longitude bands numbered west to east from −180°;
- region ID pattern: `{body}-lat{00..05}-lon{00..11}`.

For Haven, an example is `haven-lat02-lon07`. For new Luna records, use canonical `luna-latXX-lonYY` after alias normalization.

This is a regional index only. It is not a construction grid, parcel system, navigation mesh or fixed terrain tile. Terrain remains continuous across region boundaries; region feature labels are descriptive summaries.

The region summary currently samples nine deterministic interior points. It is not area-weighted and should not be presented as a precise geological survey.

Sources:
- [30° grid definition and regional feature descriptors](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L7984-L8058)
- [Region indexing and bounds](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L8925-L8995)
- [Ecology region identity](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js#L17696-L17730)

### 4.1 Boundary rules

The existing implementation clamps:
- +90° latitude into the final latitude band;
- +180° longitude into the final longitude band.

Public longitude normalization is −180° inclusive and +180° exclusive. The current terrain region index does not normalize its raw `atan2` longitude before banding; equivalent directions at the dateline can therefore fall into band 11 or band 00 depending on the sign of a near-zero Z component. This is tracked as `GEO-002` in the audit and must be resolved before region IDs are treated as canonical. At the poles, the public coordinate model forces longitude to 0°, but the region index still derives longitude from the tiny X/Z components; this can assign the same pole to different longitude sectors. This is tracked as `GEO-003`. The embedded DEM sampler also clamps rather than wraps its horizontal pixel index at the seam (`TERRAIN-003`). Boundary tests must cover:
- −90°, −60°, −30°, 0°, +30°, +60°, +90°;
- −180°, −150°, −120°, …, +150°, +180°;
- values immediately below and above every boundary;
- poles, where longitude is mathematically indeterminate;
- dateline crossing and longitude wrapping.

Persist the normalized coordinate and region ID, not only the caller's raw input.

## 5. Local survey frame: East/North/Up

The 30° grid is too coarse for sites and buildings. Site-scale measurements require a local tangent frame.

### 5.1 ENU origin

Every ENU frame must have an explicit immutable survey-origin record:
- `originId`;
- `bodyId`;
- origin latitude, longitude and terrain-relative altitude;
- body-local origin position;
- world-space origin position at capture time;
- frame orientation/quaternion;
- creation/version metadata.

A local grid without a declared origin is invalid.

### 5.2 Orientation

At a non-polar point, derive:
- **Up:** terrain surface normal at the origin (retain radial-up separately);
- **East:** local east tangent direction from longitude;
- **North:** `Up × East`, normalized and orthogonalized.

The existing terrain query already computes a terrain normal and radial-up. Use the terrain normal for physical slope/clearance and the geodetic east/north basis for geographic orientation; document how the basis is orthonormalized when the terrain normal is not radial.

At or extremely near a pole, east is singular. Use a deterministic reference meridian (or a persisted origin orientation) and flag the frame as polar-convention-derived. Never let a tiny floating-point change cause a 180° ENU orientation flip.

### 5.3 Grid spacing

The Surveyor should support configurable spacing, for example:
- 100 m — district-scale overview;
- 10 m — site and parcel layout;
- 1 m — building placement and clearance;
- 0.1 m — fine inspection.

These are display/measurement grid intervals, not mandatory world construction quantization. The grid should be tangent to the local surface and should not pretend to remain planar across large distances. Re-anchor or use geodesic coordinates when the survey extent exceeds the configured tangent-frame tolerance.

## 6. Stable feature identity

### 6.1 ID rules

- IDs are immutable, unique within the world, and independent of display name.
- IDs are never generated from floating-point coordinates.
- Relocation changes spatial metadata, not the feature ID.
- Renaming changes display metadata, not the feature ID.
- A retired feature ID is never silently reused.
- IDs are assigned at definition/creation time and preserved across deterministic regeneration.

Suggested namespace:
- `haven-district-####`
- `haven-parcel-####`
- `haven-building-####`
- `haven-room-####`
- `haven-road-####`
- `haven-rail-####`
- `haven-station-####`
- `haven-bridge-####`
- `haven-port-####`
- `haven-dock-####`
- `haven-landmark-####`

For generated content, use deterministic compound IDs derived from body, district seed, template identity and stable instance key. Avoid sequential IDs that change when iteration order changes.

### 6.2 Logical hierarchy

The target hierarchy is:

```
body
└── region
    └── district
        └── parcel / infrastructure corridor
            └── logical feature (building, bridge, station, etc.)
                ├── architectural components
                ├── rooms / access zones
                ├── render meshes
                ├── collision proxies
                ├── walkable/support surfaces
                └── interaction anchors
```

Every child must have an explicit logical `parentId`. Do not rely on the render-tree's immediate parent inference; v0.6.177 only infers a parent when that immediate Object3D parent is itself registered. See finding `ID-003` in the audit.

## 7. Survey record schema (draft)

A survey record should be self-describing and portable:

```json
{
  "schema": "kepler-haven-survey-record/1",
  "baseline": {
    "release": "0.6.177",
    "sourcePath": "v-0-6-XXX/KEPLER-REACH_v0.6.177.js",
    "sourceBlob": "c29c7038c01fef57aaa6ff1f292203f6789e240a",
    "capturedAt": "ISO-8601 timestamp",
    "sessionId": "runtime-generated-session-id"
  },
  "feature": {
    "id": "haven-building-0001",
    "kind": "building",
    "name": "Display name",
    "parentId": "haven-district-0001",
    "status": "observed"
  },
  "location": {
    "bodyId": "haven",
    "regionId": "haven-lat02-lon07",
    "geographic": {
      "latitudeDegrees": 0,
      "longitudeDegrees": 0,
      "altitudeM": 0,
      "terrainElevationM": 0
    },
    "bodyLocalM": [0, 0, 0],
    "worldM": [0, 0, 0],
    "enu": {
      "originId": "haven-survey-origin-0001",
      "eastM": 0,
      "northM": 0,
      "upM": 0
    }
  },
  "geometry": {
    "orientationQuaternion": [0, 0, 0, 1],
    "boundsWorldM": { "min": [0, 0, 0], "max": [0, 0, 0] },
    "dimensionsM": [0, 0, 0]
  },
  "physical": {
    "worldEntityRegistered": false,
    "collisionRequired": null,
    "collisionRegistered": false,
    "walkableRequired": null,
    "walkableRegistered": false,
    "accessState": "unknown"
  },
  "evidence": {
    "screenshotIds": [],
    "notes": [],
    "issues": []
  },
  "confidence": "source|live|inferred|unverified"
}
```

The values above are schema examples only, not measured Haven coordinates.

## 8. Integration with existing APIs

Existing source contracts to build upon:
- `KeplerReach.geography.current()`;
- `KeplerReach.geography.at({body, position})`;
- `KeplerReach.navigation.waypoints`;
- `KeplerReach.navigation.plan()` and `planTo()`;
- `KeplerReach.spatialInspection.inspect()`;
- `KeplerReach.world` entity and spatial query services;
- deterministic terrain sampling and support/physics observation.

Important limitations:
- route planning currently checks sampled terrain and registered solid-collider centreline rays, not swept explorer-capsule clearance;
- route planning is not route execution;
- spatial inspection reports registered inventory and descriptive mesh bounds, not complete scene/triangle-level validation;
- camera navigation moves the camera only;
- One World is local to the current browser runtime; it is not shared multiplayer synchronization.

The Surveyor must expose these coverage limits in its reports rather than imply complete coverage.

## 9. Acceptance tests

Before the coordinate contract is considered stable:

1. Round-trip latitude/longitude and body-local directions across representative points, poles and dateline.
2. Validate region IDs on every boundary and just to either side.
3. Verify canonical `luna` region IDs are identical regardless of accepted input alias.
4. Compare `geography.at()`, `terrainWorldSample()` and world/body transforms at the same points.
5. Verify terrain-relative altitude against deterministic terrain samples.
6. Verify ENU axes are orthonormal and consistently oriented at equator, mid-latitude and near-pole locations.
7. Verify ENU-to-world and world-to-ENU round trips.
8. Verify object-local, body-local and world-space transforms through parented and rotated Object3D hierarchies.
9. Verify survey feature IDs and parent IDs remain stable across rebuild/reload.
10. Verify exported survey records state baseline, frame, units, capture time and evidence references.

The existing coordinate tests exercise v0.6.163, not v0.6.177. Current-release tests must be added before declaring these contracts verified for the baseline.

## 10. Open decisions

- Exact stable ID allocation policy for authored versus generated features.
- Whether the public/internal Moon identifier is migrated to `luna` in one compatibility release or normalized at all API boundaries first.
- ENU polar reference-meridian policy.
- Maximum acceptable ENU tangent-plane extent before re-anchoring.
- Whether survey-origin records are global project artifacts, per-session observations or both.
- Precision/rounding policy for display versus export (exports should preserve full useful precision; UI may round).
- Coordinate-based player route execution contract and safe interruption behavior.

---

## Appendix A — Source-backed baseline references

- [v0.6.177 release source](https://github.com/komfypools/KPR_Frontier/blob/main/v-0-6-XXX/KEPLER-REACH_v0.6.177.js)
- [Full code audit](https://github.com/komfypools/KPR_Frontier/blob/main/docs/audits/KEPLER_REACH_FULL_CODE_AUDIT_v0.6.177.md)
- [Haven redesign masterplan](https://github.com/komfypools/KPR_Frontier/blob/main/docs/HAVEN_PHYSICAL_ENVIRONMENT_REDESIGN_MASTERPLAN.md)
