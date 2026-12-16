import { DoubleSide, Mesh, MeshBasicNodeMaterial, PlaneGeometry } from "three/webgpu";
import { cameraPosition, color, dot, float, max, mix, normalize, positionWorld, pow, sub, vec3 } from "three/tsl";

export function createRiverPlane(): Mesh {
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    opacity: 0.84,
    side: DoubleSide,
    depthWrite: false,
  });

  // Flat water tint with a light fresnel lift (no reflections yet).
  const viewDir = normalize(sub(cameraPosition, positionWorld));
  const fres = pow(float(1).sub(max(dot(vec3(0, 1, 0), viewDir), 0.0)), float(3));
  material.colorNode = mix(color(0x0b4a56), color(0x78b7c4), fres);

  const mesh = new Mesh(new PlaneGeometry(28000, 30000), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0, 800);
  mesh.renderOrder = 1;
  return mesh;
}
