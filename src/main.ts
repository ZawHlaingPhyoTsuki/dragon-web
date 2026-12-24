import * as THREE from "three/webgpu";
import { createRenderer } from "./render/Renderer.ts";
import { createSkyDome } from "./render/sky.ts";
import { createRiverPlane } from "./render/river.ts";
import { createTerrainMaterial } from "./render/tsl/surface.ts";
import { createCrownMaterial } from "./render/tsl/crown.ts";
import { loadLandInWorker } from "./world/loadLand.ts";
import { makeGrainTexture } from "./world/fields.ts";
import { makeSlateTexture } from "./world/slate.ts";
import { Land } from "./world/land.ts";
import { Kingdom } from "./world/kingdom.ts";
import { createWorldSolidMaterial } from "./render/tsl/worldSolid.ts";
import { Stone } from "./world/stone.ts";
import { Herons } from "./world/herons.ts";
import { Grove } from "./world/grove.ts";
import { createGroveNearMaterial, createGroveFarMaterial, groveLod } from "./render/tsl/grove.ts";
import { makeLeavesTexture, makeTreeTexture, makeGrassTexture, makeFallingTexture } from "./world/botanical.ts";
import { Meadow } from "./world/meadow.ts";
import { createMeadowMaterial } from "./render/tsl/meadow.ts";
import { Cataracts } from "./world/cataracts.ts";
import { createFallsMaterial, createSprayMaterial } from "./render/tsl/falls.ts";
import { Drift } from "./world/drift.ts";
import { createDriftMaterial } from "./render/tsl/drift.ts";
import { Wakes } from "./world/wakes.ts";
import { createWakeMaterial } from "./render/tsl/wake.ts";
import { WindBells } from "./world/windbells.ts";
import { createWindBellsMaterial } from "./render/tsl/windbells.ts";
import { createPostMaterial } from "./render/tsl/post.ts";
import { skyTime } from "./render/tsl/common.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { groupByCell, looksUp } from "./render/views.ts";
import { GameAudio } from "./audio/audio.ts";
import { createCascades, createSunShadowNode, createShadowDepthMaterial, updateCascade, updateShadowUniforms, mirrorMode } from "./render/shadows.ts";
import { Wyrm } from "./world/wyrm.ts";
import { Breath } from "./world/breath.ts";
import { createFlameMaterial, createSmokeMaterial, breathCamRight, breathCamUp, breathTime } from "./render/tsl/breath.ts";
import { crownBeast, crownBodyF, crownBodyR, crownBodyU, fireGlowAmt, fireGlowPos } from "./render/tsl/crown.ts";
import { FlyCamera } from "./flight/flyCamera.ts";
import { Journey } from "./flight/journey.ts";
import { V } from "./core/geometry.ts";
import type { FlightCamera, Pose } from "./flight/journey.ts";
import { Flight, FlightState, emptyInput, type Input } from "./flight/flight.ts";
import { loadRider } from "./world/rider.ts";
import { RiderView } from "./flight/riderView.ts";

function isDebugMode(): boolean {
  return new URLSearchParams(window.location.search).has("debug");
}

function paramOn(name: string): boolean {
  const p = new URLSearchParams(window.location.search);
  if (p.has("no" + name)) return false;
  const v = p.get(name);
  if (v === "0" || v === "false" || v === "off") return false;
  return true;
}

async function boot(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const q = params.get("quality") ?? params.get("q");
  const quality = q === "low" ? "low" : "high";
  const preset = quality === "high"
    ? { density: 0.75, reflection: true, post: true, scaleMin: 0.85, scaleMax: 1.0, scaleStart: 1.0, targetMs: 1000 / 60 }
    : { density: 0.35, reflection: true, post: false, scaleMin: 0.5, scaleMax: 0.85, scaleStart: 0.67, targetMs: 1000 / 30 };

  const has = (name: string) => params.has(name) || params.has("no" + name);
  const enableShadows = params.has("shadows") && params.get("shadows") !== "0"; // off by default (square cascade artifact/perf)
  const enableReflection = has("reflection") || has("reflect") ? (paramOn("reflection") && !params.has("noreflect")) : preset.reflection;
  const enableStones = paramOn("stones") && !params.has("nostones");
  const enableStructures = paramOn("structures") && !params.has("nostructures");
  const enableDragonUpdate = paramOn("dragon") && !params.has("nodragon");
  const enableTrees = paramOn("trees") && !params.has("notrees");
  const enableTreesNear = paramOn("treesnear") && !params.has("notreesnear");
  const enableTreesFar = paramOn("treesfar") && !params.has("notreesfar");
  const enableTreeCull = paramOn("treecull") && !params.has("notreecull");
  const enableTreeLod = paramOn("treelod") && !params.has("notreelod"); // ?treelod=0 draws every near maple in 3D
  const enableGrass = params.has("grass") && params.get("grass") !== "0";
  const enableFalls = paramOn("falls") && !params.has("nofalls");
  const enableDrift = paramOn("drift") && !params.has("nodrift");
  const enableWakes = paramOn("wakes") && !params.has("nowakes");
  const enableBells = paramOn("bells") && !params.has("nobells");
  // Original Atmosphere + Grade passes: on in the High preset; ?post=0/1 overrides,
  // ?fog=1 turns on only the atmosphere.
  const enablePost = has("post") ? paramOn("post") : preset.post;
  const enableFog = enablePost || (params.has("fog") && params.get("fog") !== "0");
  // In-scattering steps: original High 10, Ultra 14; ?shafts=N fixes it.
  const fixedSteps = params.has("shafts") ? Math.max(0, Math.min(16, Math.round(Number(params.get("shafts")) || 0))) : null;
  const scatterSteps = fixedSteps ?? 8;
  const treeDensity = Math.max(0.25, Math.min(1, Number(params.get("density") || String(preset.density)) || preset.density));
  // ?still=21 holds the guided ride at 21 s (like the original's capture stills),
  // so screenshots and FPS can be compared in the same spot.
  const stillAt = params.has("still") ? Math.max(0, Math.min(43, Number(params.get("still")) || 0)) : null;
  const fixedScale = params.has("scale") ? Math.max(0.25, Math.min(2, Number(params.get("scale")) || 1)) : null;
  let renderScale = fixedScale ?? preset.scaleStart;

  const app = document.getElementById("app");
  const backendStatus = document.getElementById("backend-status");
  const fpsStatus = document.getElementById("fps-status");
  const msStatus = document.getElementById("ms-status");
  const drawsStatus = document.getElementById("draws-status");
  const trisStatus = document.getElementById("tris-status");
  const gpuStatus = document.getElementById("gpu-status");
  const routeStatus = document.getElementById("route-status");
  const loadingBanner = document.getElementById("loading-banner");
  const loadingDetail = document.getElementById("loading-detail");
  const hudEl = document.getElementById("hud");
  const titleOverlay = document.getElementById("title-overlay");
  const helpOverlay = document.getElementById("help-overlay");
  const pauseOverlay = document.getElementById("pause-overlay");
  const captionEl = document.getElementById("caption");
  const mistEl = document.getElementById("mist");

  if (!app || !backendStatus || !fpsStatus || !msStatus || !drawsStatus || !trisStatus || !gpuStatus || !routeStatus || !loadingBanner || !loadingDetail || !hudEl || !titleOverlay || !helpOverlay || !pauseOverlay || !captionEl) {
    throw new Error("Required DOM elements not found.");
  }

  let handle;
  try {
    handle = await createRenderer(app);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    backendStatus.textContent = `Unavailable (${message})`;
    loadingDetail.textContent = message;
    return;
  }

  const { renderer, backend, forcedWebGL } = handle;
  backendStatus.textContent = backend === "WebGPU" ? "WebGPU" : forcedWebGL ? "WebGL2 (forced by ?webgl)" : "WebGL2 (automatic fallback)";
  renderer.setPixelRatio(1);
  let renderW = 1;
  let renderH = 1;
  const setRenderSize = () => {
    const w = app.clientWidth || window.innerWidth;
    const h = app.clientHeight || window.innerHeight;
    renderW = Math.floor(w * renderScale);
    renderH = Math.floor(h * renderScale);
    renderer.setSize(renderW, renderH, false);
    // Stretch to the window; the initial setSize pinned a fixed pixel size,
    // which left the canvas small after going full screen.
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
  };
  setRenderSize();

  // The Grain field drives the sky's clouds, the atmosphere and terrain/water detail.
  const fieldTex = makeGrainTexture();
  // Linear HDR scene for the atmosphere/grade pass (an 8-bit target clipped
  // highlights and banded the darks before the grade).
  const sceneRT = new THREE.RenderTarget(renderW, renderH, { depthBuffer: true, type: THREE.HalfFloatType, samples: 4 });
  const sceneDepth = new THREE.DepthTexture(renderW, renderH);
  sceneRT.depthTexture = sceneDepth;
  const postMat = createPostMaterial(sceneRT.texture, sceneDepth, fieldTex);
  (postMat as any).toneMapped = false;
  (postMat as any).enableFog.value = enableFog ? 1 : 0;
  (postMat as any).enableGrade.value = enablePost ? 1 : 0;
  (postMat as any).steps.value = scatterSteps;
  const postScene = new THREE.Scene();
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
  const usePost = enablePost || enableFog;
  const autoScale = fixedScale === null;
  let scaleCooldown = 0;
  let scaleAccum = 0;
  let scaleFrames = 0;
  const applyRenderScale = (next: number) => {
    const clamped = Math.max(preset.scaleMin, Math.min(preset.scaleMax, next));
    if (Math.abs(clamped - renderScale) < 0.01) return;
    renderScale = clamped;
    setRenderSize();
    sceneRT.setSize(renderW, renderH);
    sceneDepth.image.width = renderW;
    sceneDepth.image.height = renderH;
    sceneDepth.needsUpdate = true;
    sizeReflection();
  };

  const scene = new THREE.Scene();
  const width = app.clientWidth || window.innerWidth;
  const height = app.clientHeight || window.innerHeight;
  const camera = new THREE.PerspectiveCamera(54, width / height, 0.32, 24500);
  camera.position.set(18, 206, -52);

  const debug = isDebugMode();
  // ?debug=hud shows stats in the debug fly camera; ?hud shows them in normal play.
  const showHud = params.get("debug") === "hud" || params.has("hud");
  hudEl.classList.toggle("show", showHud);

  const prefsKey = "dragon-web-prefs";
  const prefs = (() => { try { return JSON.parse(localStorage.getItem(prefsKey) || "{}"); } catch { return {}; } })();
  const savePrefs = () => { try { localStorage.setItem(prefsKey, JSON.stringify(prefs)); } catch {} };
  const fly = new FlyCamera(camera, renderer.domElement);
  fly.lookAt(0, 201, -3);

  const cascades = createCascades();
  const sunShadowNode = createSunShadowNode(cascades);
  const shadowMats = [createShadowDepthMaterial(0), createShadowDepthMaterial(1), createShadowDepthMaterial(2)];
  const shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  const shadowState = { lastOuter: -999, outerCenter: new THREE.Vector3() };
  const reflectionCamera = new THREE.PerspectiveCamera(54, 16 / 9, 0.32, 24500);
  reflectionCamera.matrixAutoUpdate = false;
  reflectionCamera.matrixWorldAutoUpdate = false;

  const sky = createSkyDome(fieldTex);
  scene.add(sky);
  // Planar reflection at half the render size (original High: 960x540 at
  // 1920x1080). Alpha marks reflected geometry; depth gives its range.
  const reflectionRT = new THREE.RenderTarget(Math.max(1, renderW >> 1), Math.max(1, renderH >> 1), { type: THREE.HalfFloatType, depthBuffer: true });
  const reflectionDepth = new THREE.DepthTexture(reflectionRT.width, reflectionRT.height);
  reflectionRT.depthTexture = reflectionDepth;
  let fullReflection = false; // Ultra: full-size reflection, as in the original
  const sizeReflection = () => {
    const shift = fullReflection ? 0 : 1;
    const w = Math.max(1, renderW >> shift), h = Math.max(1, renderH >> shift);
    if (w === reflectionRT.width && h === reflectionRT.height) return;
    reflectionRT.setSize(w, h);
    reflectionDepth.image.width = w;
    reflectionDepth.image.height = h;
    reflectionDepth.needsUpdate = true;
  };
  // Built once the gorge (and its waterfalls) exist.
  let river: THREE.Mesh | null = null;
  let riverU: ReturnType<typeof createRiverPlane> | null = null;

  const sun = new THREE.DirectionalLight(0xffebd1, 2.2);
  sun.position.set(301, 318, 912);
  scene.add(sun);
  const fill = new THREE.HemisphereLight(0x88b4d8, 0x262420, 0.75);
  scene.add(fill);

  const onResize = (): void => {
    const w = app.clientWidth || window.innerWidth;
    const h = app.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    setRenderSize();
    sceneRT.setSize(renderW, renderH);
    sceneDepth.image.width = renderW;
    sceneDepth.image.height = renderH;
    sceneDepth.needsUpdate = true;
    sizeReflection();
  };
  window.addEventListener("resize", onResize);
  document.addEventListener("fullscreenchange", () => requestAnimationFrame(onResize));

  let wyrm: Wyrm | null = null;
  let breath: Breath | null = null;
  let fireButton = false;
  let spaceFire = false;
  let flight: Flight | null = null;
  let herons: Herons | null = null;
  let grove: Grove | null = null;
  let meadow: Meadow | null = null;
  let cataracts: Cataracts | null = null;
  let drift: Drift | null = null;
  let wakes: Wakes | null = null;
  let windBells: WindBells | null = null;
  const keys = new Set<string>();
  let mouseDown = false;
  // V: close orbit camera around the rider; the follow camera is put back before each flight step.
  const riderView = new RiderView();
  let riderCamSaved: FlightCamera | null = null;
  let lastMouseX = 0;
  let lastMouseY = 0;
  const audio = new GameAudio();
  if (prefs.muted) audio.setMuted(true);
  const startAudio = () => { void audio.start(); };
  let lastBell = -1;
  let lastMode = -1;

  let captionTimer = 0;
  const showCaption = (text: string, ms = 2200) => {
    captionEl.textContent = text;
    captionEl.classList.add("show");
    window.clearTimeout(captionTimer);
    captionTimer = window.setTimeout(() => captionEl.classList.remove("show"), ms);
  };
  const setHelp = (v: boolean) => { if (flight) flight.help = v; helpOverlay.classList.toggle("show", v); };
  const setPaused = (v: boolean) => {
    if (flight) flight.paused = v;
    pauseOverlay.classList.toggle("show", v && !!flight);
  };

  type PrefKey = "assist" | "comfort" | "invert" | "ultra";
  const prefLabel: Record<PrefKey, (on: boolean) => string> = {
    assist: (on) => on ? "On" : "Off",
    comfort: (on) => on ? "Steady" : "Cinematic",
    invert: (on) => on ? "Inverted" : "Normal",
    ultra: (on) => on ? "Ultra" : "High",
  };
  const prefNotice: Record<PrefKey, (on: boolean) => string> = {
    assist: (on) => on ? "Wind assist on" : "Wind assist off",
    comfort: (on) => on ? "Steady camera" : "Cinematic camera",
    invert: (on) => on ? "Pitch inverted" : "Pitch normal",
    ultra: (on) => on ? "Ultra graphics" : "High graphics",
  };
  const applyUltra = (on: boolean) => {
    (postMat as any).steps.value = fixedSteps ?? (on ? 14 : 8);
    fullReflection = on;
    sizeReflection();
  };
  const showPrefs = () => {
    if (!flight) return;
    for (const k of ["assist", "comfort", "invert", "ultra"] as PrefKey[]) {
      const el = document.getElementById("pref-" + k);
      if (el) el.textContent = prefLabel[k](flight[k]);
    }
    const climb = document.getElementById("help-climb");
    if (climb) climb.textContent = flight.invert ? "Dive / climb" : "Climb / dive";
  };
  const togglePref = (k: PrefKey) => {
    if (!flight) return;
    flight[k] = !flight[k];
    prefs[k] = flight[k];
    savePrefs();
    showCaption(prefNotice[k](flight[k]), 1800);
    showPrefs();
    if (k === "ultra") applyUltra(flight.ultra);
  };
  for (const btn of document.querySelectorAll<HTMLButtonElement>(".prefs button[data-pref]")) {
    btn.addEventListener("click", () => { togglePref(btn.dataset.pref as PrefKey); btn.blur(); });
  }

  window.addEventListener("keydown", (e) => {
    startAudio();
    keys.add(e.code);
    if (e.code === "KeyM") {
      audio.toggleMute();
      prefs.muted = audio.isMuted;
      savePrefs();
      showCaption(audio.isMuted ? "Muted" : "Sound on");
    }
    if (e.code === "KeyH") {
      const next = !(flight?.help);
      setHelp(next);
      if (next) setPaused(false);
    }
    if (e.code === "KeyP") {
      const next = !(flight?.paused);
      setPaused(next);
      if (next) setHelp(false);
      showCaption(next ? "Paused" : "Resumed", 1200);
    }
    if ((e.code === "KeyF" || e.code === "KeyT") && flight && !debug && !e.repeat) {
      flight.tour(); // original F: start the guided ride, or take over from it
      titleOverlay.classList.remove("show");
      setHelp(false);
    }
    if (e.code === "KeyR" && flight && !debug && !e.repeat) {
      // Original R: through the mist to the final approach; again skips the landing.
      flight.returnToCliff();
      setHelp(false);
      setPaused(false);
    }
    if (e.code === "KeyV" && flight && !debug && !e.repeat) riderView.toggle();
    if (e.code === "Escape") {
      riderView.on = false;
      setHelp(false);
      setPaused(false);
    }
    if (!e.repeat) {
      if (e.code === "KeyG") togglePref("assist");
      if (e.code === "KeyC") togglePref("comfort");
      if (e.code === "KeyI") togglePref("invert");
      if (e.code === "KeyU") togglePref("ultra");
    }
    if (e.code === "Space") {
      e.preventDefault();
      if (flight && !debug) {
        // Space takes off from the perch; once airborne, holding it breathes fire.
        if (flight.mode === FlightState.Perched) flight.takeOff();
        else if (!e.repeat) spaceFire = true;
      }
      titleOverlay.classList.remove("show");
      setHelp(false);
    }
  });
  const fullscreenBtn = document.getElementById("fullscreen");
  if (fullscreenBtn) {
    const canFull = !!document.documentElement.requestFullscreen && document.fullscreenEnabled !== false;
    if (!canFull) fullscreenBtn.style.display = "none";
    fullscreenBtn.addEventListener("click", async () => {
      fullscreenBtn.blur(); // keep Space for the game, not this button
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        showCaption("Full screen isn't allowed here", 2200);
      }
    });
    document.addEventListener("fullscreenchange", () => {
      const on = !!document.fullscreenElement;
      fullscreenBtn.classList.toggle("on", on);
      fullscreenBtn.title = on ? "Exit full screen" : "Full screen";
      fullscreenBtn.setAttribute("aria-label", fullscreenBtn.title);
    });
  }

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
    if (e.code === "Space") spaceFire = false;
  });

  renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());
  window.addEventListener("blur", () => { keys.clear(); fireButton = false; spaceFire = false; });
  renderer.domElement.addEventListener("pointerdown", (e) => {
    if (e.button === 2) { startAudio(); fireButton = true; return; }
    if (debug || e.button !== 0) return;
    mouseDown = true; lastMouseX = e.clientX; lastMouseY = e.clientY;
    renderer.domElement.setPointerCapture(e.pointerId);
  });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!mouseDown || debug || !flight) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX; lastMouseY = e.clientY;
    if (riderView.on) riderView.turn(dx * 0.006, dy * 0.006);
    else flight.orbitBy(dx * 0.0035, dy * 0.0035 * (flight.invert ? -1 : 1));
  });
  renderer.domElement.addEventListener("wheel", (e) => {
    if (debug || !riderView.on) return;
    e.preventDefault();
    riderView.zoom(Math.max(-1, Math.min(1, e.deltaY * 0.004)) * riderView.distance * 0.5);
  }, { passive: false });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (e.button === 2) fireButton = false;
    else mouseDown = false;
  });
  document.addEventListener("visibilitychange", () => audio.handleVisibility());

  function readInput(): Input {
    const i = emptyInput();
    if (keys.has("KeyA") || keys.has("ArrowLeft")) i.bank += 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) i.bank -= 1;
    if (keys.has("KeyW") || keys.has("ArrowUp")) i.climb += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) i.climb -= 1;
    if (keys.has("ShiftLeft") || keys.has("ShiftRight")) i.drive = 1;
    if (keys.has("ControlLeft") || keys.has("ControlRight")) i.brake = 1;
    if (keys.has("KeyQ")) i.lookX -= 1;
    if (keys.has("KeyE")) i.lookX += 1;
    if (keys.has("KeyX")) i.beat = 1;
    // Original Game.cs: "Pitch inverted" reverses climb and vertical look.
    if (flight?.invert) { i.climb = -i.climb; i.lookY = -i.lookY; }
    return i;
  }

  let lastTime = performance.now();
  let fpsFrames = 0;
  let fpsTimer = lastTime;
  let msAccum = 0;
  let wyrmTime = 0;

  // GPU adapter name (best-effort)
  const getGpuName = () => {
    try {
      const b: any = (renderer as any).backend;
      const info = b?.device?.adapterInfo || b?.adapter?.info;
      if (!info) return "unknown";
      const parts = [info.description, info.vendor, info.architecture, info.device].filter(Boolean);
      return parts.join(" / ") || info.name || "unknown";
    } catch { return "unknown"; }
  };
  gpuStatus.textContent = getGpuName();

  // Body frame for the dragon material (original Art.cs sets C[16], C[17], AHEAD, BEAST).
  const syncCrown = (pose: Pose) => {
    const a = pose.axis;
    crownBodyR.value.set(a.r.x, a.r.y, a.r.z);
    crownBodyU.value.set(a.u.x, a.u.y, a.u.z);
    crownBodyF.value.set(a.f.x, a.f.y, a.f.z);
    crownBeast.value.set(pose.p.x, pose.p.y, pose.p.z);
  };

  const animate = (now: number): void => {
    const dt = Math.min((now - lastTime) * 0.001, 0.1);
    const frameMs = now - lastTime;
    lastTime = now;
    msAccum += frameMs;

    if (autoScale) {
      scaleAccum += frameMs;
      scaleFrames++;
      scaleCooldown = Math.max(0, scaleCooldown - dt);
      if (scaleFrames >= 20 && scaleCooldown <= 0) {
        const avg = scaleAccum / scaleFrames;
        if (avg > preset.targetMs * 1.1 && renderScale > preset.scaleMin + 0.01) {
          applyRenderScale(renderScale - 0.05);
          scaleCooldown = 0.75;
        } else if (avg < preset.targetMs * 0.82 && renderScale < preset.scaleMax - 0.01) {
          applyRenderScale(renderScale + 0.05);
          scaleCooldown = 1.5;
        }
        scaleAccum = 0;
        scaleFrames = 0;
      }
    }

    if (debug) {
      fly.update(dt);
      if (wyrm) {
        wyrmTime += dt;
        const pose = flight ? flight.pose : Journey.at(0.081);
        if (!flight) pose.time = wyrmTime;
        if (enableDragonUpdate) { wyrm.animate(pose); syncCrown(pose); }
      }
      if (grove) grove.prepare(camera);
      if (meadow) {
        meadow.prepare(camera);
        for (const mesh of meadow.meshes) {
          const m: any = mesh.material;
          if (m?.timeUniform) m.timeUniform.value = now * 0.001;
        }
      }
      if (cataracts) cataracts.update(now * 0.001);
      if (drift) { const m:any = drift.mat; if (m?.timeUniform) m.timeUniform.value = now * 0.001; }
      if (windBells) { const m:any = windBells.mat; if (m?.timeUniform) m.timeUniform.value = now * 0.001; }
    } else if (flight) {
      const inp = readInput();
      if (riderCamSaved) { flight.camera = riderCamSaved; riderCamSaved = null; }
      flight.step(inp, dt);
      if (riderView.on) { riderCamSaved = flight.camera; flight.camera = riderView.camera(flight.pose); }
      audio.update(flight);
      if (flight.bell !== lastBell && flight.bell >= 0) {
        lastBell = flight.bell;
        showCaption(flight.notice || "Bell discovered", 2600);
      }
      if (flight.mode !== lastMode) {
        lastMode = flight.mode;
        if (flight.mode !== FlightState.Perched) titleOverlay.classList.remove("show");
        if (flight.mode === FlightState.Perched) titleOverlay.classList.toggle("show", !debug && !flight.help && !flight.paused);
      }
      pauseOverlay.classList.toggle("show", flight.paused);
      if (mistEl) mistEl.style.opacity = flight.paused ? "0" : String(Math.min(1, flight.veil));
      helpOverlay.classList.toggle("show", flight.help && !flight.paused);
      const c = flight.camera;
      // Ported camera is D3D left-handed (r,u,f). Map to Three.js view by using
      // (r,u,-f) as the camera world basis (camera looks along -localZ), then
      // flip projection X to convert left-handed winding/screen to right-handed.
      // This keeps sim coords unchanged and preserves left/right (no mirroring).
      camera.matrixAutoUpdate = false;
      camera.matrixWorldAutoUpdate = false;
      camera.matrixWorld.makeBasis(
        new THREE.Vector3(c.axis.r.x, c.axis.r.y, c.axis.r.z),
        new THREE.Vector3(c.axis.u.x, c.axis.u.y, c.axis.u.z),
        new THREE.Vector3(-c.axis.f.x, -c.axis.f.y, -c.axis.f.z),
      );
      camera.matrixWorld.setPosition(c.p.x, c.p.y, c.p.z);
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      camera.fov = c.fov;
      camera.updateProjectionMatrix();
      camera.projectionMatrix.elements[0] *= -1;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      const breathing = (spaceFire || keys.has("KeyB") || fireButton) && !flight.paused && !flight.help;
      if (wyrm && breath) wyrm.roar = breath.level;
      if (wyrm && enableDragonUpdate) { wyrm.animate(flight.pose); syncCrown(flight.pose); }
      if (wyrm && breath) {
        breath.update(flight.paused ? 0 : dt, breathing, wyrm.mouth, wyrm.mouthDir);
        const hot = wyrm.mouth.add(wyrm.mouthDir.scale(3.5));
        fireGlowPos.value.set(hot.x, hot.y, hot.z);
        fireGlowAmt.value = breath.blast * (0.8 + 0.2 * Math.sin(now * 0.041) * Math.sin(now * 0.017));
        audio.setFire(flight.paused ? 0 : breath.blast);
      }
      if (herons) herons.prepare(flight.pose);
      if (grove) grove.prepare(camera);
      if (meadow) {
        meadow.prepare(camera);
        for (const mesh of meadow.meshes) {
          const m: any = mesh.material;
          if (m?.timeUniform) m.timeUniform.value = now * 0.001;
          if (m?.beastUniform) { m.beastUniform.value.set(flight.pose.p.x, flight.pose.p.y, flight.pose.p.z); }
          if (m?.aheadUniform) { m.aheadUniform.value.set(flight.pose.axis.f.x, flight.pose.axis.f.y, flight.pose.axis.f.z); }
          if (m?.windUniform) { m.windUniform.value = flight.Skimming > 0.01 ? 1 : 0; }
        }
      }
      if (cataracts) cataracts.update(now * 0.001);
      if (drift) {
        const m: any = drift.mat;
        if (m?.timeUniform) m.timeUniform.value = now * 0.001;
        if (m?.beastUniform) { m.beastUniform.value.set(flight.pose.p.x, flight.pose.p.y, flight.pose.p.z); }
        if (m?.aheadUniform) { m.aheadUniform.value.set(flight.pose.axis.f.x, flight.pose.axis.f.y, flight.pose.axis.f.z); }
        if (m?.windUniform) { m.windUniform.value = flight.Skimming > 0.01 ? 1 : 0; }
      }
      if (wakes && wyrm) wakes.update(flight.pose, flight.camera, wyrm, flight.mode === FlightState.Free);
      if (windBells) {
        const m: any = windBells.mat;
        if (m?.timeUniform) m.timeUniform.value = now * 0.001;
        if (m?.beastUniform) m.beastUniform.value.set(flight.pose.p.x, flight.pose.p.y, flight.pose.p.z);
        if (m?.aheadUniform) m.aheadUniform.value.set(flight.pose.axis.f.x, flight.pose.axis.f.y, flight.pose.axis.f.z);
        if (m?.windUniform) m.windUniform.value = flight.Skimming > 0.01 ? 1 : 0;
      }
    } else {
      // before flight is ready keep debug-style view
      fly.update(dt);
    }

    if (riverU) {
      riverU.timeUniform.value = now * 0.001;
      if (flight) {
        const pose = flight.pose;
        riverU.beastUniform.value.set(pose.p.x, pose.p.y, pose.p.z);
        riverU.aheadUniform.value.set(pose.axis.f.x, pose.axis.f.y, pose.axis.f.z);
        riverU.windUniform.value = pose.wind;
        riverU.ultraUniform.value = flight.ultra ? 1 : 0;
      }
    }
    skyTime.value = now * 0.001;
    if (grove) {
      for (const obj of grove.group.children) {
        const m: any = (obj as any).material;
        if (m?.timeUniform && m.timeUniform.value !== undefined) m.timeUniform.value = now * 0.001;
      }
    }

    // Planar reflection pass (mirror around y=0, discard y < -0.16).
    // Skipped when the whole view is above the horizon (original Painter.cs looksUp).
    let viewMissesWater = false;
    if (flight && !debug) {
      const c = flight.camera;
      viewMissesWater = looksUp(c.axis.f, c.axis.r, c.axis.u, c.tan, camera.aspect);
    } else {
      const e = camera.matrixWorld.elements;
      viewMissesWater = looksUp({ x: -e[8], y: -e[9], z: -e[10] }, { x: e[0], y: e[1], z: e[2] }, { x: e[4], y: e[5], z: e[6] },
        Math.tan((camera.fov * Math.PI) / 360), camera.aspect);
    }
    if (enableReflection && !viewMissesWater) {
      mirrorMode.value = 1;
      reflectionCamera.fov = camera.fov;
      // Same projection as the main camera, so screen UVs line up with the
      // reflected image at any window shape (it was fixed at 16:9).
      reflectionCamera.aspect = camera.aspect;
      reflectionCamera.near = camera.near;
      reflectionCamera.far = camera.far;
      if (flight && !debug) {
        const c = flight.camera;
        reflectionCamera.matrixWorld.makeBasis(
          new THREE.Vector3(c.axis.r.x, -c.axis.r.y, c.axis.r.z),
          new THREE.Vector3(c.axis.u.x, -c.axis.u.y, c.axis.u.z),
          new THREE.Vector3(-c.axis.f.x, c.axis.f.y, -c.axis.f.z),
        );
        reflectionCamera.matrixWorld.setPosition(c.p.x, -c.p.y, c.p.z);
        reflectionCamera.matrixWorldInverse.copy(reflectionCamera.matrixWorld).invert();
        reflectionCamera.projectionMatrix.makePerspective(
          -Math.tan((camera.fov * Math.PI / 180) * 0.5) * camera.near * reflectionCamera.aspect,
          Math.tan((camera.fov * Math.PI / 180) * 0.5) * camera.near * reflectionCamera.aspect,
          Math.tan((camera.fov * Math.PI / 180) * 0.5) * camera.near,
          -Math.tan((camera.fov * Math.PI / 180) * 0.5) * camera.near,
          camera.near,
          camera.far,
        );
        reflectionCamera.projectionMatrix.elements[0] *= -1; // keep LH convention
        reflectionCamera.projectionMatrixInverse.copy(reflectionCamera.projectionMatrix).invert();
      } else {
        // debug/fly: mirror the three.js camera
        const p = camera.position;
        reflectionCamera.matrixWorld.copy(camera.matrixWorld);
        reflectionCamera.matrixWorld.elements[13] = -p.y; // position y
        // flip Y axis signs in basis rows
        reflectionCamera.matrixWorld.elements[1] *= -1;
        reflectionCamera.matrixWorld.elements[5] *= -1;
        reflectionCamera.matrixWorld.elements[9] *= -1;
        reflectionCamera.matrixWorldInverse.copy(reflectionCamera.matrixWorld).invert();
        reflectionCamera.projectionMatrix.copy(camera.projectionMatrix);
        reflectionCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
      }
      const wasRiverVisible = river ? river.visible : false;
      const wasGroveVisible = grove ? grove.group.visible : false;
      const wasMeadowVisible = meadow ? meadow.group.visible : false;
      const wasFallsVisible = cataracts ? cataracts.group.visible : false;
      const wasDriftVisible = drift ? drift.group.visible : false;
      const wasWakesVisible = wakes ? wakes.mesh.visible : false;
      const wasBellsVisible = windBells ? windBells.group.visible : false;
      if (river) river.visible = false;
      sky.visible = false; // sky comes from the water shader, where alpha is 0
      if (grove) grove.group.visible = false; // trees out of reflection pass for now
      if (meadow) meadow.group.visible = false;
      if (cataracts) cataracts.group.visible = false;
      if (drift) drift.group.visible = false;
      if (wakes) wakes.mesh.visible = false;
      if (windBells) windBells.group.visible = false;
      const clearAlpha = renderer.getClearAlpha();
      renderer.setClearAlpha(0);
      renderer.setRenderTarget(reflectionRT);
      renderer.clear();
      renderer.render(scene, reflectionCamera);
      renderer.setRenderTarget(null);
      renderer.setClearAlpha(clearAlpha);
      sky.visible = true;
      if (river) river.visible = wasRiverVisible;
      if (grove) grove.group.visible = wasGroveVisible;
      if (meadow) meadow.group.visible = wasMeadowVisible;
      if (cataracts) cataracts.group.visible = wasFallsVisible;
      if (drift) drift.group.visible = wasDriftVisible;
      if (wakes) wakes.mesh.visible = wasWakesVisible;
      if (windBells) windBells.group.visible = wasBellsVisible;
      mirrorMode.value = 0;
    }

    // Shadow cascades (3). Outer cascade cached for 3.1s.
    if (enableShadows) {
      const focus = flight ? flight.pose.p : new V(camera.position.x, camera.position.y, camera.position.z);
      const camF = flight ? flight.camera.axis.f : new V(0, 0, 1);
      const widthsArr = [54, 312, 2190];
      const focus0 = focus.add(camF.scale(widthsArr[0] * 0.36));
      const focus1 = focus.add(camF.scale(widthsArr[1] * 0.36));
      const focus2 = focus.add(camF.scale(widthsArr[2] * 0.36));
      updateCascade(cascades[0], new THREE.Vector3(focus0.x, focus0.y, focus0.z), widthsArr[0]);
      updateCascade(cascades[1], new THREE.Vector3(focus1.x, focus1.y, focus1.z), widthsArr[1]);
      const nowSec = now * 0.001;
      const outerMoved = shadowState.outerCenter.distanceTo(new THREE.Vector3(focus2.x, focus2.y, focus2.z)) > 184;
      const outerOld = nowSec - shadowState.lastOuter > 3.1;
      const updateOuter = outerMoved || outerOld || shadowState.lastOuter < 0;
      if (updateOuter) {
        updateCascade(cascades[2], new THREE.Vector3(focus2.x, focus2.y, focus2.z), widthsArr[2]);
        shadowState.outerCenter.set(focus2.x, focus2.y, focus2.z);
        shadowState.lastOuter = nowSec;
      }
      updateShadowUniforms(cascades);
      sky.visible = false;
      if (river) river.visible = false;
      if (herons) herons.mesh.visible = false;
      if (grove) grove.group.visible = false; // trees out of shadow pass for now
      if (meadow) meadow.group.visible = false;
      if (cataracts) cataracts.group.visible = false;
      if (drift) drift.group.visible = false;
      if (wakes) wakes.mesh.visible = false;
      if (windBells) windBells.group.visible = false;
      if (breath) breath.group.visible = false;
      for (let i = 1; i >= 0; i--) {
        scene.overrideMaterial = shadowMats[i] as any;
        renderer.setRenderTarget(cascades[i].target);
        renderer.clear();
        renderer.render(scene, shadowCam);
      }
      if (updateOuter) {
        scene.overrideMaterial = shadowMats[2] as any;
        renderer.setRenderTarget(cascades[2].target);
        renderer.clear();
        renderer.render(scene, shadowCam);
      }
      scene.overrideMaterial = null;
      renderer.setRenderTarget(null);
      sky.visible = true;
      if (river) river.visible = true;
      if (herons) herons.mesh.visible = true;
      if (grove) grove.group.visible = true;
      if (meadow) meadow.group.visible = true;
      if (cataracts) cataracts.group.visible = true;
      if (drift) drift.group.visible = true;
      if (wakes) wakes.mesh.visible = true;
      if (windBells) windBells.group.visible = true;
      if (breath) breath.group.visible = true;
    }

    sky.position.copy(camera.position);
    {
      const e = camera.matrixWorld.elements;
      breathCamRight.value.set(e[0], e[1], e[2]);
      breathCamUp.value.set(e[4], e[5], e[6]);
      breathTime.value = now * 0.001;
    }
    if (usePost) {
      const pm: any = postMat;
      if (camera.matrixAutoUpdate) camera.updateMatrixWorld();
      const e = camera.matrixWorld.elements;
      pm.eye.value.set(e[12], e[13], e[14]);
      pm.col0.value.set(e[0], e[1], e[2]);
      pm.col1.value.set(e[4], e[5], e[6]);
      pm.col2.value.set(e[8], e[9], e[10]);
      pm.invP.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
      pm.near.value = camera.near;
      pm.far.value = camera.far;
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);
    } else {
      renderer.render(scene, camera);
    }

    fpsFrames++;
    if (now - fpsTimer >= 250) {
      const fps = Math.round((fpsFrames * 1000) / (now - fpsTimer));
      const avgMs = msAccum / fpsFrames;
      fpsStatus.textContent = String(fps);
      msStatus.textContent = avgMs.toFixed(1);
      drawsStatus.textContent = String((renderer.info.render.calls || 0));
      trisStatus.textContent = String((renderer.info.render.triangles || 0));
      msAccum = 0;
      fpsFrames = 0;
      fpsTimer = now;
      const p = camera.position;
      const mode = debug ? "debug fly" : flight ? FlightState[flight.mode] : "loading";
      const g = grove?.visible;
      const treeInfo = g ? ` treesN=${g.near}/${grove!.nearTrees.length} treesF=${g.far}/${grove!.distant.length} tcull=${g.culled?1:0}` : '';
      const grassInfo = meadow ? ` grass=${meadow.visible.count}/${meadow.instances.length}` : '';
      const flags = `q=${quality} scale=${renderScale.toFixed(2)}${autoScale?"a":"f"} post=${enablePost?1:enableFog?"fog":0} shadow=${enableShadows?1:0} refl=${enableReflection?(viewMissesWater?"skip":1):0} stones=${enableStones?1:0} struct=${enableStructures?1:0} trees=${enableTrees?1:0} dens=${treeDensity} tlod=${enableTreeLod?1:0} grass=${enableGrass?1:0} dragonUpd=${enableDragonUpdate?1:0}${treeInfo}${grassInfo}`;
      routeStatus.textContent = debug
        ? `DEBUG · WASD move · Drag look · Shift fast · Scroll speed (${fly.baseSpeed.toFixed(0)} m/s) · pos (${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)}) · ${flags}`
        : `${mode} · Space takeoff, then hold to breathe fire · T tour · WASD/Arrows steer · Shift drive · Ctrl brake · X flap · Drag look · V rider view · pos (${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)}) · ${flags}`;
    }

    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);

  try {
    const meshData = await loadLandInWorker((stage) => { loadingDetail.textContent = stage; });
    loadingDetail.textContent = "Building slate texture...";
    const slateTex = makeSlateTexture();

    loadingDetail.textContent = "Building kingdom...";
    const land = new Land(meshData);
    const kingdom = new Kingdom(land);
    loadingDetail.textContent = "Building stone and gorge...";
    const stone = new Stone(land, null);
    const roadsTex = kingdom.paths.bakeTexture();
    riverU = createRiverPlane(reflectionRT.texture, reflectionDepth, fieldTex,
      stone.falls.map((f) => ({ x: f.p.x, z: f.p.z, width: f.width })), sunShadowNode);
    river = riverU.mesh;
    scene.add(river);

    if (enableTrees) {
      loadingDetail.textContent = "Growing grove...";
      const leavesTex = makeLeavesTexture();
      const mapleTex = makeTreeTexture(false);
      const firTex = makeTreeTexture(true);
      grove = new Grove(
        land,
        treeDensity,
        (_type, origin, tint, seed) => createGroveNearMaterial(leavesTex, origin, tint, seed),
        (origin, tint, seed) => createGroveFarMaterial(mapleTex, firTex, origin, tint, seed),
      );
      grove.showNear = enableTreesNear;
      grove.showFar = enableTreesFar;
      grove.cull = enableTreeCull;
      grove.lod = enableTreeLod;
      groveLod.value = enableTreeLod ? 1 : 0;
      scene.add(grove.group);
    }

    if (enableGrass) {
      loadingDetail.textContent = "Growing meadow...";
      const grassTex = makeGrassTexture();
      meadow = new Meadow(land, kingdom.paths, (_lod, root, tint, seed) => createMeadowMaterial(grassTex, root, tint, seed));
      scene.add(meadow.group);
    }

    if (enableFalls) {
      loadingDetail.textContent = "Building cataracts...";
      cataracts = new Cataracts(stone.falls, () => createFallsMaterial(), (pos,vel,seed) => createSprayMaterial(pos, vel, seed));
      scene.add(cataracts.group);
    }

    if (enableDrift) {
      loadingDetail.textContent = "Building drift...";
      const leafTex = makeFallingTexture();
      drift = new Drift(land, grove ? grove.nearTrees : [], (p,c,v) => createDriftMaterial(leafTex,p,c,v));
      scene.add(drift.group);
    }

    if (enableWakes) {
      const wakeMat = createWakeMaterial();
      wakes = new Wakes(wakeMat);
      scene.add(wakes.mesh);
    }

    if (enableBells) {
      windBells = new WindBells((src,col,rnd) => createWindBellsMaterial(src,col,rnd));
      scene.add(windBells.group);
    }

    loadingDetail.textContent = "Uploading terrain geometry...";
    const posAttr = new THREE.BufferAttribute(meshData.positions, 3);
    const normAttr = new THREE.BufferAttribute(meshData.normals, 3);
    const colAttr = new THREE.BufferAttribute(meshData.colors, 3);
    const indexAttr = new THREE.BufferAttribute(meshData.indices, 1);
    const terrainMaterial = createTerrainMaterial(fieldTex, slateTex, roadsTex, sunShadowNode);

    const terrainGroup = new THREE.Group();
    for (const tile of meshData.tiles) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", posAttr);
      geom.setAttribute("normal", normAttr);
      geom.setAttribute("color", colAttr);
      geom.setIndex(indexAttr);
      geom.setDrawRange(tile.first, tile.count);
      geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(tile.centerX, tile.centerY, tile.centerZ), tile.radius);
      terrainGroup.add(new THREE.Mesh(geom, terrainMaterial));
    }
    scene.add(terrainGroup);

    const solidMat = createWorldSolidMaterial(sunShadowNode, fieldTex, slateTex);
    // Static pieces are merged per ground cell, not into one mesh, so frustum
    // culling can still skip what is out of view (the original culls per block).
    const addMergedCells = (geoms: { g: THREE.BufferGeometry; x: number; z: number }[], cell: number) => {
      for (const bucket of groupByCell(geoms, (it) => it, cell)) {
        const merged = mergeGeometries(bucket.map((it) => it.g), false);
        if (!merged) continue;
        merged.computeBoundingSphere();
        scene.add(new THREE.Mesh(merged, solidMat));
      }
    };
    if (enableStructures) {
      addMergedCells(kingdom.groups.filter((g) => g.mesh.geometry).map((g) => ({ g: g.mesh.geometry, x: g.p.x, z: g.p.z })), 320);
    }

    if (enableStones) {
      const geoms: { g: THREE.BufferGeometry; x: number; z: number }[] = [];
      for (const rock of stone.rocks) {
        geoms.push({ g: rock.mesh.geometry, x: rock.p.x, z: rock.p.z });
        if (rock.foliage) geoms.push({ g: rock.foliage.geometry, x: rock.p.x, z: rock.p.z });
      }
      addMergedCells(geoms, 160);
    }

    herons = new Herons(land);
    scene.add(herons.mesh);

    const wyrmMat = createCrownMaterial(fieldTex, sunShadowNode);
    wyrm = new Wyrm(land, wyrmMat);
    try {
      scene.add(wyrm.setRider(await loadRider("/data/rider.bin")));
    } catch (err) {
      console.warn("Rider mesh not loaded; using the built-in rider.", err);
    }
    flight = new Flight(land, { gates: kingdom.gates, solids: kingdom.solids }, { arches: stone.arches, solids: stone.solids }, grove ? { trees: grove.nearTrees } : null);
    if (typeof prefs.assist === "boolean") flight.assist = prefs.assist;
    if (typeof prefs.comfort === "boolean") flight.comfort = prefs.comfort;
    if (typeof prefs.invert === "boolean") flight.invert = prefs.invert;
    if (typeof prefs.ultra === "boolean") flight.ultra = prefs.ultra;
    showPrefs();
    applyUltra(flight.ultra);
    if (stillAt !== null && !debug) { flight.still = stillAt; flight.tour(); flight.step(emptyInput(), 0); }
    wyrm.animate(flight.pose);
    syncCrown(flight.pose);
    scene.add(wyrm.mesh);
    breath = new Breath((p) => land.floor(p), createFlameMaterial, createSmokeMaterial);
    scene.add(breath.group);

    loadingBanner.classList.add("hidden");
    if (!debug && stillAt === null) {
      titleOverlay.classList.add("show");
      showCaption("Press Space to take flight", 2600);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    loadingDetail.textContent = `Failed to load terrain: ${message}`;
  }
}

void boot();
