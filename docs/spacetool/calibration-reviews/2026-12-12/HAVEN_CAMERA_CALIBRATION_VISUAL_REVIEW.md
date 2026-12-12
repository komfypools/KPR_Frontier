# Haven six-viewpoint calibration — visual review

- Review date: 2026-12-12
- Submitted bundle: `docs/reports/spatial/inbox/spacetool-guided-capture-haven-camera-calibration-2026-12-12.json`
- Submitted bundle blob SHA-1: `961233856c6b7d535fbf5b2a5ad2db517de769ee`
- Calibration archive: `docs/reports/spatial/calibrations/haven-camera-calibration-2026-12-12/`
- Archive commit: `f32715785db0e0db693a21f84454cffb00783e76`
- Runtime: `0.6.177`
- Guided viewpoint plan SHA-256: `49de353d43d11952829b44ae8c531f50e559805a9d47af0aab295a3a4ecdf31f`

## Executive result

**Structural validation: PASS. Visual framing review: NEEDS REVISION before treating these presets as the final six-view campaign baseline.**

The uploaded bundle contains all six required viewpoint IDs in plan order. All six entries include explicit operator approval, a note, the exact plan evidence checklist and one landmark. Camera poses are finite and distinct under the project's 1 m / 2 degree duplicate threshold. The GitHub Actions bundle validator passed, verified each JPEG's byte count and SHA-256, expanded the evidence, ran the repository test suite and committed the immutable archive.

A separate visual inspection of the six archived JPEGs identifies framing concerns. This is a human visual review, not an automated semantic or occlusion test. The in-game approval checkbox records the operator's approval; it does not establish that the screenshot satisfies the intended viewpoint purpose.

## Per-view findings

1. **Orbital overview** — [01-orbital-overview.jpg](../../reports/spatial/calibrations/haven-camera-calibration-2026-12-12/01-orbital-overview.jpg). Haven is visible, but the foreground platform/black geometry obscures a substantial part of the lower globe and the player avatar occupies the center. The full-globe evidence check is not convincingly demonstrated. **Revisit framing.**
2. **Haven approach** — [02-haven-approach.jpg](../../reports/spatial/calibrations/haven-camera-calibration-2026-12-12/02-haven-approach.jpg). The globe is clipped by the upper edge and a large dark foreground structure dominates the right side. This is not a clean approach view. **Revisit framing.**
3. **Central settlement** — [03-central-settlement.jpg](../../reports/spatial/calibrations/haven-camera-calibration-2026-12-12/03-central-settlement.jpg). The frame shows a local shoreline/settlement fragment, with structures in the background, but does not clearly establish the central settlement as a whole. **Consider a wider, more representative view.**
4. **Railway corridor** — [04-railway-corridor.jpg](../../reports/spatial/calibrations/haven-camera-calibration-2026-12-12/04-railway-corridor.jpg). A rail/structure element is visible near the top edge, but the corridor is not clearly the dominant subject and the train is not readily identifiable. **Consider reframing to make the route and railway infrastructure legible.**
5. **Spaceport interface** — [05-spaceport-interface.jpg](../../reports/spatial/calibrations/haven-camera-calibration-2026-12-12/05-spaceport-interface.jpg). The screenshot is dominated by signage, a track and nearby structures; the intended spaceport interface is not clearly identifiable. The operator note says the camera was stuck in boundary layers. **Revisit camera placement and confirm the actual interface is visible.**
6. **Terrain perimeter** — [06-terrain-perimeter.jpg](../../reports/spatial/calibrations/haven-camera-calibration-2026-12-12/06-terrain-perimeter.jpg). A large sign dominates the frame, with water and a limited shoreline view; the terrain perimeter is not clearly established. The operator note mentions towns underwater. **Revisit framing and identify the perimeter feature intended for inspection.**

## Disposition

- Keep the submitted bundle and calibration archive unchanged as historical evidence.
- Do not label this calibration visually accepted or use it as the final production viewpoint baseline yet.
- If a recapture is made, use a new calibration ID and capture all six viewpoints again so the archive remains internally consistent and immutable.
- After a revised calibration is accepted, run the automated six-viewpoint capture campaign and validate the resulting spatial reports. A calibration archive alone is not the campaign report set and does not make the historical coverage audit pass.

## Scope and limitations

This review assessed the six archived screenshots and bundle metadata. It did not connect to the live CyTube session, inspect scene objects, perform occlusion detection, or independently verify in-game semantic landmarks. The pose uniqueness result establishes distinct camera poses, not correct subject framing.
