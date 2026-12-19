// @ts-nocheck
import * as THREE from "three/webgpu";
import {
  attribute,
  clamp,
  cos,
  dot,
  float,
  Fn,
  instancedBufferAttribute,
  max,
  mix,
  normalize,
  positionLocal,
  sin,
  vec2,
  vec3,
} from "three/tsl";
import { Axes, M, V, Rand } from "../core/geometry.ts";
import type { Land } from "./land.ts";
import { Shapes } from "./shapes.ts";
import { SUN_DIR } from "../render/tsl/common.ts";

type PoseLike = { time: number; p: V };

const MAX_HERONS = 72;

function createPlumeMaterial(
  atAttr: THREE.InstancedBufferAttribute,
  colorAttr: THREE.InstancedBufferAttribute,
  seedAttr: THREE.InstancedBufferAttribute,
) {
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });

  const at = instancedBufferAttribute(atAttr);
  const icol = instancedBufferAttribute(colorAttr);
  const iseed = instancedBufferAttribute(seedAttr);

  const localPos = positionLocal.toVar();
  const localN = attribute("normal").toVar();
  const dmat = attribute("dmat");

  const posNode = Fn(() => {
    const p = localPos.xyz.toVar();
    const n = localN.xyz.toVar();
    const x = p.x.abs();

    // wing animation for wing vertices (mat > 1.5)
    const lift = float(0.18).add(sin(iseed.x).mul(iseed.y).mul(0.894)).toVar();
    const wrist = float(0.009).add(sin(iseed.x.sub(0.74)).mul(iseed.y).mul(0.89)).toVar();
    const sweep = iseed.y.mul(cos(iseed.x.sub(0.317))).mul(0.77);
    const a = x.min(0.873);
    const b = max(float(0), x.sub(0.873));
    const wingX = a.mul(cos(lift)).add(b.mul(cos(wrist))).mul(p.x.sign());
    const wingY = p.y.add(a.mul(sin(lift))).add(b.mul(sin(wrist)));
    const wingZ = p.z.add(sweep.mul(x).mul(0.2));
    const t = clamp(x.sub(0.6).div(0.52), float(0), float(1)); const tt = t.mul(t).mul(float(3).sub(t.mul(2)));
    const bend = mix(lift, wrist, tt);
    const wingNx = n.x.sub(sin(bend).mul(p.x.sign()));

    const isWing = dmat.greaterThan(1.5);
    p.x.assign(mix(p.x, wingX, isWing));
    p.y.assign(mix(p.y, wingY, isWing));
    p.z.assign(mix(p.z, wingZ, isWing));
    n.x.assign(mix(n.x, wingNx, isWing));

    // body bob
    p.y.addAssign(p.x.mul(iseed.w).add(p.z.mul(iseed.z)).add(cos(iseed.x).mul(iseed.y).mul(0.116)));

    // rotate by yaw (color.w)
    const yaw = icol.w;
    const rr = vec2(cos(yaw), sin(yaw).negate());
    const front = vec2(rr.y.negate(), rr.x);
    const rx = p.x.mul(rr.x).add(p.z.mul(front.x));
    const rz = p.x.mul(rr.y).add(p.z.mul(front.y));
    p.x.assign(rx); p.z.assign(rz);
    const nx2 = n.x.mul(rr.x).add(n.z.mul(front.x));
    const nz2 = n.x.mul(rr.y).add(n.z.mul(front.y));
    n.x.assign(nx2); n.z.assign(nz2);

    // store world normal in varying-like via material? we'll compute in colorNode from normalLocal transformed is tricky.
    // Easier: use normalWorld from transformed normal by assigning positionNode only and relying on normalWorld approx? 
    // Instead, set a custom normal via normalNode below.
    (mat as any)._plumeN = n;

    const world = at.xyz.add(p.mul(at.w));
    return world;
  })();

  // We need a normal node that reflects our modified normal.
  // Approximate: use normalLocal modified the same way is hard because positionNode runs separately.
  // Simpler: recompute lighting in colorNode using a transformed normal attribute approximation.
  const normalNode = Fn(() => {
    // re-derive modified normal (cheap enough / small mesh)
    const p0 = positionLocal.xyz;
    const n = attribute("normal").toVar();
    const x = p0.x.abs();
    const lift = float(0.18).add(sin(iseed.x).mul(iseed.y).mul(0.894));
    const wrist = float(0.009).add(sin(iseed.x.sub(0.74)).mul(iseed.y).mul(0.89));
    const t = clamp(x.sub(0.6).div(0.52), float(0), float(1)); const tt = t.mul(t).mul(float(3).sub(t.mul(2)));
    const bend = mix(lift, wrist, tt);
    const isWing = dmat.greaterThan(1.5);
    n.x.assign(mix(n.x, n.x.sub(sin(bend).mul(p0.x.sign())), isWing));

    const yaw = icol.w;
    const rr = vec2(cos(yaw), sin(yaw).negate());
    const front = vec2(rr.y.negate(), rr.x);
    const nx2 = n.x.mul(rr.x).add(n.z.mul(front.x));
    const nz2 = n.x.mul(rr.y).add(n.z.mul(front.y));
    n.x.assign(nx2); n.z.assign(nz2);
    return normalize(n);
  })();

  mat.positionNode = posNode;
  mat.normalNode = normalNode;

  const colorNode = Fn(() => {
    const n = normalNode;
    // two-sided
    const nn = n.toVar();
    // simple two-sided lighting
    const ndl = dot(nn, SUN_DIR).abs();
    const lit = vec3(0.16, 0.188, 0.224).add(vec3(0.0, 0.21, 0.0).mul(nn.y.max(0))).add(vec3(1.964, 1.41, 0.846).mul(ndl.mul(0.35).add(0.08)));
    const base = attribute("color").rgb.mul(icol.rgb);
    // sqr like original
    const c = base.mul(base);
    return c.mul(lit.max(vec3(0.042)));
  })();

  mat.colorNode = colorNode;
  return mat;
}

export class Herons {
  readonly land: Land;
  readonly mesh: THREE.InstancedMesh;
  readonly count = { value: 0 };

  private readonly at = new Float32Array(MAX_HERONS * 4);
  private readonly color = new Float32Array(MAX_HERONS * 4);
  private readonly seed = new Float32Array(MAX_HERONS * 4);
  private readonly atAttr: THREE.InstancedBufferAttribute;
  private readonly colorAttr: THREE.InstancedBufferAttribute;
  private readonly seedAttr: THREE.InstancedBufferAttribute;

  constructor(land: Land) {
    this.land = land;
    const body = Herons.buildBody();
    const geom = body.geometry;
    // per-instance attributes
    this.atAttr = new THREE.InstancedBufferAttribute(this.at, 4);
    this.colorAttr = new THREE.InstancedBufferAttribute(this.color, 4);
    this.seedAttr = new THREE.InstancedBufferAttribute(this.seed, 4);
    geom.setAttribute("heronAt", this.atAttr);
    geom.setAttribute("heronColor", this.colorAttr);
    geom.setAttribute("heronSeed", this.seedAttr);

    const mat = createPlumeMaterial(this.atAttr, this.colorAttr, this.seedAttr);
    this.mesh = new THREE.InstancedMesh(geom, mat, MAX_HERONS);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  private static buildBody() {
    const m = new Shapes();
    const pearl = V.hex(0xf5eece);
    const ink = V.hex(0x21202a);
    const c = new V(0, 0.03, 0.06);
    m.tube(new V(0, 0.037, -0.671), c.up(0.071), new V(0, 0.038, 0.306), 0.033, 0.158, pearl, 1, 6, 8);
    m.tube(new V(0, 0.038, 0.306), new V(0, 0.009, 0.502), new V(0, 0.174, 0.636), 0.163, 0.047, pearl, 1);
    m.tube(new V(0, 0.174, 0.636), new V(0, 0.263, 0.87), new V(0, 0.241, 1.07), 0.054, 0.083, ink, 1);
    m.tube(new V(0, 0.253, 0.968), new V(0, 0.352, 1.14), new V(0, 0.249, 1.212), 0.085, 0.047, pearl, 1);
    m.tube(new V(0, 0.253, 1.16), new V(0, 0.23, 1.37), new V(0, 0.211, 1.61), 0.047, 0.003, V.hex(0xd7904c), 1);
    for (let side = -1; side <= 1; side += 2) {
      m.beam(new V(side * 0.043, -0.04, -0.24), new V(side * 0.094, -0.091, -1.132), 0.016, ink, 1, 4);
      const start = m.vCount;
      const along = 15;
      for (let j = 0; j <= along; j++) {
        const f = j / along;
        const x = 0.048 + 1.34 * f;
        const y = 0.08 + 0.133 * M.sin(f * 2.96);
        const edge = 0.31 + 0.19 * M.sin(f * 2.84) - 0.342 * f * f;
        const wide = 0.74 - 0.26 * f;
        for (let i = 0; i <= 3; i++) {
          const q = i / 3;
          const p = new V(side * x, y + 0.107 * M.sin(q * M.Pi), edge - q * wide);
          const color = V.lerp(pearl, ink, M.s(0.562, 0.88, q * 0.62 + f * 0.49));
          m.vert(p, new V(side * f * 0.22, 1, 0.36 * (0.43 - q)).unit, color, 2, f, q);
        }
      }
      m.grid(start, 3, along);
      for (let j = 0; j < 14; j++) {
        const f = j / 13;
        const wing = new V(side * 1.18, 0.157, 0.149 - f * 0.326);
        const tip = new V(side * (1.91 - 0.551 * f * f), -0.073 + 0.145 * f, 0.007 - 0.677 * f);
        const r = new V(side * 0.041, 0, 0.054);
        const nv = m.vCount;
        const middle = V.lerp(wing, tip, 0.68);
        m.vert(wing, V.Y, ink, 2, 0, 0);
        m.vert(middle.add(r), V.Y, ink, 2, 1, 0);
        m.vert(tip, V.Y, ink, 2, 1, 1);
        m.vert(middle.sub(r), V.Y, ink, 2, 0, 1);
        m.quad(nv, nv + 1, nv + 2, nv + 3);
      }
    }
    return m.bake()!;
  }

  prepare(hero: PoseLike): void {
    this.count.value = 0;
    this.group(hero.time, 1, new V(26, 204, 116), 1.63, 1.13, 231, 14.33, 1.18, 7, hero);
    this.group(hero.time, 13, new V(21, 24, 427), 9.18, 1.05, 158, 17.4, 0.776, 5, hero);
    this.group(hero.time, 15, new V(262, 708, 2466), 42.5, 1.46, 351, 19.57, 1.47, 9, hero);
    this.group(hero.time, 21, new V(433, 177, 3260), 42, -0.22, 183, 15, 1.34, 7, hero);
    this.group(hero.time, 8, new V(-315, 237, 1032), 14, -1.08, 212, 16.21, 1, 5, hero);
    this.mesh.count = this.count.value;
    this.atAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.seedAttr.needsUpdate = true;
  }

  private group(t: number, seed: number, anchor: V, cue: number, yaw: number, radius: number, speed: number, size: number, number: number, hero: PoseLike): void {
    const r = new Rand(seed);
    const phase = (t - cue) * speed / radius;
    const refFrame = Axes.fromAngles(yaw, 0, 0);
    const pivot = anchor.add(refFrame.f.scale(M.sin(phase) * radius)).add(refFrame.r.scale((1 - M.cos(phase)) * radius));
    const ax = Axes.fromAngles(yaw + phase, 0, 0);
    for (let i = 0; i < number; i++) {
      const side = i === 0 ? 0 : ((i % 2 === 0) ? 1 : -1) * ((i + 1) / 2 | 0);
      let loc = pivot.add(ax.localV(new V(side * r.range(4.17, 6.16), r.range(-1.33, 2.23), -M.abs(side) * r.range(3.03, 5.641))).scale(size));
      const ff = r.f();
      loc = loc.add(ax.r.scale(1.41 * M.sin(1.12 * t + 3.57 * i)));
      loc = new V(loc.x, M.max(this.land.floor(loc) + 19.2, loc.y + 2.133 * M.sin(0.68 * t + ff * 3) + 0.214 * M.sin(1.65 * t + i)), loc.z);
      const avoid = M.s(56, 8, loc.sub(hero.p).len);
      loc = loc.up(avoid * 11.5);
      const beat = 6.21 * t + ff * 8;
      const glide = M.s(-0.26, 0.719, M.sin(t * 1.24 + ff * 2 + seed));
      const n = this.count.value++;
      if (n >= MAX_HERONS) return;
      this.at[n * 4] = loc.x; this.at[n * 4 + 1] = loc.y; this.at[n * 4 + 2] = loc.z; this.at[n * 4 + 3] = r.range(0.78, 1.122) * size;
      const col = r.color(0xede7df, 0xfff8ec);
      this.color[n * 4] = col.x; this.color[n * 4 + 1] = col.y; this.color[n * 4 + 2] = col.z; this.color[n * 4 + 3] = yaw + phase + 0.073 * M.sin(t * 1.64 + i);
      this.seed[n * 4] = beat; this.seed[n * 4 + 1] = glide; this.seed[n * 4 + 2] = 0.119 * M.cos(t * 1.192 + i); this.seed[n * 4 + 3] = 0.16 * M.sin(t * 0.77 + ff);
    }
  }
}
