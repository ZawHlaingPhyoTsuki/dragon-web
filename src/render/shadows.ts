// @ts-nocheck
import * as THREE from "three/webgpu";
import { Fn, dot, float, max, mix, smoothstep, step, texture, uniform, vec2, vec3, vec4, positionWorld } from "three/tsl";

export const SUN = new THREE.Vector3(0.301, 0.318, 0.912).normalize();
const negSun = SUN.clone().negate();
export const LX = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), negSun).normalize();
export const LY = new THREE.Vector3().crossVectors(negSun, LX).normalize();

export const shadowCenter0 = uniform(vec3(0));
export const shadowCenter1 = uniform(vec3(0));
export const shadowCenter2 = uniform(vec3(0));
export const shadowWidth0 = uniform(float(54));
export const shadowWidth1 = uniform(float(312));
export const shadowWidth2 = uniform(float(2190));
export const mirrorMode = uniform(float(0));

export interface Cascade {
  target: THREE.RenderTarget;
  center: THREE.Vector3;
  width: number;
  size: number;
}

function makeCascade(size: number, width: number): Cascade {
  const target = new THREE.RenderTarget(size, size, {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    depthBuffer: true,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  return { target, center: new THREE.Vector3(), width, size };
}

export function createCascades(): [Cascade, Cascade, Cascade] {
  // perf: lower shadow res for Iris Xe (was 2048/2048/3072)
  return [makeCascade(1024, 54), makeCascade(1024, 312), makeCascade(1536, 2190)];
}

export function updateCascade(c: Cascade, focus: THREE.Vector3, width: number): void {
  c.width = width;
  const unit = (width * 2) / c.size;
  const u = focus.dot(LX);
  const v = focus.dot(LY);
  const snapped = focus.clone()
    .sub(LX.clone().multiplyScalar(u - unit * Math.round(u / unit)))
    .sub(LY.clone().multiplyScalar(v - unit * Math.round(v / unit)));
  c.center.copy(snapped);
}

export function updateShadowUniforms(cascades: [Cascade, Cascade, Cascade]): void {
  shadowCenter0.value.set(cascades[0].center.x, cascades[0].center.y, cascades[0].center.z);
  shadowCenter1.value.set(cascades[1].center.x, cascades[1].center.y, cascades[1].center.z);
  shadowCenter2.value.set(cascades[2].center.x, cascades[2].center.y, cascades[2].center.z);
  shadowWidth0.value = cascades[0].width;
  shadowWidth1.value = cascades[1].width;
  shadowWidth2.value = cascades[2].width;
}

const sunDirN = vec3(SUN.x, SUN.y, SUN.z);
const lxN = vec3(LX.x, LX.y, LX.z);
const lyN = vec3(LY.x, LY.y, LY.z);

function sunUV(p: any, center: any, width: any) {
  const delta = p.sub(center);
  const qx = dot(delta, lxN).div(width);
  const qy = dot(delta, lyN).div(width);
  const nearFar = max(float(272.0), width.mul(4.1));
  const qz = float(0.55).sub(dot(delta, sunDirN).div(nearFar));
  return { uv: vec2(qx.mul(0.5).add(0.5), qy.mul(-0.5).add(0.5)), z: qz };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createSunShadowNode(cascades: [Cascade, Cascade, Cascade]) {
  const s0tex = cascades[0].target.texture;
  const s1tex = cascades[1].target.texture;
  const s2tex = cascades[2].target.texture;

  const pcf = (tex: any, uv: any, z: any, pixel: any) => {
    const s = pixel.mul(0.65);
    const a = step(z.sub(0.0015), texture(tex, uv.add(vec2(s, s))).r);
    const b = step(z.sub(0.0015), texture(tex, uv.sub(vec2(s, s))).r);
    const c = step(z.sub(0.0015), texture(tex, uv.add(vec2(s, s.negate()))).r);
    const d = step(z.sub(0.0015), texture(tex, uv.add(vec2(s.negate(), s))).r);
    return a.add(b).add(c).add(d).mul(0.25);
  };

  const border = (uv: any) => {
    const v = max(uv.x.sub(0.5).abs(), uv.y.sub(0.5).abs());
    return smoothstep(float(0.406), float(0.495), v);
  };

  return Fn(([p, n]: any[]) => {
    const a = sunUV(p.add(n.mul(0.04)).add(sunDirN.mul(0.028)), shadowCenter0, shadowWidth0);
    const b = sunUV(p.add(n.mul(0.26)).add(sunDirN.mul(0.22)), shadowCenter1, shadowWidth1);
    const c = sunUV(p.add(n.mul(1.64)).add(sunDirN.mul(0.91)), shadowCenter2, shadowWidth2);
    const t = border(a.uv);
    const f = border(b.uv);

    const sh = float(1.0).toVar();
    // outer
    const outer = mix(pcf(s2tex, c.uv, c.z, float(1.0 / 3072.0)), float(1.0), float(0.382).add(border(c.uv).mul(0.618)));
    sh.assign(mix(outer, sh, f.greaterThan(0.0).not()));
    // better: stepwise like original
    const sh2 = mix(pcf(s2tex, c.uv, c.z, float(1.0 / 1536.0)), float(1.0), float(0.382).add(border(c.uv).mul(0.618)));
    const sh1 = mix(mix(float(0.152), float(1.0), pcf(s1tex, b.uv, b.z, float(1.0 / 1024.0))), sh2, f);
    const sh0 = mix(pcf(s0tex, a.uv, a.z, float(1.0 / 1024.0)), sh1, t);
    // apply only when inside cascade
    const inside = f.lessThan(1.0).or(t.lessThan(1.0));
    return inside.select(sh0, float(1.0));
  });
}

export function createShadowDepthMaterial(cascadeIndex: 0 | 1 | 2) {
  const mat = new THREE.MeshBasicNodeMaterial();
  const center = cascadeIndex === 0 ? shadowCenter0 : cascadeIndex === 1 ? shadowCenter1 : shadowCenter2;
  const width = cascadeIndex === 0 ? shadowWidth0 : cascadeIndex === 1 ? shadowWidth1 : shadowWidth2;
  const p = positionWorld;
  const delta = p.sub(center);
  const nearFar = max(float(272.0), width.mul(4.1));
  const qz = float(0.55).sub(dot(delta, sunDirN).div(nearFar));
  // render to color as depth; also write clip-space via positionNode
  mat.colorNode = vec4(qz, float(0), float(0), float(1));

  // position in shadow clip space
  const qx = dot(delta, lxN).div(width);
  const qy = dot(delta, lyN).div(width);
  mat.positionNode = vec4(qx, qy, qz.mul(2.0).sub(1.0), float(1.0));
  return mat;
}
