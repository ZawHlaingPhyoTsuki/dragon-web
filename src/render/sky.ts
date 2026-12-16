import { BackSide, Mesh, MeshBasicNodeMaterial, SphereGeometry } from "three/webgpu";
import { cameraPosition, normalize, positionWorld, sub } from "three/tsl";
import { skyBase } from "./tsl/common.ts";

export function createSkyDome(): Mesh {
  const material = new MeshBasicNodeMaterial({
    side: BackSide,
    depthWrite: false,
  });

  const dir = normalize(sub(positionWorld, cameraPosition));
  material.colorNode = skyBase(dir);

  const mesh = new Mesh(new SphereGeometry(22000, 32, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
