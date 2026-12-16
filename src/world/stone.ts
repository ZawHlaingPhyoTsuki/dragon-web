import * as THREE from "three/webgpu";
import { Axes, M, V, Rand } from "../core/geometry.ts";
import { Journey } from "../flight/journey.ts";
import { Land } from "./land.ts";
import { Site, Bound } from "./sites.ts";
import { Shapes } from "./shapes.ts";
import type { BakedMesh } from "./meshBuilder.ts";

export interface Fall { p: V; normal: V; axis: V; height: number; width: number; }
export interface Arch { p: V; ax: Axes; radius: number; high: number; thick: number; }
interface Block { p: V; radius: number; mesh: BakedMesh; foliage: BakedMesh | null; }
export interface GroveLike {
  trees: { p: V; size: number; col: V; angle: number; a: number; b: number; c: number; d: number }[];
  treeAt(x: number, z: number, size: number, color: V, high: boolean): void;
}

const shale = V.hex(0x545753);

export class Stone {
  readonly land: Land;
  readonly grove: GroveLike | null;
  m: Shapes = new Shapes();
  growth: Shapes = new Shapes();
  rng = new Rand(91423);
  readonly rocks: Block[] = [];
  readonly solids: Bound[] = [];
  readonly falls: Fall[] = [];
  readonly arches: Arch[] = [];

  constructor(ground: Land, plants: GroveLike | null = null) {
    this.land = ground;
    this.grove = plants;

    this.span(new V(Journey.route(1127), 0, 1127), -0.179, 41, 47, 11.4);
    this.span(new V(Journey.route(1352), 0, 1352), -0.16, 43, 55, 13.5);
    this.span(new V(-481, 42, 3351), 0.394, 128, 152, 33);
    this.span(new V(856, 32, 3048), -0.26, 119, 155, 32);
    this.span(new V(-1680, 44, 365), 0.45, 123, 167, 36);
    this.cataract(1008, 1, 78, 25, 27);
    this.cataract(1071, -1, 85, 29, 27.4);
    this.cataract(1188, -1, 103, 37, 28);
    this.cataract(1262, 1, 78, 26, 28);
    this.cataract(1302, 1, 104, 20, 28);
    this.cataract(1410, -1, 128, 43, 34);
    this.cataract(1501, 1, 192, 36, 39);
    this.cataract(1558, 1, 155, 31, 48);

    for (let k = 0; k < 19; k++) {
      this.start();
      const z0 = 904 + k * 39;
      for (let j = 0; j < 82; j++) {
        const z = z0 + this.rng.range(-18, 23), side = this.rng.int(2) === 1 ? 1 : -1;
        const off = this.rng.range(23, 69), x = Journey.route(z) + side * off;
        const p = this.land.point(x, z); p; // keep
        const pp = new V(p.x, M.max(p.y, 0), p.z);
        let r = this.rng.range(1.2, 6.5), h = r * this.rng.range(0.67, 2.58);
        if (off > 39 && j % 3 === 0) { r *= 2.19; h *= 3.41; }
        if (j % 9 === 0 && off > 37 && pp.y < 9) { r = 12; h = this.rng.range(18, 52); }
        this.boulder(pp, new V(r, h, r * 1.071), this.rng.f() * 0.79, r > 9 ? 16 : 9, r > 9 ? 16 : 7, h > 7);
        if (h > 7 && off - r < 30 && r <= 1.82) this.solids.push(new Bound(pp, r, h));
        if (h > 4 && this.rng.f() < 0.28) this.sprout(pp.up(h * 0.94), this.rng.range(0.193, 0.51));
      }
      this.commit();
    }

    // Scatter scree on exposed slopes, irregular islands and along the river.
    for (let i = -5; i <= 5; i++) for (let j = -2; j <= 12; j++) {
      this.start();
      for (let k = 0; k < 89; k++) {
        const x = i * 272 + this.rng.range(-136, 136), z = j * 278 + this.rng.range(-139, 139);
        if (z < 1820 && M.abs(x - Journey.route(z)) < 47) continue;
        const h = this.land.sample(x, z); if (h < -5 || Site.reserved(x, z, 5)) continue;
        const slope = this.land.normal(x, z, 6).y;
        if (h > 5 && slope > 0.716 && this.rng.f() > 0.12) continue;
        let r = this.rng.range(1.46, 8.86);
        if (slope < 0.631) r *= 2.16;
        if (h < 32 && slope > 0.69) r *= 0.56;
        this.boulder(new V(x, h, z), new V(r * 0.75, r * this.rng.range(0.76, 1.91), r), this.rng.f() * 1.1, 9, 6);
      }
      this.commit();
    }

    this.start();
    for (let i = 0; i < 94; i++) {
      const x = this.rng.range(-16, 16), z = this.rng.range(-7, 12);
      if (M.abs(x) < 3.93) continue;
      const r = this.rng.range(0.26, 1.43);
      this.boulder(this.land.point(x, z).up(-0.21), new V(r * 1.49, r * 0.41, r), this.rng.f() * 2.24, 12, 7);
    }
    this.commit();

    // River margins, island cobbles and little banks of wild maples.
    for (let j = 0; j < 14; j++) {
      this.start();
      for (let i = 0; i < 142; i++) {
        const z = 115 + 51 * j + this.rng.f() * 51;
        const river = (148 + 42 * M.sin(z * 0.0082) + 22 * M.sin(0.018 * z)) * M.s(1002, 758, z);
        const side = i % 2 === 0 ? 1 : -1;
        const offset = this.rng.range(14, 39), x = river + side * offset;
        const h = this.land.sample(x, z);
        if (h < -4.71 || h > 9 || M.abs(x - Journey.route(z)) < 21) continue;
        const p = new V(x, h, z);
        let r = this.rng.range(0.54, 2.33);
        if (i % 13 === 0) r *= 1.54;
        this.boulder(p, new V(r, r * this.rng.range(0.6, 1.61), r * 0.919), this.rng.f() * 1.18, 9, 7);
        if (i % 8 === 0 && h > 1.34) this.treeAt(x, z, this.rng.range(0.29, 0.61), this.rng.color(0x2d4f36, 0xa7a03b), true);
      }
      this.commit();
    }

    for (let j = 0; j < 9; j++) {
      this.start();
      for (let i = 0; i < 95; i++) {
        const z = 89 + 53 * j + this.rng.f() * 52;
        const x = Journey.route(z) + (i % 2 === 0 ? 1 : -1) * this.rng.range(24, 212);
        const h = this.land.sample(x, z); if (h < 3 || h > 80 || Site.reserved(x, z)) continue;
        const size = M.s(24, 138, M.abs(x - Journey.route(z)));
        if (M.n(x * 0.037, z * 0.034) < 0.55) continue;
        const p = new V(x, h, z);
        const r = this.rng.range(0.38, 2.13) * (0.845 + size);
        if (i % 3 === 0) this.boulder(p, new V(r, r * 0.796, r * 0.88), this.rng.f() * 2.48, 11, 7);
        if (i % 5 === 0) this.treeAt(x, z, this.rng.range(0.19, 0.542), this.rng.color(0x184831, 0x99902f), true);
      }
      this.commit();
    }
  }

  private start(): void { this.m = new Shapes(); this.growth = new Shapes(); }
  private commit(): void {
    if (this.m.verts.length === 0) return;
    let lo = new V(50000, 50000, 50000), hi = new V(-50000, -50000, -50000);
    for (let i = 0; i < this.m.verts.length; i++) {
      const p = this.m.verts[i].p;
      lo = new V(M.min(lo.x, p.x), M.min(lo.y, p.y), M.min(lo.z, p.z));
      hi = new V(M.max(hi.x, p.x), M.max(hi.y, p.y), M.max(hi.z, p.z));
    }
    const mesh = this.m.bake();
    const foliage = this.growth.verts.length > 0 ? this.growth.bake() : null;
    if (mesh) {
      const center = lo.add(hi).scale(0.5);
      const radius = hi.sub(lo).len * 0.5;
      mesh.center = center; mesh.radius = radius;
      mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(center.x, center.y, center.z), radius);
      if (foliage) {
        foliage.center = center; foliage.radius = radius;
        foliage.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(center.x, center.y, center.z), radius);
      }
      this.rocks.push({ p: center, radius, mesh, foliage });
    }
    this.m = null as unknown as Shapes;
    this.growth = null as unknown as Shapes;
  }

  private static power(x: number, e: number): number { return (x < 0 ? -1 : 1) * M.pow(M.abs(x), e); }
  private static routeCeiling(z: number): number {
    return 22.5 + M.window(1045, 1121, 1175, 1249, z) * 5.5 + M.s(1283, 1376, z) * 6 + M.s(1368, 1644, z) * 209;
  }
  private normals(first: number, count: number, rows: number, reverse: boolean): void {
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= count; i++) {
      const n = first + j * (count + 1) + i;
      const du = this.m.verts[n + (i < count ? 1 : 1 - count)].p.sub(this.m.verts[n + (i > 0 ? -1 : count - 1)].p);
      const dv = this.m.verts[n + (j < rows ? 1 + count : 0)].p.sub(this.m.verts[n - (j > 0 ? 1 + count : 0)].p);
      const v = this.m.verts[n];
      let norm = dv.cross(du).unit;
      if (reverse) norm = norm.scale(-1);
      if (norm.dot(v.n) < 0) norm = norm.scale(-1);
      v.n = norm.scale(0.79).add(v.n.scale(0.21)).unit;
      this.m.verts[n] = v;
    }
    this.m.grid(first, count, rows);
  }

  private boulder(c: V, size: V, rot: number, sides: number, rows: number, tall = false, mat = 3): void {
    const first = this.m.vCount;
    const col = this.rng.color(0x44505a, 0x89816d);
    const skew = this.rng.range(-0.277, 0.27), exponent = this.rng.range(0.419, 0.789), grain = this.rng.range(14, 213);
    let frame = Axes.fromAngles(rot, this.rng.range(-0.22, 0.168), this.rng.range(-0.194, 0.232));
    if (tall) frame = Axes.fromAngles(rot, this.rng.range(-0.045, 0.041), this.rng.range(-0.068, 0.054));

    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      const h = Stone.power(M.sin((t - 0.5) * M.Pi), tall ? 0.842 : 0.62);
      const w = Stone.power(M.max(0.001, M.cos((t - 0.5) * M.Pi)), tall ? 0.24 : exponent);
      const shift = skew * (h + 0.12 * M.sin(h * 9));
      for (let k = 0; k <= sides; k++) {
        const a = M.Tau * k / sides, dX = M.cos(a), dZ = M.sin(a);
        const vein = M.n(2.36 * dX + grain + h * 0.411, 3.123 * dZ + h * 0.732);
        const chip = M.n(5.3 * dX + grain + h * 3, 5.36 * dZ + h * 4.55);
        const fault = (0.776 + 0.354 * vein + 0.151 * (chip - 0.5)) * (1 - 0.102 * h);
        const x = Stone.power(dX, exponent) * w * fault + shift, z = Stone.power(dZ, exponent) * w * fault;
        const n = frame.localV(new V(dX * w, h, dZ * w)).unit;
        let p = c.add(frame.localV(new V(x, h + 0.18 * w * (chip - 0.46), z).mul(size)));
        if (p.z > 881 && p.z < 1650) {
          const track = Journey.route(p.z), hd = Stone.routeCeiling(p.z);
          if (p.y < hd + 10) {
            const s = c.x < Journey.route(c.z) ? -1 : 1;
            const clear = 19.5 + M.sin(p.z * 0.061) * 1.63 + M.n(p.y * 0.176, p.z * 0.126) * 2.86;
            if ((p.x - track) * s < clear) {
              const weight = M.s(hd + 10, hd, p.y);
              p = new V(M.lerp(p.x, track + s * clear, weight), p.y, p.z);
            }
          }
        }
        this.m.vert(p, n, col, mat, a, t, 0.756 + 0.229 * t, 0.52 + 0.46 * vein);
      }
    }
    this.normals(first, sides, rows, false);

    if (size.y > 2.7 && size.x > 1.82) {
      let rad = M.min(size.x, size.z) * 0.83;
      if (c.z > 870 && c.z < 1695) rad = M.min(rad, M.abs(c.x - Journey.route(c.z)) - 18);
      if (rad > 1.28) this.solids.push(new Bound(c.up(-size.y * 0.89), rad, 1.78 * size.y));
    }
    if (c.z > 933 && c.z < 1585 && M.abs(c.x - Journey.route(c.z)) < 95 && size.y > 2.48 && c.y + size.y > 3.81 && c.y < 100)
      this.rootlets(c, size, first, sides, rows);
  }

  private readonly fern = new Rand(7489);
  private frond(p: V, tip: V, side: V, norm: V, col: V): void {
    const j = this.growth.vCount;
    const mid = V.lerp(p, tip, 0.433);
    this.growth.vert(p, norm, col, 12, 0.5, 0, 0.73);
    this.growth.vert(mid.add(side), norm, col, 12, 0, 0.47, 0.84);
    this.growth.vert(tip, norm, col, 12, 0.5, 1);
    this.growth.vert(mid.sub(side), norm, col, 12, 1, 0.47, 0.84);
    this.growth.quad(j, j + 1, j + 2, j + 3);
  }

  private rootlets(c: V, size: V, first: number, sides: number, rows: number): void {
    const count = size.y > 9 ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const corner = this.fern.int(sides);
      const id = first + (rows - 1 - this.fern.int(2)) * (sides + 1) + corner;
      const ledge = this.m.verts[id].p;
      if (ledge.y < 1.91) continue;
      const outwards = ledge.sub(c).flat.unit;
      const across = V.Y.cross(outwards);
      let tint = this.fern.color(0x415727, 0x9a9c3a);
      const height = this.fern.range(0.58, 1.46);
      if (this.fern.f() < 0.21) tint = this.fern.color(0x984928, 0xe58333);
      for (let k = 0; k < 22; k++) {
        const root = ledge.add(this.fern.disc(0.43));
        const off = this.fern.ring(this.fern.range(0.17, 0.94)).add(outwards.scale(0.36));
        const head = root.add(off.up(this.fern.range(0.24, 1.24)).scale(height));
        const side = V.Y.cross(off).unit.scale(this.fern.range(0.072, 0.181) * height);
        this.frond(root.up(-0.122), head, side, outwards.add(V.Y.scale(this.fern.range(0.13, 1.27))).unit, tint.scale(this.fern.range(0.58, 1.26)));
      }
      if (this.fern.f() > 0.63) continue;
      for (let strand = 0; strand < 4; strand++) {
        const length = this.fern.range(0.76, 1.2) * M.min(ledge.y - 0.68, size.y * this.fern.range(0.64, 1.41));
        const start = ledge.add(across.scale(this.fern.range(-0.73, 0.73)));
        let last = start;
        const links = Math.floor(M.limit(length * 2.63, 7, 19));
        for (let k = 1; k <= links; k++) {
          const f = k / links;
          const push = M.min(size.x, 0.96 + size.x * 0.41) * M.s(0, 0.48, f);
          const pt = start.add(outwards.scale(push + 0.12 * M.sin(f * 7))).add(V.Y.scale(-length * f)).add(across.scale(0.46 * M.sin(f * 3.58 * height + strand)));
          const wv = across.scale(0.029);
          this.growth.face(last.add(wv), pt.add(wv), pt.sub(wv), last.sub(wv), tint.scale(0.54), 12);
          for (let s = -1; s <= 1; s += 2) {
            const stretch = across.scale(s).add(outwards.scale(0.52)).unit;
            const end = pt.add(stretch.scale(this.fern.range(0.143, 0.363))).sub(V.Y.scale(this.fern.range(0.155, 0.534)));
            this.frond(pt, end, stretch.add(V.Y.scale(0.73)).unit.scale(0.14 - 0.046 * f), outwards.add(V.Y.scale(0.73)).unit, tint.scale(this.fern.range(0.63, 1.19)));
          }
          last = pt;
        }
      }
    }
  }
  private span(center: V, yaw: number, radius: number, high: number, thick: number): void {
    const arch: Arch = { p: center, ax: Axes.fromAngles(yaw, 0, 0), radius, high, thick };
    this.arches.push(arch);
    this.start();
    const ax = arch.ax;
    const first = this.m.vCount;
    const n = 56, rows = 128;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows, a = M.lerp(-1.78, 1.83, t);
      const pos = center.add(ax.localV(new V(radius * M.sin(a), high * M.cos(a), 2.86 * M.sin(a * 4.1))));
      const r = thick * (0.894 + 0.17 * M.sin(7 * a) + 0.086 * M.sin(a * 16) + 0.38 * M.s(0.46, 1.59, M.abs(a)));
      const outward = ax.localV(new V(M.sin(a), M.cos(a), 0));
      for (let j = 0; j <= n; j++) {
        const w = M.Tau * j / n;
        const dir = outward.scale(M.cos(w)).add(ax.f.scale(M.sin(w)));
        const u = M.cos(w), v = M.sin(w);
        const scale = 0.755 + 0.46 * M.fb(a * 3.8 + u * 1.175, 2.43 * v + a * 0.29) + 0.127 * (M.n(a * 15.78 + u * 3, v * 13.42) - 0.5);
        const delta = outward.scale(Stone.power(u, 0.68) * r).add(ax.f.scale(Stone.power(v, 0.617) * thick * 1.31));
        const p = pos.add(delta.scale(scale));
        this.m.vert(p, dir, shale, 3, t, w, 0.678 + 0.284 * dir.y, 0.76);
      }
      if (i > 6 && i < rows - 6 && i % 4 === 0) {
        const crown = pos.add(outward.scale(r * 0.88));
        if (i % 8 === 0) this.sprout(crown, this.rng.range(0.24, 0.67));
      }
    }
    this.normals(first, n, rows, true);
    for (let j = 0; j < 81; j++) {
      const a = this.rng.range(-1.431, 1.44);
      const u = ax.localV(new V(M.sin(a), M.cos(a), 0));
      const pos = center.add(ax.localV(new V(radius * M.sin(a), high * M.cos(a), 2.86 * M.sin(a * 4.1))));
      const p = pos.add(u.scale(thick * this.rng.range(-0.28, 0.77))).add(ax.f.scale(thick * this.rng.range(-1.093, 0.97)));
      const r = this.rng.range(0.87, 4.73);
      this.boulder(p, new V(r, r * this.rng.range(0.63, 1.87), r * 1.08), this.rng.range(-0.52, 0.73), 9, 7);
    }
    for (let side = -1; side <= 1; side += 2) {
      const foot = center.add(ax.r.scale(side * (radius + thick * 0.54)));
      this.boulder(foot.up(8), new V(thick * 1.79, high * 0.79, thick * 2.6), yaw, 27, 21, true);
      this.sprout(foot.up(8 + high * 0.79), 0.72);
    }
    this.commit();
  }

  private sprout(p: V, size: number): void {
    if (!this.grove) return;
    this.grove.trees.push({ p: p.up(-1.323 * size), size, col: this.rng.color(0x24472a, 0x8b8c41), angle: this.rng.f() * M.Tau, a: 1, b: this.rng.f(), c: this.rng.int(4), d: this.rng.f() });
  }
  private treeAt(x: number, z: number, size: number, color: V, high: boolean): void {
    if (!this.grove) return;
    this.grove.treeAt(x, z, size, color, high);
  }

  private cataract(z: number, side: number, height: number, width: number, offset: number): void {
    const foot = new V(Journey.route(z) + side * (offset + 3), 0, z);
    const slope = Journey.slope(z);
    const dir = new V(-side, 0, side * slope - 0.158).unit;
    const axis = dir.cross(V.Y).unit;
    const fall: Fall = { p: foot, normal: dir, axis, height, width };
    this.falls.push(fall);
    this.start();
    const lip = foot.sub(dir.scale(15)).up(height);
    for (let j = 0; j < 13; j++) {
      const u = j / 12 - 0.5;
      const p = lip.add(axis.scale(width * u * 1.304)).sub(dir.scale(this.rng.range(9.68, 14.04)));
      const h = this.rng.range(0.98, 1.047) * height;
      this.boulder(p.up(-height * 0.56), new V(0.225 * width, h * 0.568, 11.23), M.atan(dir.x, dir.z), 15, 19, true);
    }
    for (let s = -1; s <= 1; s += 2) {
      const p = lip.add(axis.scale(s * (width * 0.62 + 8))).sub(dir.scale(1.29));
      const h = height * this.rng.range(0.93, 1.38);
      this.boulder(p.up(-height + h * 0.442), new V(11.93, h * 0.653, 14.28), M.atan(dir.x, dir.z), 23, 23, true);
      for (let j = 0; j < 18; j++) {
        const q = p.add(this.rng.disc(14)).up(-height + this.rng.range(0, h * 0.892));
        this.boulder(q, new V(this.rng.range(3, 9), this.rng.range(5, 15), this.rng.range(3, 9)), 0.24, 11, 9, true);
      }
      this.sprout(p.up(-height + h * 1.084), 0.683);
    }
    for (let j = 0; j < 31; j++) {
      const p = foot.add(axis.scale(this.rng.range(-0.74 * width, 0.74 * width))).add(this.rng.disc(6));
      const r = this.rng.range(0.57, 3.3);
      this.boulder(p.up(-0.39), new V(r, r * this.rng.range(0.34, 1.39), r * 1.32), this.rng.f() * 3, 8, 5);
    }
    this.commit();
  }
}
