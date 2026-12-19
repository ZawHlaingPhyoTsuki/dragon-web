# Fidelity audit (TSL/WebGPU port vs original HLSL/C#)

Reference image: `original-source/data/Cliff.png` (original cliff/sky/foliage/water look target).
Source compared: `original-source/shaders/*.hlsl`, `original-source/src/Painter.cs`, `original-source/src/*` vs `src/render/tsl/*.ts`, `src/render/shadows.ts`, `src/main.ts`, `src/world/*`.
No code changed for this audit.

## Summary

The port keeps the scene structure (terrain, kingdom/stone, dragon, grove/meadow, cataracts/drift/wakes/bells, river plane, shadowed sun) but most “cinematic” rendering is simplified or missing. The biggest visual gaps are: no volumetric clouds/god-rays, no atmosphere/DOF/bloom/grade parity, simplified water/terrain/dragon materials, simplified foliage wind/lighting, no TAA resolve. The biggest perf costs on Iris Xe are draw calls (shadow/reflection passes + many static meshes/instances) and fragment cost (terrain/stone noise in main+shadow passes).

## Update (December 2026)

Ported or fixed since the audit below (the sections below still describe the audit-time state):

- **Silently dropped shader code fixed.** The terrain layers (roads, ruts, field rows, rock normals, upland tint, snow) and the sky sun glow were built outside a TSL `Fn()`, so their assignments were dropped; the herons, falling leaves and wingtip wakes failed to compile because of missing imports. The console is now free of TSL errors.
- **Sky:** the original `sky()` from `Common.hlsl` (cirrus over back-lit altocumulus, gold toward the sun, sun disc) on the sky dome.
- **Water:** `Surface.hlsl` mat 1 ported (`src/render/river.ts`): ripples, dragon wake, fresnel, glare, mirror blend with range fade, bank foam from the mirror depth, waterfall rings, sparkle. The reflection used a fixed 16:9 aspect in flight; it now matches the window.
- **Dragon:** `Crown.hlsl` `Enamel()` ported line by line (mats 20–30, including the veined, translucent membrane, fins and sails).
- **Atmosphere and Grade:** `Air.hlsl` fog layers, horizon and an in-scattering loop with woodland/chasm/gleam shafts, then Grade. The washed-out look came from an 8-bit scene target and a double gamma encode; both are fixed. On by default for High.
- **Grove LOD:** `Grove.cs`/`Grove.hlsl` near-mesh to billboard crossfade (meshes < 215 m, billboards > 152 m, dithered fades).
- **Reflection skip:** `Painter.cs` `looksUp` test; static kingdom and stone geometry merged per cell for culling.
- **Controls and UI:** `Game.cs` key map (F/T, R, H/P/M/Esc, G/C/I/U preferences) and the `Type.hlsl` Mist curtain.

Triangles per frame at 960×540 (HUD): perch 29.6M → about 10M; basalt arch (`?still=24.3`) 10.4M → 6.2M; cloud climb (`?still=31.6`) 6.8M → 0.8M. FPS on Iris Xe has not been measured for these changes.

## Per shader / pass

### Common / sky (`Common.hlsl` 123L → `common.ts` 34L)
- Missing/simplified: original `sky()` has horizon/atmosphere terms, sun bloom/mie-like shaping tied to weather/time/clouds and stronger grading integration; `skyBase()` also richer. Ours is a small gradient + sun glow (`skyBase`) only.
- Missing: shared `field/Vapor` sampling helpers, temporal jitter/frame constants, shadow/utility parity (many helpers in Common.hlsl unused in port).
- Visual impact: sky looks flatter/less cinematic; sunset/haze color transitions less nuanced; no cloud-lit sky interaction. Medium.
- Perf cost of missing: none (our simpler sky is cheaper).

### Surface / terrain + water + solids (`Surface.hlsl` 305L → `surface.ts` 205L, `worldSolid.ts` 49L)
- Missing/simplified terrain: original has richer road/village/rut/chaff/flowers/strips/timber variation, wetness output, normal perturb from roughness, snow/scree/gullies detail, gorge caustics/bounce/rim/wet emission, godray-friendly material IDs. Ours keeps core belts/moss/gold/stone/snow/roads but drops many micro layers (chaff/flowers/strips/timber detail, wetness, gorge caustic/bounce, some normal roughness).
- Missing/simplified stone: close overall (veinRock/strata/relief) but fewer material-specific branches and no wet/gorge special cases in the same pass.
- Missing/simplified water (`mat==1` in original): original samples field/eddy/ripple/scale, dragon wake distortion, mirror reflection with depth-based fade (`MirrorColor/Depth`), fresnel+sun glare+foam/lace/whitewater/falls interaction, river tint by flow. Ours is a flat global y=0 plane with fresnel + planar reflection texture (`river` in `main.ts`/TSL) and no procedural ripple/wake/foam/shore depth, no waterfall interaction.
- Missing/simplified solids/material IDs: original handles many mats (wood/cloth/metal/emissive lanterns/falls-adjacent props/wetness) with special cases. Our `worldSolid.ts` is a generic stone-ish/world solid shade.
- Visual impact: terrain less “alive” up close; roads/fields/shore less authored; water is the biggest downgrade (no ripples, no wake, no foam/shore blend, no caustics) so it reads as a mirror plane. High for water, medium for terrain.
- Perf cost of missing: original water/terrain would be more expensive (more texture taps/branches). Our simpler water is cheap.

### Crown / dragon (`Crown.hlsl` 204L → `crown.ts` 186L)
- Missing/simplified: original has full material set (mat 20 scales, 21 scute, 22 membrane with subsurface/veins/cells/translucency, 23/24 horn/bronze, 25/28 cloth/silk, 26 hide, 27 eye, 29 fin, 30 sail) with detailed normal perturb, rim/transmission, wetland tint, specular/sheens. Ours implements 20/21/23/24/25-28/27 and a simplified 22/29/30 (membrane/fin/sail collapsed), simpler lighting (no view-dependent subsurface richness, no wetland tint, simplified specular).
- Missing: `FREE_CAMERA`/silhouette/audit behaviors not represented; crown uses simplified shadow/light.
- Visual impact: dragon reads correctly but lacks original iridescence/translucency and membrane detail, especially wings/sails/fins in sun. Medium-high on dragon closeups.
- Perf cost of missing: original more ALU/texture; ours cheaper.

### Grove / trees (`Grove.hlsl` 171L → `grove.ts` 113L)
- Missing/simplified: original `Tree/Stand` has wind sway, dragon wake push, LOD fading, billboard orientation tiers, fir/maple variants, leaf alpha with shadow/pass-specific clip, canopy normal shaping, sun/shadow/canopy-light/passage tint, autumn color/transmission/rim, pine layering. Ours has basic instanced placement, simple wind sway, alpha cutout, simple diffuse/ambient, far billboards; no dragon wake on trees, no canopy-light/passage tint, no transmission/backlight, no silhouette/soft-lod parity, no per-kind rich shading.
- Missing pass behavior: original uses tree shadows/silhouette paths; ours excludes grove from shadow and reflection passes.
- Visual impact: forest shape/color present but flatter, less “golden/autumn light through leaves”, no reactive wind near dragon. High in grove vistas (Cliff-like wooded shots).
- Perf cost of missing: original canopy lighting/shadows cost more; current exclusion from shadow/reflection saves a lot.

### Meadow / grass (`Meadow.hlsl` 82L → `meadow.ts` 99L)
- Missing/simplified: original has 3 LOD corner logic tuned to distance, wind gust/ripple/sway, dragon wake push/bend, per-blade shading with sun shadow, species tint, glint/silver/fleck highlights. Ours has instanced quads, wind + dragon push, alpha cutout, simplified lighting (no sun shadow, simplified color/glint).
- Missing: shadow pass interaction (we hide meadow in shadow/reflection), no contact/terrain occlusion nuance.
- Visual impact: grass motion mostly there; close-up grass less luminous/varied, no grass shadows. Medium.
- Perf cost of missing: grass shadows would be expensive; current omission helps.

### Drift / leaves-pollen (`Drift.hlsl` 81L → `drift.ts` 116L)
- Missing/simplified: original `Wind/Leaf` covers falling leaves, resting leaves, pollen, crystals with camera-relative tiling, wind/dragon turbulence, alpha card shape, leaf texture shading, sun shadow. Ours keeps particle types/motion/wake/texture cutout in a compact shader but simplifies lighting/shadow and some motion details.
- Missing: shadow/reflection inclusion (hidden in those passes).
- Visual impact: ambience present; less depth/shadow integration. Low-medium.
- Perf cost of missing: per-particle shadow sampling would add cost.

### Falls / water spray (`Falls.hlsl` 89L → `falls.ts` 92L)
- Missing/simplified: original has veil ribbons, mist/splash sprite behavior tied to field/noise, depth/lighting integration. Ours has veil mesh + instanced spray quads with animated noise-ish flow and additive mist; simplified.
- Missing: interaction with river surface/foam, shadow/reflection integration.
- Visual impact: readable waterfalls, but less volumetric/splashy than original. Medium at gorge.
- Perf cost of missing: modest.

### Wake (`Wake.hlsl` 16L → `wake.ts` 20L)
- Missing/simplified: original samples field/noise texture for wake breakup and uses fog/sun shadow. Ours is analytic ribbon fade/color, no field texture breakup.
- Visual impact: wake exists but looks generic. Low.
- Perf cost of missing: tiny.

### WindBells (`WindBells.hlsl` 53L → `windbells.ts` 78L)
- Missing/simplified: original ember/lantern/ring/halo look with per-kind motion, bloom-friendly emissive shaping, dragon proximity reveal/flush behavior. Ours has instanced billboards with basic bell/path mote motion and emissive color; simplified reveal/shape.
- Visual impact: gameplay cue present, less magical/glowy than original. Medium (night/atmosphere shots) / low (gameplay).
- Perf cost of missing: small.

### Type / lettering (`Type.hlsl` 15L → HTML/CSS UI)
- Missing/simplified: original SDF/texture text pipeline (`Cliff.png` font atlas/lettering) integrated in render. Ours uses DOM HTML/CSS overlays with system/open fonts.
- Visual impact: functional UI, not original typographic look. Medium for title/captions, no in-world text rendering.
- Perf cost of missing: DOM is fine; original would be cheap GPU text.

### Temporal / TAA (`Temporal.hlsl` 72L → none)
- Missing entirely: camera+rigid-dragon reprojection, history clamp, signed-depth rejection, velocity motion blur display, dither.
- Visual impact: aliasing/shimmer on foliage/edges/speculars; no stable cinematic accumulation. High (especially WebGPU 1:1 pixels on distant grass/trees).
- Perf cost of missing: TAA adds fullscreen passes and history bandwidth; absence is cheaper but noisier.

### Air / clouds / atmosphere / bloom / DOF / grade (`Air.hlsl` 283L → `post.ts` 73L, off by default)
- Missing entirely: volumetric clouds (`Vapor` 3D, raymarch, shadowed lighting, dragon wake clear), cloud RT quarter-res workflow, atmosphere fog with contact shadows + volumetric god-rays + local mist/sheets + cloud composite, bloom chain, rider-focused DOF, Finish/Accumulate/Expose/Audit passes.
- Simplified present (off by default): compact fog + tone curve/grade approximation. User-reported washed out / low contrast; disabled by default.
- Visual impact: this is the largest cinematic gap vs `Cliff.png`/original: no clouds, no god rays, no bloom glow, no depth haze richness, no DOF focus, no filmic grade. Very high.
- Perf cost of missing: original clouds/godrays/DOF/bloom/TAA are expensive (extra RTs + fullscreen raymarch). Must be tiered/scaled.

## Render pass / system comparison

### Original (`Painter.cs`)
- RTs: history/resolve 1920x1080 HDR, river 960x540 + depth, reflection 1920x1080 + depth, frame/depth 1920x1080, air/graded 1920x1080, weather 960x540 (or 1920 mastering), bloom 480x270 + 240x135 blur chain, shadow maps 2048/2048/3072, grain/volume/slate textures.
- Passes: animate -> shadow cascades (3, outer cached) -> water reflection scene -> main scene (terrain/solids/water/dragon/foliage/particles) -> clouds (quarter/half) -> atmosphere composite -> bloom -> grade/DOF -> temporal resolve/display (or finish) -> UI.
- Special: dragon wake clears clouds, mirror reflection has depth, TAA with rigid dragon reprojection, audit/visibility mode.

### Ours (`main.ts` + `render/*`)
- RTs: sceneRT + depth (full-res), reflectionRT 1024x1024, shadow cascades (now 1024/1024/1536, outer rendered occasionally; shadows off by default).
- Passes: optional shadow cascades -> optional planar reflection (mirror camera, river/trees/grass/falls/drift/wakes/bells hidden) -> main scene -> optional post (fog+grade, off by default).
- Missing: clouds/weather/volume textures, bloom, DOF, TAA resolve/display, audit, film/capture mastering, separate river low-res pass, shadow for foliage/grass.

## Main missing/simplified visual features (priority)

| Feature | Status | Visual impact | Perf cost to add |
|---|---|---:|---:|
| Volumetric clouds + Vapor | sky-dome `sky()` clouds ported; volumetric missing | Very high | Very high (raymarch; needs quarter-res + step limits) |
| Volumetric god-rays / atmospheric shafts | in-scattering shafts ported; no shadow-map term | High | High (depth/shadow sampling fullscreen) |
| Full atmosphere fog/mist/sheets | ported (2D field for Vapor), on for High | High | Medium |
| Filmic grade/white balance/exposure | ported, on for High | High | Low |
| DOF (rider-focused) | missing | Medium | Medium |
| Bloom | missing | Medium | Medium (downsample chain) |
| TAA resolve/display | missing | High (stability) | Medium-high (history + fullscreen) |
| Water ripples/wake/foam/depth fade | ported | High near water | Medium |
| Dragon membrane/fin/sail material richness | ported | Medium-high | Low-medium |
| Grove leaf lighting/transmission/shadows | simplified | High in forests | High (shadowing/cost) |
| Grass shadowing/specular richness | simplified | Medium | High if shadowed |
| Terrain micro-detail/wet/gorge caustics | simplified | Medium | Medium |
| Reflection includes more world / better filtering | simplified | Low-medium | Medium-high |
| Original lettering/SDF text | replaced by HTML | Medium UI | Low |

## Performance notes (current)

- On Intel Iris Xe 1920x1080 (user measurements): baseline ~9 FPS, shadow off ~13 FPS, outer shadow removed gave ~12 FPS, merged static meshes reduced draws. Main cost is draw submission/pass count (shadow/reflection) and scene complexity (trees 100k far + 2k near instances, terrain tiles, solids).
- Grass is off by default already (good). Shadows now default off (artifact/perf) but hurts fidelity.
- Post/fog off by default (currently washed out) hurts fidelity.
- No auto render-scale adaptation.
