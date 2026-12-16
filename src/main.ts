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
import { createCascades, createSunShadowNode, createShadowDepthMaterial, updateCascade, updateShadowUniforms } from "./render/shadows.ts";
import { Wyrm } from "./world/wyrm.ts";
import { FlyCamera } from "./flight/flyCamera.ts";
import { Journey } from "./flight/journey.ts";
import { V } from "./core/geometry.ts";
import { Flight, FlightState, emptyInput, type Input } from "./flight/flight.ts";

function isDebugMode(): boolean {
  return new URLSearchParams(window.location.search).has("debug");
}

async function boot(): Promise<void> {
  const app = document.getElementById("app");
  const backendStatus = document.getElementById("backend-status");
  const fpsStatus = document.getElementById("fps-status");
  const routeStatus = document.getElementById("route-status");
  const loadingBanner = document.getElementById("loading-banner");
  const loadingDetail = document.getElementById("loading-detail");

  if (!app || !backendStatus || !fpsStatus || !routeStatus || !loadingBanner || !loadingDetail) {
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

  const scene = new THREE.Scene();
  const width = app.clientWidth || window.innerWidth;
  const height = app.clientHeight || window.innerHeight;
  const camera = new THREE.PerspectiveCamera(54, width / height, 0.32, 24500);
  camera.position.set(18, 206, -52);

  const debug = isDebugMode();
  const fly = new FlyCamera(camera, renderer.domElement);
  fly.lookAt(0, 201, -3);

  const cascades = createCascades();
  const sunShadowNode = createSunShadowNode(cascades);
  const shadowMats = [createShadowDepthMaterial(0), createShadowDepthMaterial(1), createShadowDepthMaterial(2)];
  const shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  const shadowState = { lastOuter: -999, outerCenter: new THREE.Vector3() };

  const sky = createSkyDome();
  scene.add(sky);
  const river = createRiverPlane();
  scene.add(river);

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
    renderer.setSize(w, h);
  };
  window.addEventListener("resize", onResize);

  let wyrm: Wyrm | null = null;
  let flight: Flight | null = null;
  let herons: Herons | null = null;
  const keys = new Set<string>();
  let mouseDown = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "Space") {
      e.preventDefault();
      if (flight && !debug) {
        if (flight.mode === FlightState.Perched) flight.takeOff();
        else flight.tour(); // toggle guided/free like original
      }
    }
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));

  renderer.domElement.addEventListener("pointerdown", (e) => {
    if (debug || e.button !== 0) return;
    mouseDown = true; lastMouseX = e.clientX; lastMouseY = e.clientY;
    renderer.domElement.setPointerCapture(e.pointerId);
  });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!mouseDown || debug || !flight) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX; lastMouseY = e.clientY;
    flight.orbitBy(dx * 0.0035, dy * 0.0035);
  });
  renderer.domElement.addEventListener("pointerup", () => { mouseDown = false; });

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
    if (keys.has("KeyR")) i.lookY += 1;
    if (keys.has("KeyF")) i.lookY -= 1;
    if (keys.has("KeyX")) i.beat = 1;
    return i;
  }

  let lastTime = performance.now();
  let fpsFrames = 0;
  let fpsTimer = lastTime;
  let wyrmTime = 0;

  const animate = (now: number): void => {
    const dt = Math.min((now - lastTime) * 0.001, 0.1);
    lastTime = now;

    if (debug) {
      fly.update(dt);
      if (wyrm) {
        wyrmTime += dt;
        const pose = flight ? flight.pose : Journey.at(0.081);
        if (!flight) pose.time = wyrmTime;
        wyrm.animate(pose);
      }
    } else if (flight) {
      const inp = readInput();
      flight.step(inp, dt);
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
      if (wyrm) wyrm.animate(flight.pose);
      if (herons) herons.prepare(flight.pose);
    } else {
      // before flight is ready keep debug-style view
      fly.update(dt);
    }

    // Shadow cascades (3). Outer cascade cached for 3.1s.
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
    if (outerMoved || outerOld || shadowState.lastOuter < 0) {
      updateCascade(cascades[2], new THREE.Vector3(focus2.x, focus2.y, focus2.z), widthsArr[2]);
      shadowState.outerCenter.set(focus2.x, focus2.y, focus2.z);
      shadowState.lastOuter = nowSec;
    }
    updateShadowUniforms(cascades);
    sky.visible = false;
    river.visible = false;
    if (herons) herons.mesh.visible = false;
    for (let i = 2; i >= 0; i--) {
      scene.overrideMaterial = shadowMats[i] as any;
      renderer.setRenderTarget(cascades[i].target);
      renderer.clear();
      renderer.render(scene, shadowCam);
    }
    scene.overrideMaterial = null;
    renderer.setRenderTarget(null);
    sky.visible = true;
    river.visible = true;
    if (herons) herons.mesh.visible = true;

    sky.position.copy(camera.position);
    renderer.render(scene, camera);

    fpsFrames++;
    if (now - fpsTimer >= 250) {
      const fps = Math.round((fpsFrames * 1000) / (now - fpsTimer));
      fpsStatus.textContent = String(fps);
      fpsFrames = 0;
      fpsTimer = now;
      const p = camera.position;
      const mode = debug ? "debug fly" : flight ? FlightState[flight.mode] : "loading";
      routeStatus.textContent = debug
        ? `DEBUG · WASD move · Drag look · Shift fast · Scroll speed (${fly.baseSpeed.toFixed(0)} m/s) · pos (${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)})`
        : `${mode} · Space takeoff/tour · WASD/Arrows steer · Shift drive · Ctrl brake · X flap · Drag look · pos (${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)})`;
    }

    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);

  try {
    const meshData = await loadLandInWorker((stage) => { loadingDetail.textContent = stage; });
    loadingDetail.textContent = "Building field/slate textures...";
    const fieldTex = makeGrainTexture();
    const slateTex = makeSlateTexture();

    loadingDetail.textContent = "Building kingdom...";
    const land = new Land(meshData);
    const kingdom = new Kingdom(land);
    loadingDetail.textContent = "Building stone and gorge...";
    const stone = new Stone(land, null);
    const roadsTex = kingdom.paths.bakeTexture();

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

    const solidMat = createWorldSolidMaterial(sunShadowNode);
    const kingdomGroup = new THREE.Group();
    for (const g of kingdom.groups) {
      kingdomGroup.add(new THREE.Mesh(g.mesh.geometry, solidMat));
    }
    scene.add(kingdomGroup);

    const stoneGroup = new THREE.Group();
    for (const rock of stone.rocks) {
      stoneGroup.add(new THREE.Mesh(rock.mesh.geometry, solidMat));
      if (rock.foliage) stoneGroup.add(new THREE.Mesh(rock.foliage.geometry, solidMat));
    }
    scene.add(stoneGroup);

    herons = new Herons(land);
    scene.add(herons.mesh);

    const wyrmMat = createCrownMaterial(fieldTex, sunShadowNode);
    wyrm = new Wyrm(land, wyrmMat);
    flight = new Flight(land, { gates: kingdom.gates, solids: kingdom.solids }, { arches: stone.arches, solids: stone.solids }, null);
    wyrm.animate(flight.pose);
    scene.add(wyrm.mesh);

    loadingBanner.classList.add("hidden");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    loadingDetail.textContent = `Failed to load terrain: ${message}`;
  }
}

void boot();
