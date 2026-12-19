import * as THREE from "three/webgpu";
import { Frustum, Matrix4, Vector3, Sphere } from "three/webgpu";
import { M, V, Rand } from "../core/geometry.ts";
import { Shapes } from "./shapes.ts";
import { Journey } from "../flight/journey.ts";
import { Site, Bound } from "./sites.ts";
import type { Land } from "./land.ts";

export type GroveInstance = {
  p: V; size: number; col: V; a: number; kind: number; seed: number; type: number; rnd: number;
};

type Block = { cx: number; cy: number; cz: number; r: number; items: number[] };

const TYPES = 4;
const BARK = V.hex(0x48312c);

// Near-tree level of detail, as in the original Grove.cs Prepare and Grove.hlsl:
// detailed maples are drawn within GROVE_NEAR_MAX and fade out (dithered) from
// GROVE_FADE_NEAR_START to GROVE_FADE_NEAR_END; beyond GROVE_FAR_MIN the same
// tree is also drawn as a billboard that fades in from GROVE_FADE_FAR_START to
// GROVE_FADE_FAR_END. The overlap is a crossfade, so there is no visible pop.
export const GROVE_NEAR_MAX = 215;
export const GROVE_FAR_MIN = 152;
export const GROVE_FADE_NEAR_START = 156;
export const GROVE_FADE_NEAR_END = 212;
export const GROVE_FADE_FAR_START = 154;
export const GROVE_FADE_FAR_END = 211;
/** Billboard seed.z flag for a near tree drawn as a distant billboard. */
export const GROVE_IMPOSTOR = -1;

function pad(m: Shapes, r: Rand, p: V, scale: number, col: V, away: V): void {
  for (let i = 0; i < 5; i++) {
    const a = r.range(0, M.Tau), k = r.range(-.72, 1.1);
    let u = new V(M.cos(a), r.range(-.235, .235), M.sin(a)).unit;
    let w = new V(-M.sin(a) * M.cos(k), M.sin(k), M.cos(a) * M.cos(k));
    if (i === 2) w = V.Y;
    u = u.scale(scale * r.range(.882, 1.41));
    w = w.scale(scale * r.range(.58, 1.14));
    const q = p.add(r.disc(.53 * scale)).up(r.range(-.52, .51) * scale);
    const j = m.vCount;
    for (let l = 0; l < 4; l++) {
      const dir = u.scale((l === 0 || l === 3) ? -1 : 1).add(w.scale(l < 2 ? -1 : 1));
      const normal = away.scale(.7).add(V.Y.scale(.72)).add(dir.unit.scale(.95)).unit;
      m.vert(q.add(dir), normal, col, 1, (l === 0 || l === 3) ? 0 : 1, l < 2 ? 0 : 1, .76 + .22 * normal.y, r.f());
    }
    m.quad(j, j + 1, j + 2, j + 3);
  }
}

function buildMaple(seed: number): THREE.BufferGeometry {
  const r = new Rand(seed);
  const m = new Shapes();
  const height = r.range(12.1, 16.5);
  const basePt = V.Y.scale(-1.81), bend = r.disc(1.83).up(6.21), peak = r.disc(2.61).up(height);
  m.tube(basePt, bend, peak, .888, .127, BARK, 0, 12, 12, .119);
  for (let i = 0; i < 9; i++) {
    const off = r.ring(r.range(1.6, 3.87));
    m.tube(Shapes.mix(basePt, bend, peak, r.range(.176, .32)), off.scale(.26), off.up(-.87), .42, .071, BARK, 0, 5, 6, .17);
  }
  for (let j = 0; j < 11; j++) {
    const ratio = j / 11;
    const origin = Shapes.mix(basePt, bend, peak, r.range(.34, .493) + ratio * .41);
    const a = j * 2.394 + seed;
    const dir = new V(M.cos(a), 0, M.sin(a));
    const tip = origin.add(dir.scale(r.range(6.56, 9.13) * (1 - .52 * ratio))).add(V.Y.scale(r.range(2.5, 5.232)));
    const elbow = V.lerp(origin, tip, .523).add(r.disc(2.177)).up(r.range(-1.4, 1.75));
    const c = BARK.scale(r.range(.67, 1.12));
    m.tube(origin, elbow, tip, .336 - .137 * ratio, .048, c, 0, 6, 7, .128);
    for (let k2 = 0; k2 < 5; k2++) {
      const q = Shapes.mix(origin, elbow, tip, .29 + k2 * .157);
      const target = q.add(r.ring(r.range(1.78, 3.838))).up(r.range(.41, 3.177));
      const branch = V.lerp(q, target, .5).up(r.range(-1.23, 1.21));
      m.tube(q, branch, target, .131, .015, BARK, 0, 4, 5, .091);
      for (let l = 0; l < 3; l++) {
        const p = Shapes.mix(q, branch, target, r.range(.644, .98));
        const leafPt = p.add(r.disc(1.72)).up(r.range(.28, 1.38));
        m.tube(p, V.lerp(p, leafPt, .37).up(.283), leafPt, .053, .011, BARK, 0, 2, 4);
        const brightness = r.range(.83, 1.13) * (.72 + leafPt.y * .017);
        const color = new V(brightness, brightness * r.range(.73, 1.49), brightness * .92);
        pad(m, r, leafPt, r.range(1.18, 2.04), color, leafPt.sub(peak.scale(.67)).unit);
      }
    }
  }
  return m.bake()!.geometry;
}

function makeBillboardGeometry(): THREE.BufferGeometry {
  // 3 crossed quads (18 verts / 18 indices) matching original low-mid sprite layout.
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const quadDirs = [0, Math.PI / 2, Math.PI / 4];
  for (let qi = 0; qi < 3; qi++) {
    const a = quadDirs[qi];
    const dx = Math.sin(a), dz = Math.cos(a);
    const base = pos.length / 3;
    const corners = [[-0.5,0],[0.5,0],[0.5,1],[-0.5,1]];
    for (const [qx,qy] of corners) {
      pos.push(dx*qx, qy, dz*qx);
      uv.push(qx + 0.5, 1 - qy);
    }
    idx.push(base, base+1, base+2, base, base+2, base+3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function makeBlocks(items: GroveInstance[], cell: number): Block[] {
  const map = new Map<string, Block>();
  for (let i = 0; i < items.length; i++) {
    const t = items[i];
    const kx = Math.floor(t.p.x / cell);
    const kz = Math.floor(t.p.z / cell);
    const key = kx + "," + kz;
    let b = map.get(key);
    if (!b) { b = { cx: (kx + 0.5) * cell, cy: 0, cz: (kz + 0.5) * cell, r: 0, items: [] }; map.set(key, b); }
    b.items.push(i);
  }
  const blocks: Block[] = [];
  for (const b of map.values()) {
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const idx of b.items) {
      const t = items[idx];
      const y = t.p.y + 10 * t.size;
      const r = 12 * t.size;
      if (t.p.x - r < minX) minX = t.p.x - r;
      if (t.p.x + r > maxX) maxX = t.p.x + r;
      if (y - r < minY) minY = y - r;
      if (y + r > maxY) maxY = y + r;
      if (t.p.z - r < minZ) minZ = t.p.z - r;
      if (t.p.z + r > maxZ) maxZ = t.p.z + r;
    }
    b.cx = (minX + maxX) * 0.5; b.cy = (minY + maxY) * 0.5; b.cz = (minZ + maxZ) * 0.5;
    const dx = maxX - b.cx, dy = maxY - b.cy, dz = maxZ - b.cz;
    b.r = Math.sqrt(dx*dx + dy*dy + dz*dz) + 40; // generous margin
    blocks.push(b);
  }
  return blocks;
}

export class Grove {
  readonly land: Land;
  readonly nearTrees: GroveInstance[] = [];
  readonly distant: GroveInstance[] = [];
  readonly nearBlocks: Block[] = [];
  readonly farBlocks: Block[] = [];

  readonly nearMeshes: THREE.InstancedMesh[] = [];
  readonly nearAttrs: { origin: THREE.InstancedBufferAttribute; tint: THREE.InstancedBufferAttribute; seed: THREE.InstancedBufferAttribute; max: number; }[] = [];
  readonly farMesh: THREE.InstancedMesh;
  readonly farOrigin: THREE.InstancedBufferAttribute;
  readonly farTint: THREE.InstancedBufferAttribute;
  readonly farSeed: THREE.InstancedBufferAttribute;

  maxFar = 0;
  readonly group = new THREE.Group();
  readonly density: number;
  showNear = true;
  showFar = true;
  cull = true;
  /** Distance LOD for near trees (original behaviour). Off draws every in-view maple in 3D. */
  lod = true;

  constructor(
    land: Land,
    density: number,
    nearMatFactory: (type: number, origin: THREE.InstancedBufferAttribute, tint: THREE.InstancedBufferAttribute, seed: THREE.InstancedBufferAttribute) => THREE.Material,
    farMatFactory: (origin: THREE.InstancedBufferAttribute, tint: THREE.InstancedBufferAttribute, seed: THREE.InstancedBufferAttribute) => THREE.Material,
  ) {
    this.land = land;
    this.density = Math.max(0.25, Math.min(1, density));

    this.placeTrees();
    // Room for every near tree too, drawn as a billboard when far away.
    this.maxFar = this.distant.length + this.nearTrees.length;
    this.nearBlocks.push(...makeBlocks(this.nearTrees, 260));
    this.farBlocks.push(...makeBlocks(this.distant, 235));

    // Near meshes: one per type
    const perType = [0,0,0,0];
    for (const t of this.nearTrees) perType[t.type] = (perType[t.type] || 0) + 1;
    for (let i = 0; i < TYPES; i++) {
      const maxPerType = Math.max(64, perType[i] + 8);
      const origin = new THREE.InstancedBufferAttribute(new Float32Array(maxPerType * 4), 4);
      const tint = new THREE.InstancedBufferAttribute(new Float32Array(maxPerType * 4), 4);
      const seed = new THREE.InstancedBufferAttribute(new Float32Array(maxPerType * 4), 4);
      const g = buildMaple(1724 + i * 123);
      g.setAttribute("iOrigin", origin);
      g.setAttribute("iTint", tint);
      g.setAttribute("iSeed", seed);
      const mesh = new THREE.InstancedMesh(g, nearMatFactory(i, origin, tint, seed), maxPerType);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.groveKind = "near";
      this.nearMeshes.push(mesh);
      this.nearAttrs.push({ origin, tint, seed, max: maxPerType });
      this.group.add(mesh);
    }

    const fg = makeBillboardGeometry();
    this.farOrigin = new THREE.InstancedBufferAttribute(new Float32Array(this.maxFar * 4), 4);
    this.farTint = new THREE.InstancedBufferAttribute(new Float32Array(this.maxFar * 4), 4);
    this.farSeed = new THREE.InstancedBufferAttribute(new Float32Array(this.maxFar * 4), 4);
    fg.setAttribute("iOrigin", this.farOrigin);
    fg.setAttribute("iTint", this.farTint);
    fg.setAttribute("iSeed", this.farSeed);
    this.farMesh = new THREE.InstancedMesh(fg, farMatFactory(this.farOrigin, this.farTint, this.farSeed), this.maxFar);
    this.farMesh.frustumCulled = false;
    this.farMesh.count = 0;
    this.farMesh.userData.groveKind = "far";
    this.group.add(this.farMesh);
  }

  private color(rng: Rand, red: number): V {
    const leaf = rng.color(0x294436, 0x758448);
    const maple = rng.f() < .76 ? rng.color(0x941d28, 0xe5461b) : rng.color(0xac2a17, 0xe99635);
    return V.lerp(leaf, maple, M.s(.34, .86, red * .68 + rng.f() * .51));
  }

  treeAt(x: number, z: number, scale: number, col: V, optional = false): void {
    if (Site.reserved(x, z) || (optional && Math.abs(x - Journey.route(z)) < 26)) return;
    let xx = x;
    if (z > 811 && z < 897) {
      const gap = x - Journey.route(z);
      if (gap > 0 && gap < 29) xx += M.s(897, 865, z) * M.s(811, 842, z) * M.max(0, 27 - gap);
    }
    const p = this.land.point(xx, z);
    const type = (this.nearTrees.length % TYPES) | 0;
    this.nearTrees.push({ p, size: scale, col, a: (this.nearTrees.length * 1.618) % M.Tau, kind: 1, seed: ((this.nearTrees.length * 9301 + 49297) % 233280) / 233280, type, rnd: ((this.nearTrees.length * 0.37) % 1) });
  }

  private placeTrees(): void {
    const rng = new Rand(3848);
    const d = this.density;
    const keep = (v: number) => ((Math.sin(v * 127.1 + 311.7) * 43758.5453) % 1 + 1) % 1 < d;

    let seq = 0;
    for (let j = -11; j <= 22; j++) for (let i = -14; i <= 14; i++) {
      const x = i * 63, z = j * 63;
      for (let k = 0; k < 59; k++) {
        const u = x + rng.range(-31.5, 31.5), w = z + rng.range(-31.5, 31.5);
        const track = Journey.route(w), dx = M.abs(u - track);
        const wood = M.window(482, 641, 921, 1010, w);
        if (dx < 14.2 + 8.5 * (1 - wood)) continue;
        const f = M.fb(u * .0064, w * .0076 + 13);
        const meadow = M.s(274, 134, dx) * M.window(9, 84, 519, 617, w);
        let amount = M.lerp(M.s(.45, .676, f) * .64, .806, wood * M.s(287, 129, dx));
        if (w < 56 && M.abs(u) < 88) amount = 0;
        if (rng.f() > amount * (1 - .982 * meadow)) continue;
        const p = this.land.point(u, w);
        if (p.y < 1.36 || p.y > 325 || this.land.normal(u, w).y < .642) continue;
        let size = rng.range(.44, 1.254);
        if (wood > .16 && dx < 62) size *= rng.range(.746, 1.475);
        seq++;
        if (keep(seq)) this.treeAt(u, w, size, this.color(rng, wood));
      }
    }
    this.treeAt(-28, 3, 1.01, V.hex(0xe13616));
    this.treeAt(19, -2.1, 1.18, V.hex(0xb72118));
    this.treeAt(-25, 5, 1.02, this.color(rng, 1));
    this.treeAt(25, 4, .94, this.color(rng, 1));
    this.treeAt(-27, 336, .98, this.color(rng, 1), true);
    for (let i = 0; i < 70; i++) {
      const z = rng.range(193, 580);
      const x = Journey.route(z) + (i % 2 === 0 ? 1 : -1) * rng.range(35, 156);
      if (this.land.sample(x, z) > 1.56) this.treeAt(x, z, rng.range(.57, 1.24), this.color(rng, .88));
    }

    const seedlings = new Rand(19490);
    for (let j = -22; j <= 30; j++) for (let i = -22; i <= 22; i++) {
      const cx = i * 235, cz = j * 235;
      const dist = M.max(M.abs(cx), M.abs(cz - 960));
      if (dist > 6190) continue;
      let n = Math.floor(M.lerp(661, 107, M.s(480, 3960, dist)));
      n = Math.max(1, Math.floor(n * d));
      for (let k = 0; k < n; k++) {
        const x = cx + rng.range(-117.5, 117.5), z = cz + rng.range(-117.5, 117.5);
        const dx = M.abs(x - Journey.route(z));
        if (M.abs(x) < 300 && z > -82 && z < 951 && dx < 209) continue;
        if (dx < 25 && z < 1850) continue;
        const h = this.land.sample(x, z);
        if (h < 1.17 || h > 936 || Site.reserved(x, z, 6)) continue;
        const slope = this.land.normal(x, z, 4).y;
        if (slope < .293 || rng.f() > M.s(.274, .69, slope)) continue;
        const cluster = M.fb(x * .00482, z * .00411);
        if (rng.f() > M.s(.276, .557, cluster) * M.s(914, 514, h)) continue;
        const alt = M.s(164, 510, h);
        const pine = rng.f() < .227 + .66 * alt + .41 * M.n(x * .0032, z * .0032);
        const size = rng.range(.46, 1.29) * (1 - .29 * alt) * (1 + .326 * M.s(765, 3018, dist));
        const col = pine ? rng.color(0x162c26, 0x526735) : this.color(rng, M.s(.47, .73, M.n(x * .00143 + 10, z * .0021)));
        this.distant.push({ p: new V(x, h - 2.1 * size, z), size, col, a: rng.range(0, M.Tau), kind: pine ? 2 : 1, seed: rng.f(), type: -1, rnd: rng.f() });

        const spread = M.s(.31, .64, cluster) * M.s(5100, 2500, dist);
        const neighbours = Math.floor(seedlings.f() + spread * 1.65 * d);
        for (let child = 0; child < neighbours; child++) {
          const offset = seedlings.ring(seedlings.range(6, 20));
          const uu = x + offset.x, ww = z + offset.z;
          const y = this.land.sample(uu, ww);
          if (y < 1.39 || M.abs(y - h) > 15 || Site.reserved(uu, ww, 4)) continue;
          if (M.abs(uu - Journey.route(ww)) < (ww < 900 ? 42 : 29) && ww < 1850) continue;
          const size2 = size * seedlings.range(.51, .931);
          const shade = col.scale(seedlings.range(.741, 1.184));
          this.distant.push({ p: new V(uu, y - 1.51 * size2, ww), size: size2, col: shade, a: seedlings.f() * M.Tau, kind: pine ? 2 : 1, seed: seedlings.f(), type: -1, rnd: seedlings.f() });
        }
      }
    }
  }

  treeBounds(): Bound[] {
    // collisions for near trees (stable)
    return this.nearTrees.map((t) => new Bound(t.p, .643 * t.size, t.size * 11.58));
  }

  private readonly _projScreen = new Matrix4();
  private readonly _frustum = new Frustum();
  private readonly _sphere = new Sphere();
  private readonly _lastCam = new Vector3(Infinity, Infinity, Infinity);
  private _lastProj = new Float32Array(16);
  private readonly _impostors: GroveInstance[] = [];

  /** Visible instance counts after last prepare (for HUD/debug). */
  readonly visible = { near: 0, far: 0, nearBlocks: 0, farBlocks: 0, culled: true };

  prepare(camera: THREE.Camera): void {
    // Read camera matrices only; never mutate camera (main manages matrices/X-flip manually).
    const camPos = (camera as any).matrixWorld?.elements
      ? { x: (camera as any).matrixWorld.elements[12], y: (camera as any).matrixWorld.elements[13], z: (camera as any).matrixWorld.elements[14] }
      : camera.position;
    const dxm = camPos.x - this._lastCam.x;
    const dym = camPos.y - this._lastCam.y;
    const dzm = camPos.z - this._lastCam.z;
    const pm = (camera as any).projectionMatrix?.elements as number[] | undefined;
    const vm = (camera as any).matrixWorldInverse?.elements as number[] | undefined;
    let changed = dxm*dxm + dym*dym + dzm*dzm > 0.25*0.25;
    if (!changed && pm && vm) {
      for (let i = 0; i < 16; i++) {
        const v = pm[i] + vm[i];
        if (Math.abs(v - this._lastProj[i]) > 1e-4) { changed = true; break; }
      }
    } else if (!pm || !vm) {
      changed = true;
    }
    if (!changed) return;
    this._lastCam.set(camPos.x, camPos.y, camPos.z);
    if (pm && vm) for (let i = 0; i < 16; i++) this._lastProj[i] = pm[i] + vm[i];

    this._projScreen.multiplyMatrices((camera as any).projectionMatrix, (camera as any).matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projScreen);
    this.visible.culled = this.cull;

    // Near trees (detailed maples): block-culled by frustum only, no distance pop.
    const counts = [0,0,0,0];
    let nearBlocksVisible = 0;
    const pushNear = (t: GroveInstance) => {
      const ti = t.type % TYPES;
      const a = this.nearAttrs[ti];
      const n = counts[ti];
      if (n >= a.max) return;
      const o = n * 4;
      a.origin.array[o] = t.p.x; a.origin.array[o+1] = t.p.y; a.origin.array[o+2] = t.p.z; a.origin.array[o+3] = t.size;
      a.tint.array[o] = t.col.x; a.tint.array[o+1] = t.col.y; a.tint.array[o+2] = t.col.z; a.tint.array[o+3] = t.a;
      a.seed.array[o] = t.seed; a.seed.array[o+1] = t.rnd; a.seed.array[o+2] = t.kind; a.seed.array[o+3] = t.rnd;
      counts[ti] = n + 1;
    };
    // Near trees past GROVE_FAR_MIN are also drawn as billboards (pushed below).
    const impostors: GroveInstance[] = this._impostors;
    impostors.length = 0;
    const nearMax2 = GROVE_NEAR_MAX * GROVE_NEAR_MAX;
    const farMin2 = GROVE_FAR_MIN * GROVE_FAR_MIN;
    if (this.showNear) {
      for (const b of this.nearBlocks) {
        if (this.cull) {
          this._sphere.center.set(b.cx, b.cy, b.cz); this._sphere.radius = b.r;
          if (!this._frustum.intersectsSphere(this._sphere)) continue;
        }
        nearBlocksVisible++;
        for (const idx of b.items) {
          const t = this.nearTrees[idx];
          if (!this.lod) { pushNear(t); continue; }
          const dx = t.p.x - camPos.x, dy = t.p.y - camPos.y, dz = t.p.z - camPos.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < nearMax2) pushNear(t);
          if (d2 > farMin2) impostors.push(t);
        }
      }
    }
    let nearTotal = 0;
    for (let i = 0; i < TYPES; i++) {
      this.nearMeshes[i].count = counts[i];
      this.nearAttrs[i].origin.needsUpdate = true;
      this.nearAttrs[i].tint.needsUpdate = true;
      this.nearAttrs[i].seed.needsUpdate = true;
      this.nearMeshes[i].visible = counts[i] > 0;
      nearTotal += counts[i];
    }
    this.visible.near = nearTotal;
    this.visible.nearBlocks = nearBlocksVisible;

    // Distant trees (cheap billboards): block-culled by frustum only, no distance pop.
    let fn = 0;
    let farBlocksVisible = 0;
    const pushFar = (t: GroveInstance) => {
      if (fn >= this.maxFar) return;
      const o = fn * 4;
      this.farOrigin.array[o] = t.p.x; this.farOrigin.array[o+1] = t.p.y; this.farOrigin.array[o+2] = t.p.z; this.farOrigin.array[o+3] = t.size;
      this.farTint.array[o] = t.col.x; this.farTint.array[o+1] = t.col.y; this.farTint.array[o+2] = t.col.z; this.farTint.array[o+3] = t.a;
      this.farSeed.array[o] = t.kind; this.farSeed.array[o+1] = t.seed; this.farSeed.array[o+2] = 0; this.farSeed.array[o+3] = t.rnd;
      fn++;
    };
    if (this.showFar) {
      for (const t of impostors) {
        if (fn >= this.maxFar) break;
        // Original Stand impostor: trunk kept at its true base, crown tint * .868.
        const o = fn * 4;
        this.farOrigin.array[o] = t.p.x; this.farOrigin.array[o+1] = t.p.y - 0.97 * t.size; this.farOrigin.array[o+2] = t.p.z; this.farOrigin.array[o+3] = t.size;
        this.farTint.array[o] = t.col.x * 0.868; this.farTint.array[o+1] = t.col.y * 0.868; this.farTint.array[o+2] = t.col.z * 0.868; this.farTint.array[o+3] = t.a;
        this.farSeed.array[o] = 1; this.farSeed.array[o+1] = t.seed; this.farSeed.array[o+2] = GROVE_IMPOSTOR; this.farSeed.array[o+3] = t.rnd;
        fn++;
      }
      for (const b of this.farBlocks) {
        if (this.cull) {
          this._sphere.center.set(b.cx, b.cy, b.cz); this._sphere.radius = b.r;
          if (!this._frustum.intersectsSphere(this._sphere)) continue;
        }
        farBlocksVisible++;
        for (const idx of b.items) pushFar(this.distant[idx]);
      }
    }
    this.farMesh.count = fn;
    this.farOrigin.needsUpdate = true;
    this.farTint.needsUpdate = true;
    this.farSeed.needsUpdate = true;
    this.farMesh.visible = fn > 0;
    this.visible.far = fn;
    this.visible.farBlocks = farBlocksVisible;
  }
}
