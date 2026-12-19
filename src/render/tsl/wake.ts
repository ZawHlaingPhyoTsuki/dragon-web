// @ts-nocheck
import { MeshBasicNodeMaterial, DoubleSide, AdditiveBlending } from "three/webgpu";
import { abs, attribute, clamp, float, Fn, If, Discard, mix, positionWorld, vec3, vec4, uniform } from "three/tsl";

export function createWakeMaterial() {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, blending: AdditiveBlending, depthWrite: false });
  const time = uniform(0);
  (mat as any).timeUniform = time;

  mat.colorNode = Fn(() => {
    const uv = attribute("uv");
    const edge = uv.x.sub(0.5);
    const water = float(1.0).sub(clamp(abs(edge).mul(6.0), 0.0, 1.0)).mul(attribute("ao"));
    If(water.lessThan(0.01), () => { Discard(); });
    const c = mix(vec3(0.74, 0.82, 0.87), vec3(0.95, 0.95, 1.0), uv.y);
    return vec4(c, water.mul(0.55));
  })();

  return mat;
}
