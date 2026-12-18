// @ts-nocheck
import { AdditiveBlending, DoubleSide, MeshBasicNodeMaterial, NormalBlending } from "three/webgpu";
import {
  attribute, clamp, cos, float, Fn, If, Discard, instancedBufferAttribute, length, mix,
  pow, sin, smoothstep, uniform, vec2, vec3,
} from "three/tsl";

/** Camera basis shared by both breath materials so billboards face the viewer. */
export const breathCamRight = uniform(vec3(1, 0, 0));
export const breathCamUp = uniform(vec3(0, 1, 0));
export const breathTime = uniform(0);

// Raw quad corner (-1..1). Not positionLocal: once positionNode is set,
// positionLocal reads back the displaced world position.
const corner = () => attribute("position", "vec3").xy;

function billboard(iA, iB) {
  return Fn(() => {
    const spin = iB.z;
    const c = cos(spin), s = sin(spin);
    const q = corner();
    const r = vec2(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c)));
    return iA.xyz.add(breathCamRight.mul(r.x).add(breathCamUp.mul(r.y)).mul(iA.w));
  })();
}

/** Wispy mask: soft disc broken up by a few drifting sine octaves. */
function wisps(q, seed) {
  const t = breathTime;
  const a = sin(q.x.mul(3.1).add(seed.mul(17.0)).add(t.mul(7.0))).mul(sin(q.y.mul(3.7).sub(seed.mul(11.0)).add(t.mul(5.3))));
  const b = sin(q.x.mul(6.3).sub(q.y.mul(4.1)).add(seed.mul(29.0)).sub(t.mul(9.1))).mul(0.5);
  return a.add(b).mul(0.25).add(0.75);
}

export function createFlameMaterial(aAttr, bAttr) {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending });
  const iA = instancedBufferAttribute(aAttr);
  const iB = instancedBufferAttribute(bAttr);
  mat.positionNode = billboard(iA, iB);

  const q = corner();
  const r = length(q);
  const heat = iB.x;
  const alpha = iB.y;
  const kind = iB.w;
  const seed = iB.z;

  mat.colorNode = Fn(() => {
    If(r.greaterThan(1.0), () => { Discard(); });
    // Blackbody-ish ramp: deep red -> orange -> yellow -> white-hot core.
    const red = vec3(0.9, 0.08, 0.01);
    const orange = vec3(1.0, 0.36, 0.04);
    const yellow = vec3(1.0, 0.78, 0.3);
    const white = vec3(1.0, 0.96, 0.86);
    const col = mix(red, orange, smoothstep(0.1, 0.45, heat)).toVar();
    col.assign(mix(col, yellow, smoothstep(0.45, 0.78, heat)));
    col.assign(mix(col, white, smoothstep(0.82, 1.0, heat)));
    // Hot centre of each puff burns brighter than its edge.
    const core = float(1).sub(smoothstep(0.0, 0.7, r));
    col.assign(mix(col, white, core.mul(smoothstep(0.7, 1.0, heat)).mul(0.5)));
    const isEmber = kind.greaterThan(0.5);
    const bright = isEmber.select(float(4.0), float(0.45).add(heat.mul(1.25)));
    return col.mul(bright);
  })();

  mat.opacityNode = Fn(() => {
    const isEmber = kind.greaterThan(0.5);
    const soft = pow(clamp(float(1).sub(r), 0.0, 1.0), float(1.6));
    const flame = soft.mul(wisps(q, seed)).mul(0.42);
    const spark = pow(clamp(float(1).sub(r), 0.0, 1.0), float(3.0));
    return isEmber.select(spark, flame).mul(alpha);
  })();
  return mat;
}

export function createSmokeMaterial(aAttr, bAttr) {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false, blending: NormalBlending });
  const iA = instancedBufferAttribute(aAttr);
  const iB = instancedBufferAttribute(bAttr);
  mat.positionNode = billboard(iA, iB);

  const q = corner();
  const r = length(q);
  const heat = iB.x;
  const alpha = iB.y;
  const seed = iB.z;

  mat.colorNode = Fn(() => {
    If(r.greaterThan(1.0), () => { Discard(); });
    // Dark soot, still glowing ember-orange while freshly born from the flame.
    const soot = vec3(0.09, 0.08, 0.075).add(vec3(0.05, 0.05, 0.055).mul(q.y.add(1.0).mul(0.5)));
    return mix(soot, vec3(0.9, 0.3, 0.05), heat.mul(0.8));
  })();
  mat.opacityNode = Fn(() => {
    const soft = pow(clamp(float(1).sub(r), 0.0, 1.0), float(1.3));
    return soft.mul(wisps(q.mul(0.7), seed)).mul(alpha).mul(0.38);
  })();
  return mat;
}
