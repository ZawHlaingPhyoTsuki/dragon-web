import * as THREE from "three/webgpu";
import { Frustum, Matrix4, Vector3, Sphere } from "three/webgpu";
import { M, V, Rand } from "../core/geometry.ts";
import { Journey } from "../flight/journey.ts";
import type { Land } from "./land.ts";
import type { Paths } from "./paths.ts";

export type GrassInstance = { p: V; h: number; c: V; a: number; s0: number; s1: number; s2: number; };

type Block = { cx: number; cy: number; cz: number; r: number; items: number[] };

function makeGrassGeometry(quads: number): THREE.BufferGeometry {
  // quads: 1,2,3 => 6,12,18 verts
  const pos: number[] = [];
  const idx: number[] = [];
  for (let q = 0; q < quads; q++) {
    const base = pos.length / 3;
    // 4 corners, x in [-.5,.5], y in [0,1], z carries tier index
    const corners = [[-0.5,0],[0.5,0],[0.5,1],[-0.5,1]];
    for (const [x,y] of corners) pos.push(x, y, q);
    idx.push(base, base+1, base+2, base, base+2, base+3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

function makeBlocks(items: GrassInstance[], cell: number): Block[] {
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
      const y = t.p.y + t.h * 0.5;
      const r = Math.max(1.5, t.h);
      if (t.p.x - r < minX) minX = t.p.x - r; if (t.p.x + r > maxX) maxX = t.p.x + r;
      if (y - r < minY) minY = y - r; if (y + r > maxY) maxY = y + r;
      if (t.p.z - r < minZ) minZ = t.p.z - r; if (t.p.z + r > maxZ) maxZ = t.p.z + r;
    }
    b.cx = (minX + maxX) * 0.5; b.cy = (minY + maxY) * 0.5; b.cz = (minZ + maxZ) * 0.5;
    const dx = maxX - b.cx, dy = maxY - b.cy, dz = maxZ - b.cz;
    b.r = Math.sqrt(dx*dx + dy*dy + dz*dz) + 24; // generous margin
    blocks.push(b);
  }
  return blocks;
}

export class Meadow {
  readonly instances: GrassInstance[] = [];
  readonly blocks: Block[] = [];
  readonly group = new THREE.Group();
  readonly meshes: THREE.InstancedMesh[] = [];
  readonly attrs: { root: THREE.InstancedBufferAttribute; tint: THREE.InstancedBufferAttribute; seed: THREE.InstancedBufferAttribute; max: number; }[] = [];
  readonly lodDist = [61, 116, 99999]; // 18,12,6 - no far pop limit
  cull = true;
  readonly visible = { count: 0, blocks: 0, culled: true };

  private readonly _projScreen = new Matrix4();
  private readonly _frustum = new Frustum();
  private readonly _sphere = new Sphere();
  private readonly _lastCam = new Vector3(Infinity, Infinity, Infinity);
  private readonly _lastProj = new Float32Array(16);

  constructor(
    ground: Land,
    paths: Paths | null,
    matFactory: (lod: number, root: THREE.InstancedBufferAttribute, tint: THREE.InstancedBufferAttribute, seed: THREE.InstancedBufferAttribute) => THREE.Material,
  ) {
    this.buildInstances(ground, paths);
    this.blocks.push(...makeBlocks(this.instances, 32));

    // 3 LOD meshes: 3 quads (18v), 2 quads (12v), 1 quad (6v)
    for (let lod = 0; lod < 3; lod++) {
      const quads = 3 - lod;
      const max = Math.max(1024, Math.ceil(this.instances.length * (lod === 0 ? 0.35 : lod === 1 ? 0.35 : 0.5)));
      const root = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      const tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      const seed = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
      const g = makeGrassGeometry(quads);
      g.setAttribute("iRoot", root);
      g.setAttribute("iTint", tint);
      g.setAttribute("iSeed", seed);
      const mesh = new THREE.InstancedMesh(g, matFactory(lod, root, tint, seed), max);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.meshes.push(mesh);
      this.attrs.push({ root, tint, seed, max });
      this.group.add(mesh);
    }
  }

  private buildInstances(ground: Land, paths: Paths | null): void {
    const rng = new Rand(3441);
    const span = 16;
    for (let j = -8; j < 71; j++) for (let i = -18; i < 18; i++) {
      const x = (i + .5) * span, z = (j + .5) * span;
      const line = Journey.route(z);
      const interest = M.s(162, 32, M.abs(x - line)) * M.window(-110, -40, 936, 1030, z);
      const density = .73 + 2.09 * interest;
      for (let k = 0; k < Math.floor(density * span * span); k++) {
        const u = x + rng.range(-8, 8), w = z + rng.range(-8, 8);
        const h = ground.sample(u, w);
        if (h < 1.1 || h > 350) continue;
        const slope = ground.normal(u, w, 1.16).y;
        if (slope < .72) continue;
        const a = M.fb(.041 * u, .041 * w), b = M.n(.012 * u, .012 * w + 29);
        const woodland = M.window(470, 646, 982, 1060, w);
        const field = M.s(65, 10, M.abs(u - line)) * (1 - .68 * woodland);
        const lush = M.s(.19, .63, a * .63 + .35 * b + .19 * field);
        let steppe = M.s(95, 28, h) * M.s(466, 212, M.abs(u)) * (1 - .84 * woodland);
        let lush2 = lush;
        if (w < 40 && h > 150) {
          steppe = .81;
          lush2 *= M.lerp(.24, 1, M.s(3, 7, M.abs(u) + M.abs(w + 3) * .34));
        }
        if (rng.f() > .51 + .72 * lush2) continue;
        let color = V.lerp(rng.color(0x4d5026, 0x969032), rng.color(0xb17d33, 0xedbb64), steppe);
        color = color.scale(.83 + .28 * b + .12 * rng.f());
        let len = (.37 + 1.14 * lush2) * rng.range(.682, 1.29) * (1 - .36 * woodland);
        const worn = paths ? paths.at(u, w, 0) : 0;
        const verge = paths ? paths.at(u, w, 2) : 0;
        const planted = paths ? paths.at(u, w, 3) : 0;
        len *= 1 - .894 * M.s(.23, .85, worn);
        len *= 1 - .3 * planted;
        color = V.lerp(color, new V(.37, .403, .13), .55 * verge + .33 * planted);
        const p = new V(u, h - .058 - .17 * M.s(.49, .96, worn), w);
        this.instances.push({ p, h: len, c: color, a: rng.range(0, M.Tau), s0: rng.f(), s1: rng.f(), s2: slope });
      }
    }
  }

  prepare(camera: THREE.Camera): void {
    // Read camera matrices only; never mutate camera.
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
    } else if (!pm || !vm) changed = true;
    if (!changed) return;
    this._lastCam.set(camPos.x, camPos.y, camPos.z);
    if (pm && vm) for (let i = 0; i < 16; i++) this._lastProj[i] = pm[i] + vm[i];

    this._projScreen.multiplyMatrices((camera as any).projectionMatrix, (camera as any).matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projScreen);
    this.visible.culled = this.cull;

    const counts = [0,0,0];
    let blocksVisible = 0;
    const push = (t: GrassInstance) => {
      // LOD by distance (original: <61 => 18v, <116 => 12v, else 6v). No far pop limit.
      const dx = t.p.x - camPos.x; const dy = t.p.y - camPos.y; const dz = t.p.z - camPos.z;
      const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
      const lod = dist < 61 ? 0 : dist < 116 ? 1 : 2;
      const a = this.attrs[lod];
      const n = counts[lod];
      if (n >= a.max) return;
      const o = n * 4;
      a.root.array[o] = t.p.x; a.root.array[o+1] = t.p.y; a.root.array[o+2] = t.p.z; a.root.array[o+3] = t.h;
      a.tint.array[o] = t.c.x; a.tint.array[o+1] = t.c.y; a.tint.array[o+2] = t.c.z; a.tint.array[o+3] = t.a;
      a.seed.array[o] = t.s0; a.seed.array[o+1] = t.s1; a.seed.array[o+2] = t.s2; a.seed.array[o+3] = 0;
      counts[lod] = n + 1;
    };

    for (const b of this.blocks) {
      if (this.cull) {
        this._sphere.center.set(b.cx, b.cy, b.cz); this._sphere.radius = b.r;
        if (!this._frustum.intersectsSphere(this._sphere)) continue;
      }
      blocksVisible++;
      for (const idx of b.items) push(this.instances[idx]);
    }

    let total = 0;
    for (let i = 0; i < 3; i++) {
      this.meshes[i].count = counts[i];
      this.attrs[i].root.needsUpdate = true;
      this.attrs[i].tint.needsUpdate = true;
      this.attrs[i].seed.needsUpdate = true;
      this.meshes[i].visible = counts[i] > 0;
      total += counts[i];
    }
    this.visible.count = total;
    this.visible.blocks = blocksVisible;
  }
}
