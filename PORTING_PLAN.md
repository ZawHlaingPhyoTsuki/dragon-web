# Porting Plan: *Above the Forgotten Kingdom* to TypeScript, Vite & Three.js WebGPURenderer (TSL + WebGL2 Fallback)

## 1. Executive Summary & Target Architecture

**Original Project:** *Above the Forgotten Kingdom* (second edition) is a standalone 64-bit Windows `.NET Framework` / C# application using raw Direct3D 11 (`d3d11.dll` + `d3dcompiler_47.dll`), WinForms, GDI+, XInput, WinMM, PDH, and Windows Media Foundation. Every mesh, texture, animation, audio track, and shader effect is procedurally authored in `src/*.cs` and `shaders/*.hlsl` with only three pre-generated files in `data/` (`Cliff.png`, `Music.wav`, `Journey.wav`).

**Target Web Stack:**
- **Build & Language:** Vite + TypeScript (strict mode, ES modules, Web Workers for heavy startup synthesis).
- **Renderer:** Three.js `WebGPURenderer` (`three/webgpu`) with **TSL** (`three/tsl` node shaders), relying on its built-in **WebGL2 backend fallback** when `navigator.gpu` is unavailable or fails adapter creation.
- **Audio:** Web Audio API (`AudioWorkletNode` running the real-time 48 kHz stereo mixer + decoded/synthesized `Music` and `Journey` buffers).
- **UI & Procedural 2D Atlases:** HTML5 Canvas 2D (`OffscreenCanvas` / `HTMLCanvasElement`) for `Ink` botanical sprites and `Lettering` overlays (or crisp DOM/SVG overlay for controls/pause screens).
- **Persistence & Caching:** `localStorage` for user preferences (`flight.cfg` equivalent) and IndexedDB / OPFS for optional caching of procedural `Land` heightfields and `Fields.Slate` textures.

**Scope Note:** The original codebase serves two roles: (1) the interactive real-time game (`play`), and (2) an offline 43-second 16-sample-per-frame movie capture, NV12 pack, H.264/AAC encoding, and verification suite (`capture`, `encode`, `verify`, `tools/Review.ps1`, `pace`, `audit`, `trial`, `ride-world`). The web port targets **interactive play + the 43-second guided flight (`F`)**, while pure physics/flight diagnostics (`Course`, `RideTest`) can be ported to Vitest unit tests. Windows offline movie mastering and GPU telemetry (`Film.cs`, `Verify.cs`, `Capture.cs`, `Budget.cs`, `tools/Review.cs`) are out of scope.

---

## 2. Inventory of Original Files

### 2.1 Root & Tools (`original-source/` and `original-source/tools/`)

| File | Role in Original | Web Port Disposition |
| --- | --- | --- |
| `README.md` | Controls, flight mechanics, presets, film timeline, build & diagnostic CLI reference. | Reference spec for controls, presets, and UX. |
| `CREDITS.md` | Originality statement (0 bytes external assets) and Windows platform dependencies. | Basis for license/font replacement decisions. |
| `RESUME.md` | Live checkpoint file updated frame-by-frame during `Kingdom.exe capture`. | Drop (offline capture only). |
| `Build.ps1` / `Build.cmd` | Invokes .NET `CSharpCodeProvider` to compile `src/*.cs` into `Kingdom.exe`. | Replaced by Vite + TypeScript (`package.json`). |
| `Play.cmd` | Checks `Kingdom.exe` & WAVs, builds/generates score if missing, launches game. | Replaced by Vite dev/preview server. |
| `Kingdom.exe` | Prebuilt 64-bit Windows .NET assembly. | Not used on web. |
| `tools/Review.ps1` / `tools/Review.cs` | Standalone CPU tool reading `frames/second-XX.nv12` to output luma stats (`work/raw-review.csv`) and quarter-second contact sheets (`review/v2/capture-*.png`). | Drop (offline NV12 capture review). |

### 2.2 C# Source Files (`original-source/src/` — 44 files)

#### A. Entry, Platform, Diagnostics & Movie Mastering (Replace or Drop)
| File | Responsibilities | Web Disposition |
| --- | --- | --- |
| `Program.cs` | CLI command router (`play`, `score`, `capture`, `encode`, `verify`, `preview`, `inspect`, `course`, `trial`, `ride-test`, `ride-world`, `turn-test`, `span`, `audit`, `pace`, `benchmark`, `profile`, `window-test`). | Replaced by browser entry (`main.ts`); `course`/`ride-test` math checks become Vitest tests. |
| `Native.cs` | 64-bit COM vtable helper (`Marshal.GetDelegateForFunctionPointer`, `Release`, `HR` check). | Drop (Win32/COM interop). |
| `Device.cs` | Raw D3D11 device, DXGI swapchain, `D3DCompile`, textures, vertex/index/constant buffers, blend/depth/raster/sampler states, GPU timestamp queries, staging readback. | Replaced by Three.js `WebGPURenderer`, `RenderTarget`, `BufferGeometry`, `InstancedBufferAttribute`, and TSL materials. |
| `Game.cs` | WinForms `Form`, DPI awareness, `XInput` polling (4 slots), keyboard/mouse drag & orbit, hit-testing perched/pause buttons, `work/flight.cfg`, main loop & `window-test`/`benchmark` modes. | Port input mixing, button hit-testing, state toggles, and settings persistence (`localStorage`) to `GameLoop.ts` & `Input.ts`. |
| `Timing.cs` | `partial class Game`: `CheckInputs` synthetic input test and `Timed` (`pace` mode) GPU/CPU profiler. | Port `CheckInputs` assertions to Vitest; drop `Timed` CSV/PNG harness. |
| `Budget.cs` | PDH `\GPU Engine(*)\Utilization Percentage` & `\GPU Process Memory(*)`, `GlobalMemoryStatusEx` RAM check, `CreateWaitableTimerExW`, `work/gpu.csv`, `work/ceiling.txt`. | Drop (Windows-only telemetry; browsers cannot read system-wide VRAM/3D load). Use standard `requestAnimationFrame` + `dt` clamping. |
| `Capture.cs` | Renders 2,580 frames at 16x temporal samples into 43 `frames/second-XX.nv12` packs, updates `RESUME.md`, saves `Stills/*.png`, triggers `Encode()`. | Drop (or replace much later with WebCodecs if offline export is ever desired). |
| `Film.cs` | Windows Media Foundation Sink Writer (`MFCreateSinkWriterFromURL`) encoding H.264 High (150 Mbps) + AAC (192 kbps) from NV12 + 48 kHz PCM (`Convert420`). | Drop. |
| `Verify.cs` | `partial class Film`: ISO BMFF MP4 box/sample table validator + `MFCreateSourceReaderFromURL` decode & PSNR verifier. | Drop. |
| `Images.cs` | GDI+ PNG/JPEG saver and multi-tile contact sheet builder. | Drop (use `<canvas>.toBlob()` only if screenshot export is added). |
| `Trials.cs` | Automated `Visibility` (`Audit` shader) check, `Portrait` orbit shots, `Span` clearance check, `Check` free-flight/takeover/gate test. | Port pure math/physics checks (`Span`, flight/gate/takeover invariants) to headless Vitest tests. |
| `RideTest.cs` | Automated `Path` (30/60/88 Hz), `HardTurns` (80 scenarios), and `ShowFlight` visual tests. | Port `Path` & `HardTurns` simulation checks to headless Vitest tests. |

#### B. Core Math, Geometry & Render Pipeline (Port to TypeScript + Three.js)
| File | Responsibilities | Web Port Notes |
| --- | --- | --- |
| `Geometry.cs` | `V` (float3), `Axes` (r/u/f orthonormal basis), `Rand` (xorshift32), `M` (math, `S` smoothstep, `Window`, `Herm`, `Damp`, `Hash`, value noise `N`/`Fb`), `Vertex` (64B), `Instance` (48B), `Batch`, `Mesh`. | **Critical:** Replicate `Rand` and `M.Hash`/`M.R` using 32-bit unsigned arithmetic (`>>> 0`, `Math.imul`) so terrain, trees, rocks, and audio match C# bit-for-bit. `Vertex`/`Instance` map to interleaved or separate `Float32Array` buffer attributes. |
| `Painter.cs` | Orchestrates the full multi-pass HDR pipeline: 3 shadow cascades (`s0` 2048², `s1` 2048², `s2` 3072², with `s2` cached up to 3.1s in live mode), planar reflection (`reflection` 1920² or `river` 960×540), main `frame`/`depth`, `weather` clouds (960×540 live / 1920² mastering), `air` atmosphere, dual-stage bloom (`bright` 480×270, `wide` 240×135), `graded` (DOF + ACES-like curve + grade), TAA `history`/`resolve` + `Display` sharpen/motion blur, or `Finish` FXAA/dither. | Re-architect around Three.js `RenderTarget`s (`HalfFloatType`) and TSL full-screen `QuadMesh` / `PostProcessing` passes. Preserve exact constant buffer layout semantics as typed uniform objects. |
| `Art.cs` | `partial class Painter`: instantiates all world/creature subsystems (`Kingdom`, `Stone`, `Cataracts`, `Drift`, `Wyrm`, `Herons`, `Wakes`, `WindBells`, `Meadow`, `Grove`) and schedules their per-frame updates and pass draws. | Port cleanly as `WorldRenderer.ts` coordinated by `Painter.ts`. |

#### C. Flight Physics, Camera & Guided Course (Direct TypeScript Port)
| File | Responsibilities | Web Port Notes |
| --- | --- | --- |
| `Journey.cs` | `Pose` & `Camera` structs; Hermite spline tables `course` (XZ centerline) and `flight` (43s guided timestamps/Z/speed/altitude/climb); `At(t)` and `Shot(pose)` deterministic guided trajectory & directed camera. | Pure math — 1:1 TypeScript port. |
| `Flight.cs` | State machine (`Perched`, `Leap`, `Guided`, `Free`, `Landing`), 1/120s substepped flight model, `ReadOutcrops`, `Separate` (cylinder `Bound` + `Stone.Arch` tube collisions), `Follow` chase camera, `CheckCamera` boom collision & sweep. | Pure math/physics — 1:1 TypeScript port. |
| `Steering.cs` | `partial class Flight`: `Visit` (6 wind bells), `Guide` (gold-trail wind assist trim), `GuardWings` (obstacle & ground wing-tuck), `Stabilize` (comfort/steady horizon), `Return`/`Landing` (mist transition + ledge flare/settle). | Pure math — 1:1 TypeScript port. |
| `Framing.cs` | `partial class Flight`: `Reserve` (20-point wingtip/tail/head framing check via `Wyrm.FramePoints`), `DampenView` angular rate limiter, `Compose` vertical lift, dynamic FOV expansion, and short dolly `retreat`. | Pure math — 1:1 TypeScript port. |

#### D. Procedural World, Creature & Textures (Port to TypeScript)
| File | Responsibilities | Web Port Notes |
| --- | --- | --- |
| `Land.cs` | Non-uniform grid `xs`×`zs` (`[-12544..12544]` × `[-12465..13985]`, 1.6 m center resolution), `Sculpt` heightfield (peaks, lake, valley, river, volcanic ravine, launch ledge, alpine flutes, `Site.Terraces`), 6-ray AO precompute, `work/terrain-11.bin` cache, `Tile` (54×54 cell) frustum culling. | Port verbatim; move heightfield + AO generation to a Web Worker (with optional IndexedDB cache) to keep main thread responsive on load. |
| `Sites.cs` | `Site.All` (22 settlement terraces) and `Bound` cylinder struct. | 1:1 TS port. |
| `Shapes.cs` | Mesh builder subclass: `Tube`, `Beam`, `Box`, `Brick`. | 1:1 TS port feeding `BufferGeometry`. |
| `Kingdom.cs` | Generates pagodas, courts, 8 torii `Ring` gates (+ `gates` collision/duck metadata), stone/paper `Lantern`s, `Cabin`s, `Village`s, arched `Bridge`s, frustum-culled `Group`s. | 1:1 TS port. |
| `Manors.cs` | `partial class Kingdom`: `Crest` (double reed emblem), `Gable`, 5-tier `Keep` castles, perimeter walls & corner outposts. | 1:1 TS port. |
| `Orchard.cs` | `partial class Kingdom`: `Timberwork` cabin details (shutters, drying racks, boarded windows, fences) and terraced stone walls (`Orchards`). | 1:1 TS port. |
| `Paths.cs` | Rasterizes 1024×2048 RGBA `OldRoads` footprint map (trodden earth, footing occlusion, verge, old field plots) + `House` connecting paths. | 1:1 TS port into `Uint8Array` → `DataTexture`. |
| `WindRoad.cs` | `partial class Kingdom`: `Pendant` hanging paper lanterns, `AtGate` ornaments, `WindRoad` departure poles, chasm suspension bridge, votive lamp line. | 1:1 TS port. |
| `Stone.cs` | 5 basalt `Span` arches, 8 `Cataract` cliff shelves, gorge boulders, `Rootlets` cliff ferns/hanging vines, scree, river cobbles. | 1:1 TS port. |
| `Cataracts.cs` | 3-layer curved waterfall meshes + particle `mist` / `spray` instances (`0` surface foam, `1` mist puff, `2` ballistic droplets). | 1:1 TS port. |
| `Grove.cs` | 4 procedural 3D `Maple` prototypes (`maples` + `cast` shadow batches), near trees, ~262k `distant` sprite trees in `stand` blocks, per-frame `Prepare` visibility + depth sorting (when `Live`), LOD sprite vertex counts (42/18/12). | Port verbatim; note WebGL2 fallback draw-call/instance considerations (see §3.3). |
| `Meadow.cs` | Generates up to ~1.2M susuki grass clump instances grouped into 16 m × 16 m `Patch` tiles; distance LOD 18/12/6 vertices. | Port verbatim; verify instance buffer size (~57 MB at 48 B/instance) fits browser GPU limits cleanly. |
| `Drift.cs` | Falling maple leaves (`0`), glowing pollen (`1`), ground leaves (`2`), high-altitude air crystals (`3`). | 1:1 TS port. |
| `Herons.cs` | Articulated heron mesh + 5 circling flocks with terrain and dragon proximity avoidance. | 1:1 TS port; upload dynamic `birds` instance buffer each frame. |
| `Wakes.cs` | 39-knot twin wingtip vortex ribbons (`Knots=39`, 4 ribbons total); deterministic trail reconstruction in guided mode. | 1:1 TS port updating pre-allocated dynamic `BufferGeometry`. |
| `WindBells.cs` | `Passage` (6 bells: Z positions, radii, names, precomputed times/centers) + `WindBells` lanterns (`0`), bell ring embers (`1..6`), gold trail motes (`7`). | 1:1 TS port. |
| `Wyrm.cs` | Reedcrown dragon procedural skeleton: 111-segment spline, flank scutes, spines, lobed tail vanes, 4 feet, 6-digit folding/ruffled wings + pinions, rider + billowing cloak + silk ribbons, terrain/wing collision (`FitWing`), 20 `FramePoints`. | 1:1 TS port; reuse pre-allocated `Float32Array` & `Uint32Array` (`150,000` max verts, `610,000` max indices) to avoid per-frame GC. |
| `Muzzle.cs` | `partial class Wyrm`: `Mask` snout & movable lower jaw, recessed mouth seam, `Gaze` blinking eyes, flared nostrils, jaw ridges. | 1:1 TS port. |
| `Regalia.cs` | `partial class Wyrm`: triple cheek plumes, neck/body fins, wingtip pinions. | 1:1 TS port. |
| `Fields.cs` | Procedural `Grain` (512×512 RGBA periodic value noise) and `Volume` (96×96×96 RGBA 3D cloud noise). | Port to TS (Web Worker at startup) → `DataTexture` & `Data3DTexture`. |
| `Slate.cs` | `partial class Fields`: 1024×1024 Voronoi fault `Slate` texture (normal XY, cavity Z, mineral W). | Port to TS (Web Worker + optional IndexedDB cache for `slate-1`). |
| `Ink.cs` & `Botanical.cs` | GDI+ 2D procedural alpha atlases: `Grass` (512²), `Leaves` (512²), `Falling` (256²), `Tree` maple (512²), `Tree` fir (512²). | Port GDI+ `FillPolygon`, `DrawLine`, `FillEllipse` calls directly to HTML5 Canvas 2D (`OffscreenCanvas` / `HTMLCanvasElement`) → `CanvasTexture` / `DataTexture`. |

#### E. Audio & UI (Port to Web Audio + Canvas2D/DOM)
| File | Responsibilities | Web Port Notes |
| --- | --- | --- |
| `Score.cs` | Synthesizes 43s 48 kHz stereo *Where the River Rises*: Strings ensemble, Breath flute, Pluck harp/glass, Drum, Pass whooshes, Bell chimes, 8×8 Hadamard diffuse Hall reverb; outputs `data/Music.wav` & `data/Journey.wav`. | Either load `Music.wav`/`Journey.wav` (or compressed Opus/OGG equivalents) directly, or run `Score.ts` in a Web Worker to eliminate ~16.5 MB asset download! Keep `Score.Bell(index, t)` in `AudioWorklet` for real-time chime playback. |
| `Audio.cs` | Real-time 48 kHz 960-frame stereo mixer: blends `Music` / `Journey` with procedural wind, wing flutter, waterfalls, forest rustle, perch bell+drone, ground-skim stereo rush, real-time bell chimes, and clickless block-boundary crossfade. | Port mixer loop to an **`AudioWorkletProcessor`** (`audio-worklet.ts`) receiving `Sound` state snapshots via `MessagePort`. |
| `Lettering.cs` | GDI+ UI texture painter (`Title`, `Help`, `Pause`, `Opening` loading bar, `Caption` notification/bell pill) + `Type.hlsl` full-screen shader overlays (`Title`, `Caption`, `Mist`). | Replace GDI+ drawing with Canvas 2D or crisp HTML/CSS/SVG overlays (preserving exact 1920×1080 virtual layout scaling & hit-test regions); implement `Mist` fade in TSL or CSS/Canvas. |

---

## 3. HLSL Shaders (`original-source/shaders/*.hlsl`) & TSL Conversion Plan

### 3.1 Shader Inventory & Material IDs

| Shader File | Entry Points (`VS` / `PS`) | Purpose & Features | TSL Target |
| --- | --- | --- | --- |
| `Common.hlsl` | Helpers (`Panel`, `clipPos`, `viewRay`, `eyeZ`, `sunSpace`, `sunShadow`, `canopyLight`, `skyBase`, `sky`, `igrain`, `hash`, `ease`) | Shared `Frame` cbuffer (`C[128]`), 4 samplers (`Repeat`, `Clamp`, `PointClamp`, `ShadowTap`), `Field` (t0), `Vapor` 3D (t1), `S0/S1/S2` shadow maps (t2–t4), procedural sky & 3-cascade 4-tap PCF shadows. | Shared `tsl/common.ts` module of TSL `Fn` helpers and uniform nodes. |
| `Surface.hlsl` | `Solid` (VS), `Shadow` (PS), `surface` (PS), `freeSurface` (PS, `#define FREE_CAMERA`) | Terrain (`mat=0`), water (`mat=1` w/ dragon wake, waterfall foam rings, planar reflection + `MirrorDepth` edge foam), stone (`mat=2`), basalt (`mat=3` w/ `ddx`/`ddy` facet normals, moss, algae, runnels), wood (`5`), roof tile (`6`), gold (`7`), lime (`8`), shutter (`9`), waving flag (`10` VS wave), lantern glow (`11`), cliff ferns (`12` VS sway), pendant lamp (`13`), plus `freeSurface` dithered camera-line cutaway (`igrain`). | `tsl/surface.ts` (`NodeMaterial` for solid scene + `Shadow` depth material + `FREE_CAMERA` variant). |
| `Crown.hlsl` | `Crown` (VS), `Enamel` (PS) | Transforms dragon/rider vertices from body-local (`BEAST`, `C[16]`, `C[17]`, `AHEAD`). Procedural materials: `20` Scale (staggered scales + enamel lip), `21` Scute (grooved metallic bevel), `22` Web (wing capillaries, gold selvedge, veins, translucent subsurface scattering), `23` Horn, `24` Bronze, `25` Cloth (diamond emblem), `26` Hide, `27` Eye, `28` Silk, `29` Flight fin, `30` Cheek plume. Outputs `alpha = 0.5625` (`9/16`) as TAA subject mask. | `tsl/crown.ts` (`NodeMaterial` writing `vec4(color, 0.5625)`). |
| `Grove.hlsl` | `Tree` (VS), `Stand` (VS), `Silhouette` (PS), `Autumn` (PS) | `Tree`: instanced 3D maple branches/leaves with wind wave, dragon push, and distance dither LOD. `Stand`: `SV_VertexID % 6` instanced multi-card crossed billboards + angled bough tiers + steep-look tilt. `Autumn`/`Silhouette`: alpha clip (`Leaves`/`Maple`/`Pine`), free-camera cutaway dither, dome-normal foliage shading + backlighting. | `tsl/grove.ts` (two `NodeMaterial`s for `Tree` and `Stand`, plus depth-only alpha-clip variants). |
| `Meadow.hlsl` | `Bent` (VS), `SunGrass` (PS), `GrassMask` (PS) | `SV_VertexID % 6` 3-crossed-card grass clump (LOD 18/12/6 verts). Wind gusts + complex double dragon wake/bow wave/surge/furrow deformation. Alpha-clipped `Stems` texture with backlit silvergrass sheen. | `tsl/meadow.ts` (`NodeMaterial` + alpha-clip shadow variant). |
| `Falls.hlsl` | `Pour` (VS/PS `Current`), `Spray` (VS/PS `SprayLight`) | `Pour`/`Current`: 3-layer animated waterfall curtains with multi-scale UV flow, alpha clip, multi-tap shadow softness, and foam. `Spray`: `SV_VertexID % 6` world/view-aligned spray puffs & droplets (`alpha` blended). | `tsl/falls.ts`. |
| `Drift.hlsl` | `Wind` (VS), `Leaf` (PS) | `SV_VertexID % 6` instanced falling maple leaves (`0`), glowing pollen (`1`), ground leaves (`2`), wrapping eye-box air crystals (`3`), swirled by dragon wake. | `tsl/drift.ts`. |
| `Plume.hlsl` | `Soar` (VS), `Eider` (PS) | Articulated heron wings (elbow/wrist/sweep fold in VS) and two-sided feather lighting. | `tsl/plume.ts`. |
| `Wake.hlsl` | `Slip` (VS), `Evaporate` (PS) | Additive/alpha-blended wingtip condensation ribbons with noise erosion & distance fade. | `tsl/wake.ts`. |
| `WindBells.hlsl` | `Ember` (VS), `Lantern` (PS) | Additive-blended lantern halos (`0`), bell ring embers (`1..6` flush on approach), and gold trail motes (`7`). | `tsl/windBells.ts`. |
| `Air.hlsl` | `Panel` (VS), `Clouds` (PS), `Atmosphere` (PS), `Bloom` (PS), `Grade` (PS), `Finish` (PS), `Accumulate` (PS), `Expose` (PS), `Audit` (PS) | Full-screen passes: volumetric 3D cloud raymarcher (`Clouds`, up to 154 steps), screen-space contact shadows + aerial perspective + 10–24 step volumetric shadow-map god-rays & mist (`Atmosphere`), separable Gaussian bloom (`Bloom`), circle-of-confusion DOF + filmic tone curve + color grading (`Grade`), FXAA-like luma edge AA + dither (`Finish`). (`Accumulate`/`Expose`/`Audit` are offline mastering/diagnostic only.) | `tsl/air.ts` (full-screen `QuadMesh` passes). |
| `Temporal.hlsl` | `Resolve` (PS), `Display` (PS) | TAA with camera + rigid dragon reprojection (using `frame.a == 0.5625`), YCoCg neighborhood clamp, signed depth history rejection. `Display`: 4-tap unsharp mask + depth-aware camera velocity motion blur + dither. | `tsl/temporal.ts`. |
| `Type.hlsl` | `Title` (PS), `Caption` (PS), `Mist` (PS) | Screen-space UI texture composite, animated caption pill, and procedural mist curtain for `Return()` landing transition. | `tsl/type.ts` (or Canvas2D/DOM + `Mist` TSL pass). |
| `Test.hlsl` | `Test` (PS) | Unused early sky test gradient (not compiled anywhere in `src/`). | Skip. |

### 3.2 Critical Technical Challenges for TSL + WebGPU + WebGL2

1. **D3D11 Depth & Coordinate Conventions vs. Three.js:**
   - `Common.hlsl` uses a **left-handed** camera basis (`RIGHT`, `UP`, `LOOK`), `clipPos` mapping `z ∈ [EDGE=0.32, FAR=24500]` to NDC `z ∈ [0, 1]` (non-linear `1/z`), and top-left `PIXEL` UV coordinates (`(0,0)` top-left, `+Y` down in `Panel` and `sunUV`).
   - Three.js `PerspectiveCamera` uses a **right-handed** view space (`-Z` forward), NDC `z ∈ [-1, 1]` in WebGL2 vs `[0, 1]` in WebGPU, and bottom-up texture UV `(0,0)` in WebGL vs top-down in WebGPU (handled by Three.js internals, except raw `SV_Position.xy` / `viewportCoordinate` / `screenUV` polarity!).
   - **Solution:** Keep all world physics, spline coordinates, and custom TSL projection (`position()` / `clipPos()` / `sunSpace()`) unified, or use Three.js standard `PerspectiveCamera` + `perspectiveDepthToViewZ` / `viewZToPerspectiveDepth` in TSL so depth buffer reads (`ZBuffer`, `MirrorDepth`, `S0/S1/S2`) are backend-agnostic between WebGPU and WebGL2. **Explicitly test `eyeZ()` and `sunUV()` on both WebGPU and WebGL2 early in Phase 1/3.**

2. **`SV_VertexID` Quad Expansion (`Grove.Stand`, `Meadow.Bent`, `Falls.Spray`, `Drift.Wind`, `WindBells.Ember`):**
   - D3D11 expands each instance into `N` triangles (`6`, `12`, `18`, or `42` vertices) with no vertex buffer for the quad corners — only `SV_VertexID` + an `InstancedBuffer` at stride `48` bytes (`3 × float4`).
   - In WebGPU + WebGL2 via Three.js: create a tiny static `BufferGeometry` containing a single `vertexId` float attribute `[0, 1, ..., maxVerts - 1]` (up to 42 for `Stand`, 18 for `Meadow`, 6 for `Spray`/`Wind`/`Ember`), attach `InstancedBufferAttribute`s (3 `vec4` attributes = 48 bytes), and draw with `InstancedMesh` / `Mesh` + `count` / `instanceCount`. For variable LOD vertex counts (`42`/`18`/`12` in `Grove`, `18`/`12`/`6` in `Meadow`), set `geometry.setDrawRange(0, verts)` per tile/block!

3. **3D Noise Texture (`Vapor`, 96×96×96 RGBA):**
   - `THREE.Data3DTexture(data, 96, 96, 96)` with `RepeatWrapping` and `LinearFilter` works in both WebGPU and WebGL2. Sample in TSL via `texture3D(vaporTex, pos, 0)`.

4. **Shadow Map Comparison Sampling (`ShadowTap`):**
   - `Common.hlsl` uses `SampleCmpLevelZero` on `DXGI_FORMAT_R32_TYPELESS` (`D32_FLOAT`) textures (`S0` 2048², `S1` 2048², `S2` 3072²).
   - In Three.js TSL, either use Three's `DepthTexture` with `compareFunction = LessCompare` (supported in WebGPU and WebGL2 `sampler2DShadow`) or store linear depth / sample depth directly and perform 4-tap manual comparison in TSL if custom `sunSpace` ortho matrices are used. Verify `ShadowTap` hardware PCF vs manual comparison works identically in WebGL2.

5. **Render Target Alpha Preservation for TAA & Audit (`frame.a == 0.5625`):**
   - `Crown.Enamel` outputs `alpha = 0.5625` into `frame` (`RGBA16F`) so `Temporal.Resolve` knows which pixels belong to the dragon/rider for local rigid reprojection (`C[36..39]`). Ensure `WebGPURenderer` does not premultiply or overwrite `frame.a` during opaque rendering (`blending: NoBlending`, `transparent: false`), and `Surface.surface` outputs `alpha = 1.0`.

6. **WebGL2 Fallback Constraints:**
   - **Loop limits & compile time:** `Air.Clouds` has a 154-iteration raymarch loop (`[loop]`) and `Air.Atmosphere` has 10–14 steps. Make sure TSL generates clean `for` loops with `Break()` rather than unrolling 154 iterations in GLSL ES 3.00.
   - **Texture unit budget:** `Surface` + `Air` + `Common` bind up to ~10 textures simultaneously (`Field`, `Vapor`, `S0`, `S1`, `S2`, `Slate`, `OldRoads`, `MirrorColor`, `MirrorDepth`, plus `Scene`/`ZBuffer`/`Haze`/`Bright`/`Wide` in post). WebGL2 guarantees at least 16 fragment texture units (`MAX_TEXTURE_IMAGE_UNITS >= 16`), which fits, but keep bindings minimal per pass.
   - **Mipmap `SampleBias`:** `Grove` and `Meadow` use `.SampleBias(Clamp, uv, bias)`. Verify TSL `.bias(...)` compiles properly for both WGSL (`textureSampleBias`) and GLSL300 (`texture(sampler, uv, bias)`).
   - **Pixel derivatives:** `Surface.hlsl` uses `ddx(p)` / `ddy(p)` -> TSL `dFdx` / `dFdy` (standard in both WGSL and WebGL2).

---

## 4. Assets & License Terms

### 4.1 Included Data Assets (`original-source/data/`)

| Asset | Format & Size | Usage | Web Strategy |
| --- | --- | --- | --- |
| `Cliff.png` | 1920×1080 8-bit RGBA PNG (5.43 MB) | Loading screen backdrop (`Lettering.Opening()`), frame 6 from the game's own renderer. | Copy to `public/data/Cliff.png` (or compress to WebP/AVIF with PNG fallback, ~300–500 KB vs 5.4 MB). |
| `Music.wav` | 48 kHz 16-bit stereo PCM WAV, 43 s (8.26 MB) | Free-flight instrumental score (*Where the River Rises*), synthesized by `Score.cs`. | Either copy/transcode (`Music.ogg`/Opus ~1 MB) **or** synthesize `Music` & `Journey` client-side in a Web Worker using ported `Score.ts` (zero audio download, ~0.5–1.5s worker startup!). |
| `Journey.wav` | 48 kHz 16-bit stereo PCM WAV, 43 s (8.26 MB) | Complete 43 s guided-flight & film mix (music + environmental audio), synthesized by `Score.cs`. | Same as above: serve compressed audio or synthesize in `Score.ts` Worker. |

### 4.2 Procedural Startup Assets (Generated in Memory, Zero Disk Footprint)
- `Fields.Grain` (512×512×4 = 1 MB)
- `Fields.Volume` (96×96×96×4 = 3.54 MB)
- `Fields.Slate` (1024×1024×4 = 4 MB)
- `Paths.texture` (`OldRoads`, 1024×2048×4 = 8 MB)
- `Ink`: `Grass` (512²), `Leaves` (512²), `Falling` (256²), `Maple` (512²), `Fir` (512²)
- `Land` heightfield & AO (`nx × nz` floats; generated in Worker, optionally cached in IndexedDB)

### 4.3 License & Authorship Terms (from `CREDITS.md` & `README.md`)
1. **Original Content Ownership:** `CREDITS.md` states that all art, creature design, animation, world geometry, shaders, UI, loading art (`Cliff.png`), sound effects, and the musical score *Where the River Rises* are **100% original work** created for *Above the Forgotten Kingdom* with **0 bytes of downloaded external assets, samples, or libraries**.
2. **Absence of an Open-Source License File:** `original-source/` contains **no `LICENSE` file** granting third-party redistribution or modification rights. Before publishing or deploying the web port publicly, confirm copyright/licensing permission from the author (or add an explicit license file if you are the author).
3. **Microsoft Windows & Font Terms (Do Not Bundle):**
   - `CREDITS.md` explicitly notes that `.NET Framework`, `PowerShell`, `Direct3D 11 / DXGI / HLSL compiler`, `Windows Media Foundation` (plus published `mfapi.h` / `mfreadwrite.h` GUIDs), `PDH`, `XInput`, `WinMM`, and the typefaces **`Constantia`** and **`Segoe UI`** belong to the host Windows installation under Microsoft's Windows and Font license terms and are **not distributed**.
   - **Mandatory Web Action:** Do **not** extract or bundle `Constantia` or `Segoe UI` font files. Replace them with open-licensed web fonts (e.g., SIL OFL fonts via `@fontsource` or Google Fonts: a humanist serif such as *Lora*, *Crimson Pro*, or *EB Garamond* in place of `Constantia`, and a clean humanist sans such as *Inter* or *Source Sans 3* in place of `Segoe UI`) or CSS system font stacks.

---

## 5. Complete Windows Dependency Audit & Web Replacements

| Subsystem | Windows Dependency in Original Source | Web Replacement |
| --- | --- | --- |
| **Graphics API & Shaders** | `d3d11.dll`, DXGI `SwapChain`, `d3dcompiler_47.dll` (`D3DCompile`), `kernel32!RtlMoveMemory`, COM vtables (`Device.cs`, `Native.cs`) | Three.js `WebGPURenderer` (`three/webgpu`) + TSL (`three/tsl`), auto-falling back to WebGL2 backend. |
| **Window & Display** | `System.Windows.Forms.Form`, `user32!SetProcessDPIAware`, `F11` borderless toggle, `Screen.FromControl` (`Game.cs`) | Full-viewport `<canvas>` with `ResizeObserver` / `devicePixelRatio` scaling + Fullscreen API (`requestFullscreen`). |
| **Keyboard & Mouse** | WinForms `OnKeyDown`/`OnMouseDown`/`OnMouseWheel`, `Cursor.Hide()`, `Cursors.Hand`, `OnDeactivate` auto-pause (`Game.cs`) | DOM `keydown`/`keyup`, Pointer Events (`pointerdown`/`pointermove`/`pointerup` + `setPointerCapture`), `wheel`, CSS `cursor: none` / `pointer`, `visibilitychange` / `blur` auto-pause. |
| **Gamepad** | `xinput1_4.dll` (`XInputGetState` across slots 0–3, raw bitmasks & `short` stick / `byte` trigger scaling in `Game.cs`) | Browser Gamepad API (`navigator.getGamepads()`), mapping standard gamepad axes (`0..3`), triggers (`buttons[6..7].value`), face buttons (`A/B/X/Y` = `0/1/2/3`), D-pad (`12..15`), `Start`/`Back` (`9`/`8`). |
| **Audio Output** | `winmm.dll` (`waveOutOpen`, `waveOutPrepareHeader`, `waveOutWrite`, `waveOutReset`, `waveOutClose`) on a dedicated `Thread` (`Audio.cs`) | Web Audio API `AudioContext` (at 48 kHz where supported, or resampled) + **`AudioWorkletProcessor`** running the 48 kHz stereo mixer. Unlock `AudioContext` on first user interaction (`Space`, `F`, click). |
| **2D Painting & Fonts** | `System.Drawing` / GDI+ (`Bitmap`, `Graphics`, `LinearGradientBrush`, `PathGradientBrush`, `GraphicsPath`), `Constantia` & `Segoe UI` (`Ink.cs`, `Botanical.cs`, `Lettering.cs`) | Canvas 2D (`OffscreenCanvas` / `HTMLCanvasElement`) for procedural botanical atlases & UI plates (or DOM/SVG for crisp resolution-independent UI), using SIL OFL web fonts. |
| **GPU/RAM Telemetry & Pacing** | `pdh.dll` (`PdhOpenQueryW`, GPU 3D engine & VRAM counters), `kernel32!GlobalMemoryStatusEx`, `CreateWaitableTimerExW`, `work/gpu.csv`, `work/ceiling.txt` (`Budget.cs`) | Remove PDH & RAM gating; use `requestAnimationFrame` + `dt` clamping (`<= 0.06667s`) and optional internal resolution scaling / `High` vs `Ultra` quality preset (`U`). |
| **Local File I/O & Caching** | `System.IO.File` for `work/flight.cfg`, `work/terrain-11.bin`, `work/slate-1.bin`, `work/error.log`, `RESUME.md` | `localStorage` for `flight.cfg` (4 flags: `assist`, `comfort`, `invert`, `ultra`); IndexedDB (or fast Worker regen) for `terrain-11` & `slate-1`. |
| **Offline Movie & Diagnostics** | `mfplat.dll` & `mfreadwrite.dll` (`Film.cs`, `Verify.cs`), `frames/*.nv12` (`Capture.cs`), `Images.cs`, `tools/Review.ps1` | Out of scope for the web game; pure simulation diagnostics (`RideTest`, `Course`) move to Vitest. |
| **Build Toolchain** | Windows PowerShell + .NET `CSharpCodeProvider` (`Build.ps1`, `Build.cmd`, `Play.cmd`) | Node.js + Vite + TypeScript (`npm run dev`, `npm run build`, `npm test`). |

---

## 6. Porting Order & Milestones

### Phase 0 — Project Setup, Deterministic Math & Simulation Core
1. Initialize Vite + TypeScript + `three` (pinned version supporting `three/webgpu` & `three/tsl`) + Vitest.
2. Create renderer bootstrap (`Renderer.ts`) using `WebGPURenderer` with WebGL2 fallback, verifying both backends initialize cleanly and exposing backend type (`webgpu` / `webgl2`) in dev HUD/logs.
3. Port `Geometry.ts` (`V`, `Axes`, `Rand` with exact 32-bit `Math.imul` xorshift, `M` math/value noise `N`/`Fb`, `Mesh`) and `Sites.cs` + `Journey.cs`.
4. **Verification Gate:** Vitest unit tests comparing `Rand`, `M.N`, `M.Fb`, `Journey.At(t)`, and `Journey.Shot(pose)` outputs against reference values from the C# formulas.

### Phase 1 — Procedural Fields, Terrain & Water Foundation
1. Port `Fields.ts` (`Grain` 512², `Volume` 96³ `Data3DTexture`), `Slate.ts` (1024² Voronoi fault texture in a Web Worker + optional IndexedDB cache), and `Paths.ts` (`OldRoads` 1024×2048 `DataTexture`).
2. Port `Land.ts` (`Axis`, `Sculpt`, 6-ray `ambient` AO, `Tile` bounds/frustum culling, `Sample`/`Floor`/`Normal`) in a Web Worker.
3. Port `tsl/common.ts` (`skyBase`, `sky`, `canopyLight`, `ease`, `igrain`, `hash`) and initial `tsl/surface.ts` (terrain `mat=0` + flat water plane `mat=1` without planar reflections/shadows yet).
4. **Verification Gate:** Render the valley terrain, sky, and river at 60 fps on both **WebGPU** and **WebGL2** backends; verify `Land.Floor()` matches launch ledge height (`~197–199 m`) and ravine bounds.

**Deferred (tracked):** `Volume` 96³ `Data3DTexture` (Vapor noise) skipped for now; implement with Phase 5 volumetric clouds/atmosphere. Full cloud `sky()`/`canopyLight` noise sampling also deferred to Phase 5 (needs Field/Vapor wiring).

### Phase 2 — Dragon Rig (`Wyrm`), Flight Physics & Chase Camera
1. Port `Wyrm.ts`, `Muzzle.ts`, `Regalia.ts` with pre-allocated `Float32Array` (`150,000 × 16` floats) & `Uint32Array` (`610,000` indices) and dynamic `BufferGeometry` sub-range updates.
2. Port `Crown.hlsl` → `tsl/crown.ts` (all materials `20`–`30`, scales, scutes, translucent veined wing membrane, eyes, rider cloak).
3. Port `Flight.ts`, `Steering.cs`, `Framing.cs` (1/120s substeps, `Perched`/`Leap`/`Guided`/`Free`/`Landing` states, `Passage` bell triggers, wind assist, wing tucking, boom collision & framing).
4. Port `Input.ts` (keyboard, mouse left-drag steering, right-drag orbit, wheel zoom, Gamepad API).
5. **Verification Gate:** Port `RideTest.Path`, `RideTest.HardTurns`, and `Timing.CheckInputs` into Vitest and assert zero NaNs, safe terrain/arch clearance, and accurate bell triggers; visually fly the Reedcrown in free flight and 43s guided tour (`F`).

### Phase 3 — Shadows, Planar Water Reflections & Static World

**Phase 3 status (water, Dec 2026):** the river uses a port of `Surface.hlsl` mat 1 (`src/render/river.ts`): ripples, dragon wake, fresnel, sky reflection, mirror blend with range fade, sun glare, bank foam from the mirror depth, waterfall rings and sparkle. The mirror pass is half the render size (full size in Ultra), uses the main camera's aspect, and is skipped when the view cannot see the water (`looksUp`, from `Painter.cs`). Kingdom and stone geometry is merged per cell so off-screen cells are culled.
1. Implement 3-cascade directional shadow maps (`2048²`, `2048²`, `3072²`, with outer cascade `3.1s` caching in live mode) + `sunShadow` 4-tap PCF in `tsl/common.ts`.
2. Implement planar inverted-camera water reflection pass (`960×540` in `High`, `1920×1080` in `Ultra`) with `p.y < -0.16` discard and `MirrorDepth` shoreline foam.
3. Port `Shapes.ts`, `Kingdom.cs`, `Manors.cs`, `Orchard.cs`, `WindRoad.cs` (pagodas, keeps, torii gates, cabins, bridges, lanterns, waving flags `mat=10`, chasm suspension road).
4. Port `Stone.cs` (5 basalt arches, 8 waterfall cliffs, boulders, `Rootlets` swaying ferns `mat=12`) and `Herons.cs` + `tsl/plume.ts`.
5. **Verification Gate:** Verify shadow cascades, gate collision/ducking, water reflections, and `FREE_CAMERA` cutaway dithering on both WebGPU and WebGL2.

### Phase 4 — Botanical Atlases, Foliage (`Grove` & `Meadow`), Waterfalls & Particles

**Phase 4 part 1 status (Ink/Botanical/Grove, partial):** ported `Ink` (canvas RGBA atlas), `Botanical` (grass/leaves/falling/tree textures), and `Grove` placement + instanced rendering (near maple meshes by type + distant crossed-quad billboards) with a compact TSL grove shader. Tree collisions wired into `Flight` (near tree bounds). `?trees=0` disables trees; `?density=0.25..1` (default `0.5`) thins placement.

**Grove LOD status (Dec 2026):** near maples follow `Grove.cs`: 3D meshes inside 215 m, billboards beyond 152 m, and a screen-dithered crossfade between them, so trees no longer pop. `?treelod=0` turns the crossfade off.

**Trees left out / simplified (for now):**
- Trees excluded from reflection and shadow passes (hidden during those passes).
- Near maple shadow-cast variant geometry not used (no tree shadows).
- Distant crowns use fixed 3-crossed-quad billboards (no 12/18/42 vertex tiers); near meshes now crossfade into them (see above).
- Grove shader is a simplified TSL port (no full original canopy-light/passage/BEAST cutout/water-reflection parity, no fir-specific silhouette depth tiers).
- No depth sorting of near instances; no per-pass light-space ordering.
- `Meadow`, waterfalls, particles, birds beyond existing herons not ported.

**Remaining performance work (recorded):**
- Dragon CPU build allocates heavily per frame (`Wyrm`/`V` objects, ~22 ms/frame CPU build measured); needs allocation-free/typed-array builder path.
- High draw calls from separate meshes (terrain tiles, kingdom/stone pieces, per-type grove meshes) — merge/instance/cull more aggressively.
- Shadow pass renders full scene 3×/frame (all cascades) with `scene.overrideMaterial`; reflection renders full scene; both need tighter culling/skip policy.
- Kingdom/stone groups are merged per cell and frustum-culled per cell; no occlusion culling.
- Consider lower default shadow/reflection cost on low-end GPUs (adaptive scale/quality).

1. Port `Ink.cs` & `Botanical.cs` to Canvas 2D (`Grass`, `Leaves`, `Falling`, `Maple`, `Fir`).
2. Port `Grove.cs` + `tsl/grove.ts` (`Tree` 3D maples + `Stand` `SV_VertexID`-style instanced billboards with 42/18/12 vertex LOD and front-to-back depth sorting for near crowns).
3. Port `Meadow.cs` + `tsl/meadow.ts` (tiled grass patches, 18/12/6 vertex LOD, dragon wind-wake deformation).
4. Port `Cataracts.cs` + `tsl/falls.ts` (waterfall curtains + spray particles), `Drift.cs` + `tsl/drift.ts`, `Wakes.cs` + `tsl/wake.ts` (wingtip vortices), and `WindBells.cs` + `tsl/windBells.ts` (lantern halos, ring embers, gold trail motes).
5. **Verification Gate:** Check WebGL2 and WebGPU frame times through the Vermilion Wood and Gorge; tune/verify `Stand` and `Meadow` instanced buffer uploads so no driver stalls occur.

### Phase 5 — Volumetric Clouds, Atmosphere, Post-Processing & TAA

**Phase 5 status (Dec 2026):** `src/render/tsl/post.ts` now ports `Air.hlsl` Atmosphere (ground fog, river-bank fog, mist, local fog, ridge, sheets, horizon, and an 8-step in-scattering loop with woodland/chasm/gleam shafts; 14 steps in Ultra) and Grade (tints, vignette, curve, saturation, deep shadows). The washed-out look was a colour pipeline bug: the scene target was 8-bit linear (clipped highlights, banded darks) and the grade's display gamma was encoded a second time by the renderer. The scene target is now half-float with 4× MSAA and the output cancels the screen encode. Post is **on by default for High** and off for Low (`?post=0|1`, `?shafts=N`). The sky dome uses the original `sky()` cirrus/altocumulus clouds. Still missing: volumetric `Vapor` clouds (the 2D Grain field stands in for `Vapor` in the fog), shadow-map shading of the shafts, contact shadows, Bloom, DOF and TAA.

**Deferred (for now):** rest of Phase 5 (volumetric clouds, full Atmosphere god-rays/contact shadows, Bloom, full Grade/DOF parity, TAA/Resolve/Display, landmark frame audit) deferred until after Phase 6/audio per current priority.

1. Port `tsl/air.ts`:
   - `Clouds` volumetric raymarcher (`960×540` live, `Vapor` 3D sampling, dragon cloud-clearing wake).
   - `Atmosphere` screen-space contact shadows, aerial fog/mist, 10–14 step volumetric shadow-map god-rays, cloud compositing.
   - `Bloom` separable blur (`480×270` & `240×135`).
   - `Grade` rider-focused DOF (when `Steady camera` is off), filmic curve, sun/water tint, vignette, color grading.
2. Port `tsl/temporal.ts`:
   - `Resolve` (ping-pong `RGBA16F` history with camera + rigid dragon reprojection keyed on `frame.a == 0.5625`, YCoCg clamping, signed depth rejection) and `Display` (unsharp mask + velocity motion blur + dither).
   - Wire `Finish` fallback when TAA is bypassed or during transitions.
3. **Verification Gate:** Side-by-side visual audit against the 16 landmark frames described in `README.md` (`Stills` list in `Capture.cs`) on both WebGPU and WebGL2.

### Phase 6 — Procedural Audio (`Score` & `AudioWorklet`) and UI (`Lettering`)

**Phase 6 status (controls, Dec 2026):** the `Game.cs` key map is wired: F/T guided ride, R return to the cliff (with the `Type.hlsl` Mist curtain), H/P/M/Esc, and G/C/I/U preferences (wind assist, camera comfort, invert pitch, Ultra), clickable in the help overlay and saved in `localStorage`.

**Phase 6 part 1 status (audio, partial):** `Music.wav`/`Journey.wav` copied to `public/data/` and decoded in browser. Real-time mixer in `public/audio-worklet.js` (AudioWorklet) ports core `Audio.cs` mix: wind, wing-flap flutter, waterfall/forest noise, perch ambience, guided/film playback, bell chimes (`Score.Bell`), skim/turn rush. Starts on first key/click; `M` toggles mute; paused/suspended on hidden tab. Remaining: full `Score.cs` music synthesis parity, positioned 3D/spatial bells+waterfalls, landing/takeoff cue polish, `Lettering`/UI (Phase 6 rest).
1. Port `Score.Bell` + `Audio.cs` real-time 48 kHz mixer into an `AudioWorkletProcessor` (`audio-worklet.ts`) driven by per-frame `Sound` state snapshots from `Flight`.
2. Port `Score.cs` into a Web Worker (`score-worker.ts`) to synthesize `Music` and `Journey` 48 kHz stereo PCM at startup (or load compressed `Music`/`Journey` audio files if faster startup is preferred, keeping `Score.ts` optional).
3. Port `Lettering.cs` + `tsl/type.ts` (`Cliff.png` loading bar, perched title/clickable prompts, `H` controls & `P` pause overlays, bell discovery & preference `Caption` pills, `Mist` landing curtain) using SIL OFL replacement fonts.
4. Persist preferences (`assist`, `comfort`, `invert`, `ultra`) in `localStorage`.
5. **Verification Gate:** Verify click-free audio transitions (Perch ↔ Leap ↔ Free ↔ Guided ↔ Landing), all 6 wind bell chimes, mute (`M`), pause on tab blur, and full clickable UI flow.

### Phase 7 — Cross-Backend Polish & Performance Tuning
1. Profile GPU/CPU memory (`Meadow` ~57 MB, `Grove` ~13 MB, `Wyrm` ~12 MB, render targets) and startup latency (parallel Web Workers for `Land`, `Fields`, `Slate`, `Score`).
2. Verify graceful WebGL2 fallback (test with WebGPU disabled in browser flags), Safari/Firefox/Chrome compatibility, and responsive `16:9` / fullscreen resizing.
