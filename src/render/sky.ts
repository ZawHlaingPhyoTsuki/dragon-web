import { BackSide, Mesh, MeshBasicNodeMaterial, SphereGeometry, type Texture } from "three/webgpu";
import { cameraPosition, normalize, positionWorld, sub } from "three/tsl";
import { sky, skyBase } from "./tsl/common.ts";

/**
 * Sky dome. With the Grain field texture it draws the original sky()
 * (cirrus and altocumulus); without it only the clear-sky gradient.
 * It is drawn after the opaque scene with a depth test, so only pixels
 * that no geometry covers are shaded (the original shades the sky in the
 * atmosphere pass for exactly those pixels).
 */
export function createSkyDome(fieldTex?: Texture): Mesh {
  const material = new MeshBasicNodeMaterial({
    side: BackSide,
    depthWrite: false,
    depthTest: true,
  });

  const dir = normalize(sub(positionWorld, cameraPosition));
  material.colorNode = fieldTex ? sky(dir, fieldTex) : skyBase(dir);

  // Radius stays inside the camera far plane (24500 m) in every direction.
  const mesh = new Mesh(new SphereGeometry(22000, 32, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000;
  return mesh;
}
