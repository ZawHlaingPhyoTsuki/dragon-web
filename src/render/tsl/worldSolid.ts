import { MeshBasicNodeMaterial, DoubleSide } from "three/webgpu";
import { clamp, dot, float, normalWorld, vertexColor } from "three/tsl";
import { SUN_DIR } from "./common.ts";

export function createWorldSolidMaterial(): MeshBasicNodeMaterial {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  const n = normalWorld.normalize();
  const ndl = clamp(dot(n, SUN_DIR), float(0), float(1));
  const light = float(0.28).add(ndl.mul(0.82));
  mat.colorNode = vertexColor().rgb.mul(light);
  return mat;
}
