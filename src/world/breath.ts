import * as THREE from "three/webgpu";
import { M, V, Rand } from "../core/geometry.ts";

/**
 * Dragon fire breath: a CPU-simulated particle jet drawn as camera-facing
 * billboards. Flames and embers share an additive mesh; the smoke that rolls
 * off the end of the jet uses normal blending.
 *
 * Instance layout (both meshes):
 *   iA = (x, y, z, size)       world-space centre and billboard half-size
 *   iB = (heat, alpha, spin, kind)  kind 0 flame, 1 ember, 2 smoke
 */

type FloorFn = (p: V) => number;

type MakeMat = (a: THREE.InstancedBufferAttribute, b: THREE.InstancedBufferAttribute) => THREE.Material;

const FlameRate = 520;     // flame puffs per second at full blast
const EmberRate = 70;      // sparks per second
const JetSpeed = 74;       // m/s out of the mouth
const SmokeChance = 0.3;   // fraction of dying flames that leave smoke

class Pool {
  readonly cap: number;
  n = 0;
  readonly px: Float32Array; readonly py: Float32Array; readonly pz: Float32Array;
  readonly vx: Float32Array; readonly vy: Float32Array; readonly vz: Float32Array;
  readonly age: Float32Array; readonly life: Float32Array;
  readonly s0: Float32Array; readonly s1: Float32Array;
  readonly seed: Float32Array; readonly kind: Float32Array;
  readonly a: Float32Array; readonly b: Float32Array;
  readonly attrA: THREE.InstancedBufferAttribute;
  readonly attrB: THREE.InstancedBufferAttribute;
  readonly mesh: THREE.InstancedMesh;

  constructor(cap: number, makeMat: MakeMat) {
    this.cap = cap;
    const f = () => new Float32Array(cap);
    this.px = f(); this.py = f(); this.pz = f();
    this.vx = f(); this.vy = f(); this.vz = f();
    this.age = f(); this.life = f(); this.s0 = f(); this.s1 = f();
    this.seed = f(); this.kind = f();
    this.a = new Float32Array(cap * 4);
    this.b = new Float32Array(cap * 4);
    this.attrA = new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.attrB = new THREE.InstancedBufferAttribute(this.b, 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("iA", this.attrA);
    g.setAttribute("iB", this.attrB);
    this.mesh = new THREE.InstancedMesh(g, makeMat(this.attrA, this.attrB), cap);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  spawn(p: V, v: V, life: number, s0: number, s1: number, seed: number, kind: number): number {
    if (this.n >= this.cap) return -1;
    const i = this.n++;
    this.px[i] = p.x; this.py[i] = p.y; this.pz[i] = p.z;
    this.vx[i] = v.x; this.vy[i] = v.y; this.vz[i] = v.z;
    this.age[i] = 0; this.life[i] = life;
    this.s0[i] = s0; this.s1[i] = s1;
    this.seed[i] = seed; this.kind[i] = kind;
    return i;
  }

  kill(i: number): void {
    const j = --this.n;
    if (i === j) return;
    this.px[i] = this.px[j]; this.py[i] = this.py[j]; this.pz[i] = this.pz[j];
    this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j]; this.vz[i] = this.vz[j];
    this.age[i] = this.age[j]; this.life[i] = this.life[j];
    this.s0[i] = this.s0[j]; this.s1[i] = this.s1[j];
    this.seed[i] = this.seed[j]; this.kind[i] = this.kind[j];
  }

  upload(): void {
    this.mesh.count = this.n;
    for (const attr of [this.attrA, this.attrB]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, Math.max(4, this.n * 4));
      attr.needsUpdate = true;
    }
  }
}

export class Breath {
  readonly group = new THREE.Group();
  private readonly flames: Pool;
  private readonly smoke: Pool;
  private readonly rng = new Rand(9127);
  private readonly floor: FloorFn;
  private prevMouth: V | null = null;
  private flameDebt = 0;
  private emberDebt = 0;
  private clock = 0;
  /** Smoothed 0..1 breath level (drives jaw, glow, sound and emission). */
  level = 0;

  constructor(floor: FloorFn, makeFlameMat: MakeMat, makeSmokeMat: MakeMat) {
    this.floor = floor;
    this.flames = new Pool(1600, makeFlameMat);
    this.smoke = new Pool(900, makeSmokeMat);
    // Smoke first, then the additive fire on top of it.
    this.smoke.mesh.renderOrder = 1;
    this.flames.mesh.renderOrder = 2;
    this.group.add(this.smoke.mesh, this.flames.mesh);
  }

  /** How hard the jet is firing right now (0 while the jaw is still opening). */
  get blast(): number { return M.s(0.35, 1, this.level); }

  get alive(): number { return this.flames.n + this.smoke.n; }

  update(dt: number, breathing: boolean, mouth: V, dir: V): void {
    // Jaw opens fast, closes a little slower.
    this.level = breathing ? Math.min(1, this.level + dt * 5.5) : Math.max(0, this.level - dt * 3.2);
    if (dt <= 0) { this.upload(); return; }
    this.clock += dt;

    // Head velocity so the jet launches from a moving dragon correctly.
    let carry = V.Zero;
    if (this.prevMouth) {
      const d = mouth.sub(this.prevMouth);
      const v = d.scale(1 / dt);
      if (v.len < 220) carry = v; // ignore teleports (resets, tour toggles)
    }
    const from = this.prevMouth && carry !== V.Zero ? this.prevMouth : mouth;
    this.prevMouth = mouth;

    const blast = this.blast;
    // Move existing particles first, then spawn: new puffs must start at the
    // mouth, not one frame's travel (metres at jet speed) in front of it.
    this.simulate(dt);
    if (blast > 0) this.emit(dt, blast, from, mouth, dir, carry);
    this.upload();
  }

  private cone(dir: V, spread: number): V {
    const side = Math.abs(dir.y) < 0.95 ? dir.cross(V.Y).unit : dir.cross(V.X).unit;
    const up = side.cross(dir);
    const a = this.rng.f() * M.Tau;
    const r = Math.sqrt(this.rng.f()) * spread;
    return dir.add(side.scale(Math.cos(a) * r)).add(up.scale(Math.sin(a) * r)).unit;
  }

  private emit(dt: number, blast: number, from: V, to: V, dir: V, carry: V): void {
    // A gentle pulse makes the stream feel alive rather than a steady hose.
    const pulse = 0.82 + 0.18 * Math.sin(this.clock * 23) * Math.sin(this.clock * 7.3 + 1);
    this.flameDebt += FlameRate * blast * pulse * dt;
    this.emberDebt += EmberRate * blast * dt;

    while (this.flameDebt >= 1) {
      this.flameDebt -= 1;
      // Spread spawns along the mouth's path this frame, and back-date them,
      // so fast flight doesn't leave gaps between puffs.
      const f = this.rng.f();
      const p0 = V.lerp(to, from, f);
      const d = this.cone(dir, 0.075 + 0.05 * this.rng.f());
      // A share of slow puffs keeps the stream solid right from the lips.
      const slow = this.rng.f() < 0.3;
      const speed = JetSpeed * (slow ? this.rng.range(0.15, 0.5) : this.rng.range(0.8, 1.15)) * (0.6 + 0.4 * blast);
      const v = carry.add(d.scale(speed));
      const life = slow ? this.rng.range(0.25, 0.5) : this.rng.range(0.6, 1.05);
      const i = this.flames.spawn(p0, v, life, this.rng.range(0.3, 0.45), slow ? this.rng.range(0.9, 1.5) : this.rng.range(1.9, 3.3), this.rng.f(), 0);
      if (i >= 0) this.advance(this.flames, i, f * dt);
    }
    // One-frame flare on the lips so the fire visibly starts between the jaws.
    for (let k = 0; k < 2; k++) {
      this.flames.spawn(to.add(dir.scale(0.4 * k)), carry, 1e-3, 0.5 + 0.2 * k, 0.5 + 0.2 * k, this.rng.f(), 0);
    }
    while (this.emberDebt >= 1) {
      this.emberDebt -= 1;
      const d = this.cone(dir, 0.22);
      const v = carry.scale(0.9).add(d.scale(JetSpeed * this.rng.range(0.45, 0.9)));
      const e = this.rng.f();
      const j = this.flames.spawn(V.lerp(to, from, e), v, this.rng.range(1.1, 2.3), this.rng.range(0.05, 0.11), this.rng.range(0.03, 0.07), this.rng.f(), 1);
      if (j >= 0) this.advance(this.flames, j, e * dt);
    }
  }

  private advance(pool: Pool, i: number, dt: number): void {
    pool.px[i] += pool.vx[i] * dt;
    pool.py[i] += pool.vy[i] * dt;
    pool.pz[i] += pool.vz[i] * dt;
    pool.age[i] += dt;
  }

  private simulate(dt: number): void {
    const fl = this.flames;
    const t = this.clock;
    for (let i = fl.n - 1; i >= 0; i--) {
      fl.age[i] += dt;
      const k = fl.age[i] / fl.life[i];
      if (k >= 1) {
        if (fl.kind[i] === 0 && this.rng.f() < SmokeChance) {
          const s = fl.s1[i];
          this.smoke.spawn(
            new V(fl.px[i], fl.py[i], fl.pz[i]),
            new V(fl.vx[i] * 0.35, fl.vy[i] * 0.35 + 1.5, fl.vz[i] * 0.35),
            this.rng.range(1.8, 3.2), s * 0.6, s * 1.7, this.rng.f(), 2,
          );
        }
        fl.kill(i);
        continue;
      }
      const ember = fl.kind[i] === 1;
      // Air drag pulls the jet to a stop; hot gas rises; turbulence grows with age.
      const drag = Math.exp(-(ember ? 1.3 : 1.7) * dt);
      fl.vx[i] *= drag; fl.vy[i] *= drag; fl.vz[i] *= drag;
      const sd = fl.seed[i] * 40;
      const swirl = (ember ? 10 : 30) * k * k;
      fl.vx[i] += swirl * Math.sin(t * 6.1 + sd + fl.py[i] * 0.35) * dt;
      fl.vy[i] += (ember ? -4.5 + 6 * (1 - k) : 11 * k) * dt + swirl * 0.6 * Math.sin(t * 5.3 + sd * 1.7) * dt;
      fl.vz[i] += swirl * Math.cos(t * 5.7 + sd + fl.px[i] * 0.35) * dt;
      this.advance(fl, i, dt);
      this.hitGround(fl, i);
    }
    const sm = this.smoke;
    for (let i = sm.n - 1; i >= 0; i--) {
      sm.age[i] += dt;
      if (sm.age[i] >= sm.life[i]) { sm.kill(i); continue; }
      const drag = Math.exp(-1.2 * dt);
      sm.vx[i] *= drag; sm.vy[i] = sm.vy[i] * drag + 2.4 * dt; sm.vz[i] *= drag;
      const sd = sm.seed[i] * 40;
      sm.vx[i] += 1.6 * Math.sin(t * 1.3 + sd) * dt;
      sm.vz[i] += 1.6 * Math.cos(t * 1.1 + sd) * dt;
      this.advance(sm, i, dt);
    }
  }

  /** Fire that reaches the ground splashes out sideways instead of sinking in. */
  private hitGround(pool: Pool, i: number): void {
    const p = new V(pool.px[i], pool.py[i], pool.pz[i]);
    const g = this.floor(p);
    if (!(pool.py[i] < g + 0.2)) return;
    pool.py[i] = g + 0.2;
    if (pool.vy[i] < 0) {
      const hit = -pool.vy[i];
      pool.vy[i] = pool.kind[i] === 1 ? hit * 0.35 : hit * 0.08;
      const spread = pool.kind[i] === 1 ? 0.25 : 0.55;
      const a = pool.seed[i] * M.Tau;
      pool.vx[i] += Math.cos(a) * hit * spread;
      pool.vz[i] += Math.sin(a) * hit * spread;
    }
  }

  private upload(): void {
    for (const pool of [this.flames, this.smoke]) {
      for (let i = 0; i < pool.n; i++) {
        const k = Math.min(1, pool.age[i] / pool.life[i]);
        const kind = pool.kind[i];
        let size: number, heat: number, alpha: number;
        if (kind === 0) {
          size = pool.s0[i] + (pool.s1[i] - pool.s0[i]) * Math.sqrt(k);
          heat = 1 - Math.pow(k, 0.75);
          alpha = 1 - M.s(0.55, 1, k); // full strength from the first frame
        } else if (kind === 1) {
          size = pool.s0[i] * (1 - 0.6 * k);
          heat = 1 - 0.7 * k;
          alpha = 1 - M.s(0.6, 1, k);
        } else {
          size = pool.s0[i] + (pool.s1[i] - pool.s0[i]) * Math.sqrt(k);
          heat = Math.max(0, 1 - k * 4);
          alpha = M.s(0, 0.15, k) * (1 - M.s(0.4, 1, k));
        }
        const o = i * 4;
        pool.a[o] = pool.px[i]; pool.a[o + 1] = pool.py[i]; pool.a[o + 2] = pool.pz[i]; pool.a[o + 3] = size;
        pool.b[o] = heat; pool.b[o + 1] = alpha; pool.b[o + 2] = pool.seed[i] * M.Tau + pool.age[i] * (pool.seed[i] - 0.5) * 3; pool.b[o + 3] = kind;
      }
      pool.upload();
    }
  }
}
