# Three.js World and Asset Research — Five Realms implementation

**Release target:** KEPLER REACH v0.6.209  
**Baseline:** v0.6.207  
**Repository:** komfypools/KPR_Frontier  
**Branch:** main

## Executive result

The previous Five Realms implementation was rejected because it was a detached-looking collection of primitive geometry and a needlessly dense switchback. v0.6.209 replaces its mountain height profile and replaces its primitive settlement scenery with authored CC0 GLB assets. This is an implementation pass, not a claim that the destination is visually accepted or runtime-verified.

## Deep-dive references and lessons

### 1. [threejs-worldgen](https://github.com/askalice/threejs-worldgen)

The strongest reference for environment architecture. Its [world-generation design](https://github.com/askalice/threejs-worldgen/blob/main/WORLDGEN.md) uses a deterministic pipeline: seeded climate fields; one CPU height function; blended biome weights; material splats; water/drainage; blue-noise scatter; and settlement planning against terrain suitability.

**Applied in v0.6.209:** one shared deterministic height function drives the planetary mesh, terrain profile and terrain-following trail. Elevation drives five realm surface-color bands.

**Not imported directly:** parts of the current ecosystem target newer Three.js/WebGPU features than this r160 WebGL client. The design principles were adapted instead of adding an incompatible dependency.

### 2. [Claudeage](https://github.com/elberacasa/claudeage)

A full browser MMORPG vertical slice using Three.js/WebGL2. Its terrain uses layered fBm, ridged noise, domain warping and erosion-style ridge sharpening. It combines height-blended PBR terrain, triplanar cliff surfacing, atmospheric lighting, water, instanced vegetation and distance-banded LOD.

**Applied in v0.6.209:** domain-warped noise, ridged mountain variation, shared height sampling, authored-asset loading and One World collision proxies.

**Not imported directly:** Claudeage is a multi-module Vite application and targets a newer Three.js release. Its full post-processing stack and asset pipeline are not drop-in additions to the single-file CyTube client.

### 3. [Roamwright](https://github.com/enestaylan/roamwright)

A procedural worldbuilding engine with examples for coastal valleys, river towns, camps, grazing herds, bridges, trains, weather and daylight. Its strongest lesson is that roads, bridge piers, scenery and buildings must all be placed from the same heightfield and terrain constraints.

**Applied in v0.6.209:** the ascent ribbon is sampled from the same height function as the planet and registered as a walkable support surface. Authored assets receive stable One World IDs and explicit collider proxies.

**Compatibility:** current Roamwright targets Three.js 0.187.0, while KEPLER REACH uses r160. It was not added as a package dependency.

### 4. [yomotsu/vegetation](https://github.com/yomotsu/vegetation)

A seeded procedural vegetation package with multiple mesh LODs, billboard impostors, optional collider meshes and worker-based generation. Its current npm release requires Three.js r170 or newer.

**Applied as a design reference:** stable placements, shared asset geometry, and separate visual and physical representations.

**Compatibility decision:** do not import its current npm release into r160. Revisit after a deliberate renderer upgrade or vendor a version-compatible subset with its MIT license and tests.

### 5. [ZyFou/ProceduralTerrains](https://github.com/ZyFou/ProceduralTerrains)

A GPU-driven terrain authoring application with finite/infinite/planet modes, chunk LOD, water and volumetric clouds. Useful for authoring and inspecting terrain ideas, but its React/Vite studio and current Three.js stack are not the game runtime.

**Potential future use:** offline terrain authoring/export, not a runtime dependency.

### 6. [StarKnightt/jungle-trail](https://github.com/StarKnightt/jungle-trail)

A detailed first-person Three.js environment built from a heightfield, individually eroded stone blocks, dense species-specific foliage, procedural materials, a waterfall and carefully composed ruins. It is a strong reference for authored scene composition and building terrain around planned architecture rather than dropping buildings onto arbitrary slopes.

**Potential use:** close-range foliage/stone techniques and visual-composition reference. It targets desktop GPU quality and is not a drop-in module.

## Asset libraries and selected assets

### Selected CC0 GLBs wired into v0.6.209

All selected models are served by 3DAssets.dev. The asset pages identify them as CC0 1.0 and state that they are static GLBs without built-in collision or navigation. The Five Realms loader therefore creates One World identity and collision proxies at placement time.

| Asset | Intended role | GLB |
|---|---|---|
| Tall coconut palm | Palmglass tropical shoreline | https://cdn.3dassets.dev/assets/6797/v1/model.glb |
| Grand Alpine Fir | Forest frontier and frost-zone trees | https://cdn.3dassets.dev/assets/19789/v1/model.glb |
| Chalet Evergreen | Frontier lodge / alpine settlement | https://cdn.3dassets.dev/assets/19780/v1/model.glb |
| Mountain Guesthouse | Blue-Ice settlement | https://cdn.3dassets.dev/assets/19785/v1/model.glb |
| Snowfall Mountain Chapel | Blue-Ice landmark | https://cdn.3dassets.dev/assets/19782/v1/model.glb |
| Octagonal Winter Pavilion | Shepherd's meadow and summit shelter | https://cdn.3dassets.dev/assets/19784/v1/model.glb |

**Important provenance note:** these particular 3DAssets.dev models are contributor-reported as AI-assisted. They are CC0, but they are not hand-authored Poly Haven scans. Their look must be judged in the actual game before they are accepted as final art.

### Other useful asset sources

- [Poly Haven](https://polyhaven.com/) — hand-crafted CC0 HDRIs, PBR textures and 3D models. Useful candidates include [Bergen](https://polyhaven.com/a/bergen) for alpine winter lighting, [Cliff Side](https://polyhaven.com/a/cliff_side) for layered eroded rock surfacing, [Rock Ground](https://polyhaven.com/a/rock_ground) for gravel/stone ground and [Boulder 01](https://polyhaven.com/a/boulder_01) for close-range rock forms.
- [ambientCG](https://ambientcg.com/) — CC0 PBR maps. Relevant assets include [Snow 006](https://ambientcg.com/view?id=Snow006), [Snow 015](https://ambientcg.com/view?id=Snow015) and [Ice 002](https://ambientcg.com/view?id=Ice002). Use 1K/2K maps for browser delivery first; 4K/8K packs are not sensible default downloads for every CyTube player.
- [Kenney](https://kenney.nl/assets) — CC0 game-art packs including nature and modular environment props. The Nature Kit is useful for lightweight filler, but its simplified style should not be mixed indiscriminately with higher-detail hero assets.
- [tevy](https://github.com/iruizsalinas/tevy) — CC0 GLB catalogue with LODs. Many assets require Meshopt and KTX2 decoders, so each candidate must be checked before adding it to this r160 runtime.

## KEPLER REACH integration rules

1. The planet's terrain profile remains authoritative. No second island terrain skin is used.
2. Terrain render vertices, terrain queries and trail placement call the same deterministic height function.
3. Render assets and physical colliders are separate. Every placed model gets a stable logical identity and a physical proxy.
4. Vegetation colliders represent trunks, not full foliage crowns.
5. The trail is a broad terrain-conforming ribbon and is registered through the existing walkable-surface interface.
6. External model loading is asynchronous. Failure is recorded in root.userData.krAssetLoadState; the game must remain usable if the asset CDN or module CDN is unavailable.
7. External GLBs are not proof of interiors, interactions, AI or gameplay. Those need separate One World features and acceptance tests.

## v0.6.209 changes

- Replaced the prior twin-Gaussian summit profile with a domain-warped volcanic massif: broad sloped cone, irregular ridges, four shelf belts, recessed caldera and asymmetrical twin peaks.
- Added elevation-driven coastal, meadow, forest, alpine and summit terrain colors.
- Replaced the previous 8.5-turn decorative switchback with one broad, approximately 2.1-turn route and registered its walkable surface.
- Removed the old hand-built palm, cabin, yurt, igloo, goat, sheep, yeti, dragon, cloud and crystal-marker assembly from the Five Realms builder.
- Added asynchronous GLTFLoader loading for the selected CC0 models, One World identities and collision proxies.
- Excluded the massif from the older generic global low-poly vegetation scatter so it does not overwrite the authored asset style.

## v0.6.209 coordinate correction

The tangent-frame mapping now uses an exponential-map projection from local east/north metres to the planet sphere and its exact inverse (angular distance plus normalized tangent direction) for height queries. This removes the prior mismatch between the local placement function and the planetary terrain sampler, including diagonal coordinates. The footprint cutoff is derived from the 194 m terrain radius and planet radius rather than a rounded dot-product constant.

## Verification record

| Check | Result |
|---|---|
| Exact source baseline | v0.6.207 fetched from main |
| New release file | Created as v0.6.209 on main |
| JavaScript parser (new Function) | PASS |
| Source assertions: shared height function, authored GLB URLs, One World collider registration, trail support | PASS |
| Legacy twin-Gaussian profile removed | PASS |
| Live CyTube browser render | NOT RUN |
| External GLTFLoader module import in CyTube | NOT RUN |
| All six external GLB downloads in CyTube | NOT RUN |
| Player walk/collision acceptance on mountain and trail | NOT RUN |
| Visual review by user | NOT RUN |

The static parser check does not prove the CDN module import, GLB loads, terrain appearance, collision, walking or visual quality. Those remain explicit acceptance gates.
