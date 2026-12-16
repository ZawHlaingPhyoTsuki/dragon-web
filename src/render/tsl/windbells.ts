// @ts-nocheck
import { MeshBasicNodeMaterial, DoubleSide, AdditiveBlending } from "three/webgpu";
import {
  abs, attribute, clamp, cos, sin, dot, float, Fn, If, Discard,
  mix, normalize, positionLocal, uniform, vec2, vec3, vec4,
  instancedBufferAttribute, cameraPosition, max,
} from "three/tsl";

export function createWindBellsMaterial(sourceAttr: any, colorAttr: any, randomAttr: any) {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, blending: AdditiveBlending, depthWrite: false });
  const time = uniform(0);
  const beast = uniform(vec3(0, -999, 0));
  const ahead = uniform(vec3(0, 0, 1));
  const windAmt = uniform(0);
  (mat as any).timeUniform = time;
  (mat as any).beastUniform = beast;
  (mat as any).aheadUniform = ahead;
  (mat as any).windUniform = windAmt;

  const iSource = instancedBufferAttribute(sourceAttr); // xyz + radius/length
  const iColor = instancedBufferAttribute(colorAttr);   // rgb + angle/t
  const iSeed = instancedBufferAttribute(randomAttr);   // x,y,z,kind

  mat.positionNode = Fn(() => {
    const local = positionLocal.xy;
    const p = iSource.xyz.toVar();
    const r = iSource.w.toVar();
    const seed = iSeed;
    const kind = seed.w;
    const phase = time.mul(float(2.17).add(seed.y)).add(seed.z.mul(35.15));
    const isBell = kind.greaterThan(0.5).and(kind.lessThan(6.5));

    If(isBell, () => {
      const angle = iColor.w.add(time.mul(0.37)).add(sin(seed.y.mul(3.14).add(time.mul(0.7))).mul(0.125));
      const u = cos(angle); const h = sin(angle);
      const approach = p.distance(beast).div(max(r, float(0.001)));
      const reveal = clamp(float(16.0).sub(approach).div(11.0), float(0), float(1));
      const flush = clamp(float(2.34).sub(approach).div(2.18), float(0), float(1)).mul(windAmt);
      const flight = flush.mul(float(0.36).add(seed.x.mul(0.74)));
      const ring = r.mul(float(1.0).add(sin(phase).mul(0.058)).add(seed.x.sub(0.5).mul(0.044)).add(flight.mul(0.67)));
      const high = kind.greaterThan(5.5).select(float(1), float(0));
      p.x.addAssign(u.mul(ring));
      p.y.addAssign(mix(float(0.617), float(0.79), high).mul(h).mul(ring).add(r.mul(0.182).mul(float(1).sub(high))));
      p.z.addAssign(high.mul(-1.0).mul(h).mul(ring).mul(0.57)).addAssign(r.mul(seed.y.sub(0.5).mul(0.472).sub(flight)));
      const bright = reveal.mul(float(0.47).add(seed.x.mul(0.43)).add(sin(phase).mul(0.29))).mul(float(0.76).add(flush.mul(0.78)));
      r.assign(float(0.18).add(seed.y.mul(0.414)).mul(float(1).add(high.mul(1.21)).add(flush.mul(0.62))));
      // hide when very dim
      If(bright.lessThan(0.001), () => { p.assign(vec3(0,0,-99999)); });
    }).Else(() => {
      p.x.addAssign(sin(phase).mul(0.56));
      p.y.addAssign(sin(phase.mul(0.63)).mul(0.67));
      p.z.addAssign(sin(phase.mul(0.27)));
      r.assign(r.mul(2.06));
    });

    // billboard quad
    // approximate RIGHT/UP from camera? use simple camera-facing in world XZ/Y
    const right = normalize(vec3(cameraPosition.z.sub(p.z), 0.0, p.x.sub(cameraPosition.x)));
    const up = vec3(0,1,0);
    const world = p.add(right.mul(local.x.mul(r))).add(up.mul(local.y.mul(r)));
    return world;
  })();

  mat.colorNode = Fn(() => {
    const local = positionLocal.xy;
    const rr = dot(local, local);
    const halo = clamp(float(1.0).sub(rr), float(0), float(1));
    const falloff = halo.mul(halo).div(float(1.0).add(rr.mul(8.0))).toVar();
    // leaf-like highlight for path motes/bells
    const phase = iSeed.z.mul(35.15);
    const leaf = abs(local.x.add(sin(phase).mul(0.062))).mul(1.21).add(abs(local.y).mul(0.653));
    falloff.addAssign(clamp(float(0.32).sub(leaf).div(0.284), float(0), float(1)).mul(4.47));
    const bright = float(1.0);
    return vec4(iColor.rgb, bright.mul(falloff).mul(0.35));
  })();

  return mat;
}
