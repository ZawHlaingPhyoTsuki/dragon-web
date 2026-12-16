// @ts-nocheck
import { MeshBasicNodeMaterial, DoubleSide, AdditiveBlending } from "three/webgpu";
import {
  abs, attribute, clamp, cos, dot, float, Fn, If, Discard,
  mix, normalize, sin, uniform, vec3, vec4,
  instancedBufferAttribute, positionLocal, fract, max,
} from "three/tsl";
import { SUN_DIR } from "./common.ts";

export function createFallsMaterial(): MeshBasicNodeMaterial {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false });
  const time = uniform(0);
  (mat as any).timeUniform = time;

  const uv = attribute("uv");
  const layer = attribute("layer");
  const height = attribute("height");
  const q = attribute("q");

  mat.colorNode = Fn(() => {
    const v = uv.y;
    const u = q.mul(0.016).add(layer.mul(0.434));
    const speed = float(4.91).div(max(height, float(1.0))).sqrt();
    const flow = v.sub(time.mul(speed));
    const stripes = sin(u.mul(33.0).add(flow.mul(18.0).add(layer.mul(2.0)))).mul(0.5).add(0.5);
    const foam = sin(u.mul(96.0).add(flow.mul(55.0)).add(stripes.mul(3.0))).mul(0.5).add(0.5);
    const body = clamp(stripes.mul(0.55).add(foam.mul(0.45)), float(0), float(1));
    const edge = clamp(float(1.0).sub(abs(uv.x.sub(0.5)).mul(2.0)).add(foam.mul(0.15)), float(0), float(1));
    const alpha = clamp(body.mul(0.45).add(edge.mul(0.35)).add(0.15).sub(v.mul(0.08)), float(0), float(1));
    If(alpha.lessThan(0.12), () => { Discard(); });

    const n = normalize(attribute("normal"));
    const ndl = clamp(dot(n, SUN_DIR), float(0), float(1));
    const light = vec3(0.45, 0.62, 0.72).add(vec3(0.75, 0.62, 0.32).mul(ndl.mul(0.5)));
    const col = mix(vec3(0.15, 0.42, 0.50), vec3(0.85, 0.92, 0.95), body.mul(edge)).mul(light);
    return vec4(col, alpha);
  })();
  return mat;
}

export function createSprayMaterial(posAttr: any, velAttr: any, seedAttr: any) {
  const mat = new MeshBasicNodeMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });
  const time = uniform(0);
  (mat as any).timeUniform = time;
  const iPos = instancedBufferAttribute(posAttr); // xyz + scale
  const iVel = instancedBufferAttribute(velAttr); // xyz + type
  const iSeed = instancedBufferAttribute(seedAttr); // x,y,z,w

  mat.positionNode = Fn(() => {
    const local = positionLocal.xy; // quad -1..1
    const kind = iVel.w; // 0 pool,1 mist,2 splash
    const f = fract(iSeed.x.add(time.mul(float(0.17).add(iSeed.y.mul(0.28))))).toVar();
    const p = iPos.xyz.toVar();
    const radius = iPos.w.mul(float(0.65).add(f.mul(0.85)));
    If(kind.lessThan(0.5), () => {
      p.addAssign(iVel.xyz.mul(f).mul(4.0));
      p.y.assign(float(0.172).add(iSeed.z.mul(0.183)));
      p.x.addAssign(local.x.mul(radius));
      p.z.addAssign(local.y.mul(radius));
    }).Else(() => {
      If(kind.greaterThan(1.5), () => {
        const tt = fract(time.mul(float(0.473).add(iSeed.y.mul(0.579))).add(iSeed.x)).toVar();
        p.addAssign(iVel.xyz.mul(tt).mul(float(3.16).add(iSeed.z.mul(8.46))));
        p.y.addAssign(tt.mul(float(1.0).sub(tt)).mul(float(8.1).add(iSeed.y.mul(23.5))));
        p.x.addAssign(local.x.mul(radius));
        p.y.addAssign(local.y.mul(radius).mul(float(0.88).add(abs(float(0.5).sub(tt)).mul(2.0))));
        f.assign(tt);
      }).Else(() => {
        p.addAssign(iVel.xyz.mul(f).mul(6.42));
        p.y.addAssign(f.mul(float(3.0).add(iSeed.y.mul(8.0))));
        p.x.addAssign(local.x.mul(radius));
        p.y.addAssign(local.y.mul(radius));
        p.z.addAssign(local.y.mul(radius).mul(0.0));
      });
    });
    return p;
  })();

  mat.colorNode = Fn(() => {
    const local = positionLocal.xy;
    const d = local.length();
    const kind = iVel.w;
    const f = fract(iSeed.x.add(time.mul(float(0.17).add(iSeed.y.mul(0.28)))));
    const a = clamp(float(1.0).sub(d), float(0), float(1)).mul(sin(f.mul(3.14159)));
    If(a.lessThan(0.02), () => { Discard(); });
    const mist = vec3(0.75, 0.86, 0.92).mul(float(0.8).add(iSeed.y.mul(0.2)));
    const splash = vec3(0.9, 1.2, 1.35).mul(float(0.7).add(iSeed.y.mul(0.3)));
    const col = kind.greaterThan(1.5).select(splash, mist);
    return vec4(col, a.mul(kind.greaterThan(1.5).select(float(0.8), float(0.25))));
  })();
  return mat;
}
