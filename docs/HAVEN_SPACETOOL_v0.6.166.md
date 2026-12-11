# SpaceTool — v0.6.166

## Collapsed control

The collapsed top-bar button is named exactly **🔭SpaceTool📐**. It is inserted into the existing responsive top action row with the same `placeTopAction()` helper and leading flex order as the previous WORLD DATA control. The compact label remains visible while the panel is closed.

When expanded, the label becomes **🔭SpaceTool📐 ▾** and the developer panel opens below the top action bar. Activating it again closes the panel and restores the exact collapsed label. The control exposes an accessible name and expanded state.

## Purpose and features

SpaceTool is a developer-facing instrument for inspecting Haven, not a required gameplay control. It includes the Haven clock and player coordinates, browser-local waypoints, terrain-sampled route checks, a registered-scene spatial audit, and JSON report copying.

## Limitations

- Spatial inspection only covers active registered world entities, registered solid colliders and registered walkable surfaces; `coverageComplete` remains false.
- AABB comparisons are broad-phase measurements, not final mesh-level collision proof.
- Route checks do not provide alternate route finding, turn-by-turn guidance, auto-navigation or travel-time estimates.
- Waypoints are local to the current browser profile.

## Verification

Automated tests check the release version/path/syntax, navigation and spatial model, top-bar placement, exact collapsed label and expanded-state label. These tests do not replace visual verification in a live CyTube browser. The button's live visibility and click behavior remain a manual acceptance item until observed in the target browser.
