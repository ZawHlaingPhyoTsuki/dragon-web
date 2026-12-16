import * as THREE from "three/webgpu";
import { color, mix, normalWorld, sin, time, vec3 } from "three/tsl";
import { createRenderer } from "./render/Renderer.ts";
import { Journey } from "./flight/journey.ts";
import { Site } from "./world/sites.ts";

async function boot(): Promise<void> {
  const app = document.getElementById("app");
  const backendStatus = document.getElementById("backend-status");
  const routeStatus = document.getElementById("route-status");
  if (!app || !backendStatus || !routeStatus) {
    throw new Error("Required DOM elements not found.");
  }

  let handle;
  try {
    handle = await createRenderer(app);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    backendStatus.textContent = `Unavailable (${message})`;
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
  scene.background = new THREE.Color(0x0d1b24);

  const width = app.clientWidth || window.innerWidth;
  const height = app.clientHeight || window.innerHeight;
  const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
  camera.position.set(0, 18, 42);
  camera.lookAt(0, 4, 0);

  const ambient = new THREE.AmbientLight(0x88aacc, 0.65);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xffdca8, 2.1);
  sun.position.set(18, 28, 22);
  scene.add(sun);

  // Simple TSL-shaded centerpiece verifying WebGPURenderer + TSL compilation.
  const pulse = sin(time.mul(1.6)).mul(0.5).add(0.5);
  const beaconMat = new THREE.MeshStandardNodeMaterial({
    roughness: 0.35,
    metalness: 0.45,
  });
  beaconMat.colorNode = mix(
    color(0x2e7a78),
    color(0xe9ae48),
    normalWorld.y.mul(0.5).add(0.5).mul(pulse.mul(0.35).add(0.65)),
  );
  beaconMat.emissiveNode = vec3(0.08, 0.14, 0.15).mul(pulse);

  const beacon = new THREE.Mesh(
    new THREE.OctahedronGeometry(2.6, 1),
    beaconMat,
  );
  beacon.position.set(0, 7, 0);
  scene.add(beacon);

  const grid = new THREE.GridHelper(120, 30, 0x3b636b, 0x1b323b);
  scene.add(grid);

  // Scaled overview of the ported 43s Journey spline & Site markers (1 unit = 50 m).
  const scale = 0.02;
  const zOffset = -22;
  const pathPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 215; i++) {
    const p = Journey.point((i / 215) * Journey.Seconds);
    pathPoints.push(
      new THREE.Vector3(p.x * scale, p.y * scale, p.z * scale + zOffset),
    );
  }
  const pathGeo = new THREE.BufferGeometry().setFromPoints(pathPoints);
  const pathLine = new THREE.Line(
    pathGeo,
    new THREE.LineBasicMaterial({ color: 0xf6ca82 }),
  );
  scene.add(pathLine);

  const siteGeo = new THREE.CylinderGeometry(0.35, 0.35, 1.2, 8);
  const siteMat = new THREE.MeshStandardNodeMaterial({
    color: 0xb32b13,
    roughness: 0.6,
  });
  for (const s of Site.All) {
    const marker = new THREE.Mesh(siteGeo, siteMat);
    marker.position.set(
      s.x * scale,
      Math.max(0.6, s.h * scale),
      s.z * scale + zOffset,
    );
    scene.add(marker);
  }

  const riderDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 12, 12),
    new THREE.MeshStandardNodeMaterial({
      color: 0x74c1a1,
      emissive: 0x265f5a,
    }),
  );
  scene.add(riderDot);

  const onResize = (): void => {
    const w = app.clientWidth || window.innerWidth;
    const h = app.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener("resize", onResize);

  const start = performance.now();
  const frame = (): void => {
    const elapsed = (performance.now() - start) * 0.001;
    const t = elapsed % Journey.Seconds;
    const pose = Journey.at(t);
    riderDot.position.set(
      pose.p.x * scale,
      pose.p.y * scale,
      pose.p.z * scale + zOffset,
    );

    beacon.rotation.y = elapsed * 0.65;
    beacon.rotation.x = Math.sin(elapsed * 0.4) * 0.25;

    const orbitAngle = elapsed * 0.14;
    camera.position.set(
      Math.sin(orbitAngle) * 44,
      20 + Math.sin(elapsed * 0.2) * 3,
      Math.cos(orbitAngle) * 44,
    );
    camera.lookAt(0, 4, 0);

    routeStatus.textContent = `Phase 0 test scene · Journey t=${t.toFixed(1)}s · ${Site.All.length} sites · ${forcedWebGL ? "remove ?webgl for WebGPU" : "add ?webgl to force WebGL2"}`;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

void boot();
