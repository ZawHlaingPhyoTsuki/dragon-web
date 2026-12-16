import * as THREE from "three/webgpu";
import { createRenderer } from "./render/Renderer.ts";
import { createSkyDome } from "./render/sky.ts";
import { createRiverPlane } from "./render/river.ts";
import { createTerrainMaterial } from "./render/tsl/surface.ts";
import { createCrownMaterial } from "./render/tsl/crown.ts";
import { loadLandInWorker } from "./world/loadLand.ts";
import { makeGrainTexture } from "./world/fields.ts";
import { makeSlateTexture } from "./world/slate.ts";
import { Paths } from "./world/paths.ts";
import { Land } from "./world/land.ts";
import { Wyrm } from "./world/wyrm.ts";
import { Journey } from "./flight/journey.ts";
import { FlyCamera } from "./flight/flyCamera.ts";

async function boot(): Promise<void> {
  const app = document.getElementById("app");
  const backendStatus = document.getElementById("backend-status");
  const fpsStatus = document.getElementById("fps-status");
  const routeStatus = document.getElementById("route-status");
  const loadingBanner = document.getElementById("loading-banner");
  const loadingDetail = document.getElementById("loading-detail");

  if (
    !app ||
    !backendStatus ||
    !fpsStatus ||
    !routeStatus ||
    !loadingBanner ||
    !loadingDetail
  ) {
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
  backendStatus.textContent =
    backend === "WebGPU"
      ? "WebGPU"
      : forcedWebGL
        ? "WebGL2 (forced by ?webgl)"
        : "WebGL2 (automatic fallback)";

  const scene = new THREE.Scene();

  const width = app.clientWidth || window.innerWidth;
  const height = app.clientHeight || window.innerHeight;
  const camera = new THREE.PerspectiveCamera(54, width / height, 0.32, 24500);
  camera.position.set(18, 206, -52);

  const fly = new FlyCamera(camera, renderer.domElement);
  fly.lookAt(0, 201, -3);

  const sky = createSkyDome();
  scene.add(sky);
  scene.add(createRiverPlane());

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
  let wyrmTime = 0;

  // Start rendering immediately while the worker builds terrain off-thread.
  let lastTime = performance.now();
  let fpsFrames = 0;
  let fpsTimer = lastTime;

  const animate = (now: number): void => {
    const dt = Math.min((now - lastTime) * 0.001, 0.1);
    lastTime = now;

    fly.update(dt);
    sky.position.copy(camera.position);
    if (wyrm) {
      wyrmTime += dt;
      const pose = Journey.at(0);
      pose.time = wyrmTime; // animate breathing/blink/wings while staying perched
      wyrm.animate(pose);
    }
    renderer.render(scene, camera);

    fpsFrames++;
    if (now - fpsTimer >= 250) {
      const fps = Math.round((fpsFrames * 1000) / (now - fpsTimer));
      fpsStatus.textContent = String(fps);
      fpsFrames = 0;
      fpsTimer = now;
      const p = camera.position;
      routeStatus.textContent = `WASD move · Drag look · Shift fast · Scroll speed (${fly.baseSpeed.toFixed(0)} m/s) · pos (${p.x.toFixed(0)}, ${p.y.toFixed(0)}, ${p.z.toFixed(0)})`;
    }

    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);

  try {
    const meshData = await loadLandInWorker((stage) => {
      loadingDetail.textContent = stage;
    });

    loadingDetail.textContent = "Building field/slate/path textures...";
    const fieldTex = makeGrainTexture();
    const slateTex = makeSlateTexture();
    const roadsTex = new Paths().bakeTexture();

    loadingDetail.textContent = "Uploading terrain geometry...";

    const posAttr = new THREE.BufferAttribute(meshData.positions, 3);
    const normAttr = new THREE.BufferAttribute(meshData.normals, 3);
    const colAttr = new THREE.BufferAttribute(meshData.colors, 3);
    const indexAttr = new THREE.BufferAttribute(meshData.indices, 1);

    const terrainMaterial = createTerrainMaterial(fieldTex, slateTex, roadsTex);

    const terrainGroup = new THREE.Group();
    for (const tile of meshData.tiles) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", posAttr);
      geom.setAttribute("normal", normAttr);
      geom.setAttribute("color", colAttr);
      geom.setIndex(indexAttr);
      geom.setDrawRange(tile.first, tile.count);
      geom.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(tile.centerX, tile.centerY, tile.centerZ),
        tile.radius,
      );
      terrainGroup.add(new THREE.Mesh(geom, terrainMaterial));
    }
    scene.add(terrainGroup);

    // Dragon at launch ledge (perched, animated). Phase 2 first part only.
    const land = new Land(meshData);
    const wyrmMat = createCrownMaterial(fieldTex);
    wyrm = new Wyrm(land, wyrmMat);
    const pose0 = Journey.at(0);
    pose0.time = 0;
    wyrm.animate(pose0);
    scene.add(wyrm.mesh);

    loadingBanner.classList.add("hidden");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    loadingDetail.textContent = `Failed to load terrain: ${message}`;
  }
}

void boot();
