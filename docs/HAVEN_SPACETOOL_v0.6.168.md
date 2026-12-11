# SpaceTool — v0.6.168

## Collapsed control

The collapsed top-bar button is named exactly **🔭SpaceTool📐**. It is now created in the primary UI-control declaration section alongside the explorer selector and other top-bar actions, then inserted exactly once through `placeTopAction()`. The button is present from initial UI construction, is explicitly inserted as the first child of the real action-button container, and is reinserted in that position when the world UI initializes. Its display, visibility, opacity, non-shrinking flex behavior and stacking order are explicitly set. Only the diagnostic panel is deferred until world initialization. The explorer selector no longer has an automatic right margin that could push the adjacent control away.

When expanded, the label becomes **🔭SpaceTool📐 ▾** and the developer panel opens below the top action bar. Activating it again closes the panel and restores the exact collapsed label. The control exposes an accessible name and expanded state.

## Purpose and features

SpaceTool is a developer-facing instrument for inspecting Haven, not a required gameplay control. It includes the Haven clock and player coordinates, browser-local waypoints, terrain-sampled route checks, a registered-scene spatial audit, and JSON report copying.

## Limitations

- Spatial inspection only covers active registered world entities, registered solid colliders and registered walkable surfaces; `coverageComplete` remains false.
- AABB comparisons are broad-phase measurements, not final mesh-level collision proof.
- Route checks do not provide alternate route finding, turn-by-turn guidance, auto-navigation or travel-time estimates.
- Waypoints are local to the current browser profile.

## Verification

Automated tests check the release version/path/syntax, navigation and spatial model, primary-UI declaration order, forced first-child insertion and visibility styles, exact collapsed label and expanded-state label. These tests do not replace visual verification in a live CyTube browser. The button's live visibility and click behavior remain a manual acceptance item until observed in the target browser.
