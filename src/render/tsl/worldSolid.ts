import { MeshBasicNodeMaterial, DoubleSide } from "three/webgpu";
import { clamp, dot, float, normalWorld, positionWorld, vertexColor } from "three/tsl";
import { SUN_DIR } from "./common.ts";

export function createWorldSolidMaterial(sunShadowNode?: any): MeshBasicNodeMaterial {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  const n = normalWorld.normalize();
  const ndl = clamp(dot(n, SUN_DIR), float(0), float(1));
  const shadow = sunShadowNode ? sunShadowNode(positionWorld, n) : float(1);
  const light = float(0.28).add(ndl.mul(0.82).mul(shadow));
  mat.colorNode = vertexColor().rgb.mul(light);
  return mat;
}
