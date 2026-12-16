import { M, V, Axes, Rand } from "../core/geometry.ts";
import { Journey } from "../flight/journey.ts";
import { Land } from "./land.ts";
import { Site, Bound } from "./sites.ts";
import { Paths } from "./paths.ts";
import { Shapes } from "./shapes.ts";
import type { BakedMesh } from "./meshBuilder.ts";
import * as THREE from "three/webgpu";

export interface InstanceLike { p: V; size: number; col: V; angle: number; a: number; b: number; c: number; d: number; }

export interface KingdomGroup { mesh: BakedMesh; p: V; radius: number; }
export interface Gate { p: V; ax: Axes; size: number; }

export class Kingdom {
  readonly groups: KingdomGroup[] = [];
  readonly solids: Bound[] = [];
  readonly gates: Gate[] = [];
  readonly lights: InstanceLike[] = [];
  readonly paths = new Paths();

  private land!: Land;
  private m!: Shapes;
  private origin: V = V.Zero;
  private scale = 1;
  private ax: Axes = Axes.fromAngles(0, 0, 0);
  private r = new Rand(77004);

  private static readonly Vermilion = V.hex(0xb32b13);
  private static readonly Lacquer = V.hex(0x6e210f);
  private static readonly Timber = V.hex(0x3e251d);
  private static readonly Gold = V.hex(0xc89039);
  private static readonly Roof = V.hex(0x253036);
  private static readonly Jade = V.hex(0x38605b);
  private static readonly Lime = V.hex(0xdcc59f);
  private static readonly Stone = V.hex(0x6e6d5d);
  private static readonly Shutter = V.hex(0x272424);
  private static readonly BoneRope = V.hex(0xbb8555);

  constructor(ground: Land) {
    this.land = ground;
    for (const s of Site.All) {
      if (s.x === 436 || s.x === -305 || s.x === 159 || s.x === -968) { this.keep(s); continue; }
      this.pagoda(s);
      if (s.size > 2.34) this.court(s);
    }
    this.ring(0, 574, 1.05);
    this.ring(0, 738, 0.982);
    this.ring(0, 895, 1.16);
    this.ring(-68, 288, 0.421);
    this.ring(-115, 519, 0.46);
    this.ring(110, 399, 0.55);
    this.ring(60, 2410, 1.75);
    this.ring(220, 2655, 2.21);
    for (let sign = -1; sign <= 1; sign += 2) {
      this.lantern(10.83 * sign, 4.04, 1.03); this.lantern(12.46 * sign, -4, 0.84);
      for (let i = 0; i < 22; i++) {
        const z = 533 + 17.87 * i;
        const x = Journey.route(z) + sign * (11.1 + 2.13 * M.sin(i * 2.31));
        if (this.land.sample(x, z) > 1) this.lantern(x, z, this.r.range(0.754, 1.42));
      }
    }
    this.village(-86, 265, 86, 32, 1); this.village(95, 517, 51, 14, 0.91);
    this.village(-172, 693, 98, 19, 1.2); this.village(-69, 882, 54, 17, 0.81);
    this.village(335, 2668, 211, 53, 1.3); this.village(-329, 2972, 248, 43, 1.55);
    this.village(766, 3118, 245, 47, 1.67); this.village(-1156, 2807, 257, 58, 1.54);
    this.village(173, 3847, 326, 51, 1.7); this.village(-460, -689, 236, 51, 1.4);
    this.bridge(new V(160, 4, 309), 103, -0.396, 1.09);
    this.bridge(new V(126, 5, 562), 96, 0.58, 1.11);
    this.bridge(new V(81, 12, 2698), 381, -0.03, 2.1);
    this.bridge(new V(-519, 13, 2917), 337, -0.43, 1.87);
    this.bridge(new V(841, 16, 2941), 418, 0.91, 2.429);
    this.orchards(); this.windRoad();
  }

  private begin(pos: V, yaw: number, size: number): void {
    this.origin = pos; this.ax = Axes.fromAngles(yaw, 0, 0); this.scale = size; this.m = new Shapes();
  }
  private end(): void {
    let lo = new V(99999, 99999, 99999), hi = new V(-99999, -99999, -99999);
    for (let i = 0; i < this.m.verts.length; i++) {
      const v = this.m.verts[i];
      v.p = this.origin.add(this.ax.localV(v.p).scale(this.scale));
      v.n = this.ax.localV(v.n);
      lo = new V(M.min(lo.x, v.p.x), M.min(lo.y, v.p.y), M.min(lo.z, v.p.z));
      hi = new V(M.max(hi.x, v.p.x), M.max(hi.y, v.p.y), M.max(hi.z, v.p.z));
    }
    const baked = this.m.bake();
    if (baked) {
      const p = lo.add(hi).scale(0.5);
      const radius = hi.sub(lo).len * 0.5;
      baked.center = p; baked.radius = radius;
      baked.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(p.x, p.y, p.z), radius);
      this.groups.push({ mesh: baked, p, radius });
    }
    this.m = null as unknown as Shapes;
  }
  private block(x: number, y: number, z: number, w: number, h: number, l: number, c: V, mat = 5): void {
    this.m.brick(new V(x, y, z), new V(w, h, l), c, mat);
  }
  private column(x: number, y: number, z: number, h: number, radius: number, col: V, sides = 10): void {
    const p = new V(x, y, z); this.m.beam(p, p.up(h), radius, col, 5, sides);
  }
  private eaves(y: number, a: number, b: number, peak: number, tile: V, detail: boolean): void {
    const subdivisions = detail ? 14 : 6, rings = detail ? 6 : 4;
    for (let side = 0; side < 4; side++) {
      const start = this.m.vCount;
      const u = side === 0 ? V.X : side === 1 ? V.Z : side === 2 ? V.X.scale(-1) : V.Z.scale(-1);
      const forward = u.cross(V.Y);
      const w = side % 2 === 0 ? a : b, l = side % 2 === 0 ? b : a;
      let prev: V = V.Zero, ridge: V = V.Zero;
      for (let j = 0; j <= rings; j++) {
        const q = j / rings;
        const inset = q * (M.min(w, l) - 0.44);
        const radius = w - inset, reach = l - inset;
        const rise = peak * (0.32 * q + 0.68 * q * q);
        for (let i = 0; i <= subdivisions; i++) {
          const s = i * 2 / subdivisions - 1;
          const edge = M.pow(M.abs(s), 3.45);
          const flick = edge * peak * 0.42 * M.sq(1 - q);
          const p = u.scale(s * radius).add(forward.scale(reach)).add(V.Y.scale(y + rise + flick));
          const n = V.Y.add(forward.scale((0.32 + q * 1.36) * peak / M.min(a, b))).sub(u.scale(s * s * s * (1 - q) * 0.65)).unit;
          this.m.vert(p, n, tile, 6, s * radius, q * peak, 0.82 + 0.18 * q);
        }
      }
      this.m.grid(start, subdivisions, rings);
      for (let i = 0; i <= subdivisions; i++) {
        const p = this.m.v[start + i].p;
        if (i > 0) {
          this.m.beam(prev, p, 0.162, Kingdom.Roof, 6, 5);
          if (detail) this.m.beam(prev.up(-0.202), p.up(-0.202), 0.106, Kingdom.Gold, 7, 5);
        }
        prev = p;
      }
      for (let j = 0; j <= rings; j++) {
        const p = this.m.v[start + j * (subdivisions + 1)].p.up(0.12);
        if (j > 0) this.m.beam(ridge, p, 0.201, Kingdom.Jade, 6, 6);
        else {
          const horn = p.add(forward.scale(0.79)).sub(u.scale(0.65));
          this.m.tube(p, horn.up(0.086), horn.up(0.98), 0.239, 0.018, Kingdom.Gold, 7, 6, 6);
          if (detail) {
            this.m.beam(p, p.up(-0.86), 0.037, Kingdom.Gold, 7, 5);
            this.m.tube(p.up(-0.78), p.up(-1.14), p.up(-1.253), 0.112, 0.296, Kingdom.Gold, 7, 4, 8);
          }
        }
        ridge = p;
      }
    }
    if (a > b + 0.05) this.block(0, y + peak + 0.011, 0, (a - b) * 2 + 1.8, 0.48, 0.81, tile, 6);
    else this.block(0, y + peak, 0, 1.41, 0.63, 1.41, Kingdom.Jade, 6);
  }

  private rails(a: V, b: V, divisions: number, height: number, detail = true): void {
    this.m.beam(a.up(height), b.up(height), 0.119, Kingdom.Vermilion, 5, 5);
    if (detail) this.m.beam(a.up(height * 0.49), b.up(height * 0.49), 0.073, Kingdom.Lacquer, 5, 5);
    for (let i = 0; i <= divisions; i++) {
      const p = V.lerp(a, b, i / divisions);
      this.m.beam(p, p.up(height + 0.203), 0.109, Kingdom.Vermilion, 5, 5);
      if (detail) this.m.beam(p.up(height + 0.203), p.up(height + 0.353), 0.125, Kingdom.Gold, 7, 5);
    }
  }

  private pagoda(site: Site): void {
    this.begin(new V(site.x, site.h - 0.22, site.z), site.yaw, site.size);
    const ornate = site.size < 2.35 || site.z < 4000;
    const baseWidth = 19.8;
    this.block(0, -2.42, 0, baseWidth + 1, 5.98, baseWidth + 1, Kingdom.Stone, 2);
    for (let j = 0; j < 5; j++) {
      const w = baseWidth - 0.434 * j;
      this.block(0, 0.36 + j * 0.422, 0, w, 0.473, w, j === 4 ? Kingdom.Lime : Kingdom.Stone, 2);
    }
    for (let j = 0; j < 10; j++) this.block(0, 0.116 + j * 0.211, -12.78 + 0.37 * j, 6, 0.261, 1, Kingdom.Lime.scale(0.76), 2);
    for (let k = 0; k < site.tiers; k++) {
      const y = 2.31 + k * 6.665, w = 8.31 - 0.66 * k;
      const high = k === 0 ? 5.6 : 4.82;
      this.block(0, y - 0.32, 0, w * 2 + 2, 0.62, w * 2 + 2, Kingdom.Lacquer);
      this.block(0, y + high * 0.45, 0, w * 1.59, high, w * 1.59, Kingdom.Lime, 8);
      for (let side = 0; side < 4; side++) {
        const u = side === 0 ? V.X : side === 1 ? V.Z : side === 2 ? V.X.scale(-1) : V.Z.scale(-1);
        const o = u.cross(V.Y);
        const front = V.Y.scale(y).add(o.scale(w));
        this.m.box(front.add(V.Y.scale(0.476 * high)).sub(o.scale(w * 0.18)), u.scale(w * 0.67), V.Y.scale(0.339 * high), o.scale(0.129), Kingdom.Shutter, 9);
        const n = k < 2 ? 6 : 4;
        for (let j = 0; j < n; j++) {
          const p = front.add(u.scale(w * (j * 2 / n - 1)));
          this.m.beam(p, p.up(high), 0.239, Kingdom.Vermilion, 5, 8);
          this.m.beam(p, p.up(0.34), 0.283, Kingdom.Stone, 2, 8);
          this.m.box(p.up(high - 0.739), u.scale(0.643), V.Y.scale(0.218), o.scale(0.678), Kingdom.Lacquer);
          this.m.box(p.up(high - 0.386), u.scale(0.874), V.Y.scale(0.173), o.scale(1.032), Kingdom.Vermilion);
          if (ornate) this.m.box(p.up(high - 0.623), u.scale(0.722), V.Y.scale(0.049), o.scale(0.73), Kingdom.Gold, 7);
        }
        this.m.box(front.up(high - 0.281), u.scale(w + 0.83), V.Y.scale(0.28), o.scale(0.259), Kingdom.Lacquer);
        this.m.box(front.up(0.52), u.scale(w + 0.15), V.Y.scale(0.096), o.scale(0.155), Kingdom.Gold, 7);
        if (k > 0 || side !== 2) this.rails(front.sub(u.scale(w)).add(o.scale(0.48)), front.add(u.scale(w)).add(o.scale(0.48)), n, 1, ornate);
      }
      this.eaves(y + high, w + 3.24, w + 3.24, k === site.tiers - 1 ? 5.39 : 3.11, k % 2 === 0 ? Kingdom.Roof : Kingdom.Jade.scale(0.68), ornate);
    }
    const finial = 2.31 + (site.tiers - 1) * 6.665 + 10.22;
    this.m.tube(V.Y.scale(finial), V.Y.scale(finial + 4.3), V.Y.scale(finial + 9.58), 0.472, 0.026, Kingdom.Gold, 7, 4, 9);
    for (let j = 0; j < 8; j++) this.column(0, finial + j * 0.703, 0, 0.288, 1.28 - 0.113 * j, Kingdom.Gold, 10);
    this.end();
    this.solids.push(new Bound(this.origin, site.size * 11, site.size * (finial + 9)));
  }

  private court(s: Site): void {
    const radius = s.rad * 0.828;
    for (let k = 0; k < 8; k++) {
      const a = s.yaw + k * M.Pi * 0.25;
      const x = s.x + M.cos(a) * radius, z = s.z + M.sin(a) * radius;
      this.cabin(x, z, -a, s.size * 0.443, k % 2 === 0);
    }
    this.begin(new V(s.x, s.h, s.z), s.yaw, 1);
    this.block(0, -4.4, 0, radius * 1.62, 9, radius * 1.62, Kingdom.Stone, 2);
    this.end();
  }
  private ring(dx: number, z: number, size: number): void {
    const x = dx + Journey.route(z);
    const orientation = M.atan(Journey.slope(z), 1);
    const pad = M.max(0, this.land.sample(x, z));
    this.begin(new V(x, pad, z), orientation, size);
    this.gates.push({ p: this.origin, ax: this.ax, size: size });
    this.atGate();
    const w = 17.2;
    for (let side = -1; side <= 1; side += 2) {
      const a = new V(w * side, -8, 0), b = new V(0.931 * w * side, 23.87, 0);
      this.m.tube(a, V.lerp(a, b, 0.5), b, 1.215, 0.775, Kingdom.Vermilion, 5, 5, 16);
      this.m.beam(a, V.lerp(a, b, 0.363), 1.288, Kingdom.Stone, 2, 12);
      for (let j = 0; j < 3; j++) this.m.beam(V.lerp(a, b, 0.371 + j * 0.017), V.lerp(a, b, 0.38 + j * 0.017), 1.109, j === 1 ? Kingdom.Gold : Kingdom.Lacquer, 7);
      this.block(side * w * 0.94, 23.337, 0, 3.91, 0.93, 3.64, Kingdom.Shutter);
      this.solids.push(new Bound(this.origin.add(this.ax.r.scale(side * w * size)), 1.26 * size, 24 * size));
      this.flag(new V(w * side, 18, -0.56), side * 1.52, this.r.range(4.21, 7.64));
    }
    this.block(0, 19.72, 0, 41.3, 1.27, 1.066, Kingdom.Vermilion);
    for (let i = -8; i <= 8; i++)
      this.solids.push(new Bound(this.origin.add(this.ax.localV(new V(i * 2.65, 19.11, 0)).scale(size)), 1.52 * size, 6.38 * size));
    this.block(0, 21.76, 0, 2.81, 4.26, 1.816, Kingdom.Gold, 7);
    this.block(0, 21.813, 0, 2.33, 3.73, 1.98, Kingdom.Shutter, 5);
    for (let s = -1; s <= 1; s += 2) this.crest(new V(0, 21.71, s * 1.053), 1, s);
    for (let s = -1; s <= 1; s += 2) {
      const root = new V(s * 16.32, 18.916, -1.01);
      this.m.beam(root.sub(V.X.scale(1.7)), root.add(V.X.scale(1.7)), 0.139, Kingdom.Gold, 7);
      this.m.beam(root.up(-0.58).sub(V.X.scale(1.48)), root.up(-0.58).add(V.X.scale(1.48)), 0.089, Kingdom.Gold, 7);
      this.flag(root.add(V.X.scale(1.84 * s)), 1.032, 6.3);
    }
    for (let j = 0; j < 22; j++) {
      const u = j / 22, vv = (j + 1) / 22;
      const a = u * 2 - 1, b = vv * 2 - 1;
      const p = new V(a * 24, 24 + 2.59 * M.pow(a, 4), 0), q = new V(b * 24, 24 + 2.59 * M.pow(b, 4), 0);
      const dir = q.sub(p).scale(0.518);
      this.m.box(p.add(q).scale(0.5), dir, V.Y.scale(0.689), V.Z.scale(1.27), Kingdom.Lacquer);
      this.m.box(p.add(q).scale(0.5).up(0.913), dir, V.Y.scale(0.319), V.Z.scale(1.59), Kingdom.Roof, 6);
      const l = new V(15.1 * a, 16.57 + 1.53 * a * a, 0), h = new V(15.1 * b, 16.57 + 1.53 * b * b, 0);
      this.m.beam(l, h, 0.087, Kingdom.Gold, 5, 5);
      if (j % 2 === 1) this.flag(l, 0.273, 0.95);
    }
    this.end();
  }

  private flag(top: V, width: number, len: number): void {
    const start = this.m.vCount;
    for (let j = 0; j <= 12; j++) for (let i = 0; i <= 4; i++) {
      const f = i / 4, k = j / 12;
      const p = top.add(new V(width * (f - 0.5), -len * k * (0.95 + 0.06 * M.sin(22 * f)), 0));
      const c = len < 2 ? Kingdom.Lime : i === 0 || i === 4 ? Kingdom.Gold : Kingdom.Vermilion;
      this.m.vert(p, V.Z.scale(-1), c, 10, f, k);
    }
    this.m.grid(start, 4, 12);
  }

  private lantern(x: number, z: number, size: number): void {
    this.begin(this.land.point(x, z), 0, size);
    this.block(0, 0.128, 0, 1.24, 0.484, 1.24, Kingdom.Stone, 2);
    this.column(0, 0.15, 0, 1.39, 0.242, Kingdom.Stone, 8);
    this.block(0, 1.39, 0, 1.116, 0.29, 1.116, Kingdom.Stone, 2);
    this.block(0, 1.861, 0, 0.764, 0.71, 0.764, V.hex(0xf9ae57), 11);
    this.lights.push({ p: this.origin.up(1.861 * this.scale), size: 0.43 * this.scale, col: new V(1, 0.361, 0.061), angle: 0, a: 0.39, b: z, c: x, d: 0 });
    for (let s = -1; s <= 1; s += 2) for (let q = -1; q <= 1; q += 2) this.column(s * 0.368, 1.43, q * 0.368, 0.862, 0.073, Kingdom.Timber, 5);
    this.block(0, 2.29, 0, 1.42, 0.18, 1.42, Kingdom.Roof, 2);
    this.m.tube(V.Y.scale(2.38), V.Y.scale(2.536), V.Y.scale(2.862), 0.778, 0.052, Kingdom.Roof, 2, 5, 8);
    this.m.tube(V.Y.scale(2.774), V.Y.scale(2.941), V.Y.scale(3.193), 0.157, 0.018, Kingdom.Gold, 7, 6, 9);
    this.column(0, 1.117, 0, 0.214, 0.397, Kingdom.Stone, 8);
    this.column(0, 0.392, 0, 0.138, 0.371, Kingdom.Stone, 8);
    this.column(0, 2.745, 0, 0.095, 0.217, Kingdom.Stone, 8);
    for (let side = 0; side < 4; side++) {
      const u = side === 0 ? V.X : side === 1 ? V.Z : side === 2 ? V.X.scale(-1) : V.Z.scale(-1);
      const facing = u.cross(V.Y);
      const n = facing.scale(0.392).add(V.Y.scale(1.859));
      this.m.box(n, u.scale(0.202).add(V.Y.scale(0.22)), u.scale(0.017).sub(V.Y.scale(0.018)), facing.scale(0.024), Kingdom.Timber);
      this.m.box(n, u.scale(0.202).sub(V.Y.scale(0.22)), u.scale(0.017).add(V.Y.scale(0.018)), facing.scale(0.024), Kingdom.Timber);
      for (let s = -1; s <= 1; s += 2) this.m.beam(n.add(u.scale(0.226 * s)).sub(V.Y.scale(0.356)), n.add(u.scale(0.226 * s)).up(0.34), 0.022, Kingdom.Timber, 5, 5);
      const p = facing.scale(0.714).add(u.scale(0.709)).up(2.32);
      this.m.tube(p, p.add(facing.scale(0.084)).add(u.scale(0.084)), p.up(0.198).add(facing.scale(0.113)).add(u.scale(0.113)), 0.109, 0.013, Kingdom.Jade, 6, 6, 6);
      this.m.beam(p, V.Y.scale(2.856), 0.061, Kingdom.Roof, 6, 6);
      this.m.beam(p.up(-0.07), p.up(-0.071).sub(u.scale(1.423)), 0.032, Kingdom.Gold, 7, 6);
    }
    this.end();
  }

  private cabin(x: number, z: number, yaw: number, size: number, broken: boolean): void {
    this.begin(this.land.point(x, z), yaw, size);
    this.paths.house(this.origin, size);
    this.block(0, -3.32, 0, 10, 7.531, 7.11, Kingdom.Stone, 2);
    this.block(0, 0.478, 0, 11.13, 0.48, 8.5, Kingdom.Timber);
    this.block(0, 2.311, 0, 9.43, 3.814, 5.82, broken ? Kingdom.Stone : Kingdom.Lime, 8);
    for (let side = -1; side <= 1; side += 2) {
      for (let j = 0; j <= 4; j++) {
        if (broken && j === 2) continue;
        this.block(2.42 * (j - 2), 2.29, 3.291 * side, 0.315, 4.27, 0.346, Kingdom.Timber);
      }
      this.block(0.4, 2.076, 3 * side, 3.37, 3.22, 0.174, Kingdom.Shutter, 9);
    }
    this.eaves(4.24, 6.4, 4.39, this.r.range(2.19, 3.37), broken ? V.hex(0x4f4939) : Kingdom.Roof, false);
    if (!broken) this.block(3.64, 5.3, 0, 1, 3.67, 1, Kingdom.Stone, 2);
    this.timberwork(broken);
    this.end();
    this.solids.push(new Bound(this.origin, 5.79 * size, 7.58 * size));
  }

  private village(x: number, z: number, rad: number, count: number, size: number): void {
    for (let j = 0; j < count * 4 && count > 0; j++) {
      const pick = this.r.disc(rad).add(new V(x, 0, z));
      const p = this.land.point(pick.x, pick.z);
      if (p.y < 1.7 || this.land.normal(p.x, p.z, 7).y < 0.867 || Site.reserved(p.x, p.z, 8)) continue;
      if (p.z < 1580 && M.abs(p.x - Journey.route(p.z)) < 27) continue;
      let ok = true;
      for (const b of this.solids) if (b.c.sub(p).flat.len < b.r + size * 8) { ok = false; break; }
      if (!ok) continue;
      this.cabin(p.x, p.z, 0.233 + this.r.range(-0.212, 0.19) + this.r.int(3) * M.Pi * 0.5, size * this.r.range(0.66, 1.37), j % 3 === 0);
      count--;
    }
  }

  private bridge(p: V, span: number, yaw: number, size: number): void {
    this.begin(p, yaw, size); const length = span / size;
    const segments = Math.floor(length / 6);
    let last: V = V.Zero;
    for (let j = 0; j <= segments; j++) {
      const x = j / segments;
      const v = new V((x - 0.5) * length, 5 * M.sin(x * M.Pi), 0);
      if (j > 0) {
        this.m.box(last.add(v).scale(0.5), v.sub(last).scale(0.511), V.Y.scale(0.31), V.Z.scale(2.813), Kingdom.Lacquer);
        this.rails(last.add(V.Z.scale(2.41)), v.add(V.Z.scale(2.41)), 2, 1.4, false);
        this.rails(last.sub(V.Z.scale(2.41)), v.sub(V.Z.scale(2.41)), 2, 1.4, false);
      }
      this.solids.push(new Bound(this.origin.add(this.ax.localV(v.sub(V.Y.scale(0.59))).scale(size)), 3.12 * size, 2.04 * size));
      if (j % 2 === 1) this.block(v.x, v.y - 9.37, 0, 2.31, 18.47, 5.18, Kingdom.Stone, 2);
      last = v;
    }
    this.end();
  }
  // --- Manors ---
  private crest(c: V, size: number, dir: number): void {
    const f = V.Z.scale(dir);
    for (let side = -1; side <= 1; side += 2) {
      const s = side * size;
      const basePt = c.sub(V.Y.scale(size * 0.436));
      this.m.tube(basePt, c.add(V.X.scale(s * 0.592)), c.add(V.Y.scale(size * 0.768)), 0.069 * size, 0.025 * size, Kingdom.Gold, 7, 9, 7);
      for (let j = 0; j < 4; j++) {
        const start = basePt.add(new V(s * (0.13 + j * 0.046), size * (0.04 + j * 0.16), 0));
        const end = c.add(new V(s * (1 - 0.157 * j), size * (0.134 + 0.246 * j), 0));
        this.m.tube(start, start.add(new V(s * 0.38, size * (-0.12 + 0.032 * j), 0)), end, 0.087 * size, 0.012 * size, Kingdom.Gold, 7, 8, 5);
      }
    }
    this.m.box(c, V.X.scale(0.134 * size).add(V.Y.scale(0.225 * size)), V.Y.scale(0.225 * size).sub(V.X.scale(0.134 * size)), f.scale(0.08 * size), Kingdom.Gold, 7);
    this.m.tube(c.sub(V.Y.scale(0.415 * size)), c.sub(V.Y.scale(0.648 * size)), c.sub(V.Y.scale(0.96 * size)), 0.089 * size, 0.01 * size, Kingdom.Gold, 7, 4, 6);
  }

  private gable(c: V, right: V, front: V, w: number, h: number): void {
    const a = c.sub(right.scale(w)), b = c.add(right.scale(w)), top = c.up(h);
    const n = front.unit; const start = this.m.vCount;
    this.m.vert(a, n, Kingdom.Lime, 8); this.m.vert(top, n, Kingdom.Lime, 8); this.m.vert(b, n, Kingdom.Lime, 8); this.m.tri(start, start + 1, start + 2);
    this.m.beam(a, b, 0.24, Kingdom.Lacquer); this.m.beam(c, top, 0.21, Kingdom.Timber);
    for (let sign = -1; sign <= 1; sign += 2) {
      const arm = right.scale(sign);
      for (let j = 1; j <= 4; j++) {
        const p = c.add(arm.scale(w * j / 5));
        this.m.beam(p, p.up(h * (1 - j * 0.2)), 0.092, Kingdom.Lacquer);
      }
      let prev = top;
      for (let j = 1; j <= 9; j++) {
        const t = j / 9;
        const q = top.add(arm.scale(t * (w + 0.67))).sub(V.Y.scale(h * t * (1.7 - 0.7 * t)));
        this.m.box(prev.add(q).scale(0.5).sub(front.scale(1.76)), q.sub(prev).scale(0.582), V.Y.scale(0.253), front.scale(2.37), Kingdom.Jade.scale(0.664), 6);
        this.m.beam(prev.add(front.scale(0.592)), q.add(front.scale(0.592)), 0.201, Kingdom.Roof, 6, 7);
        this.m.beam(prev.add(front.scale(0.66)).sub(V.Y.scale(0.209)), q.add(front.scale(0.66)).sub(V.Y.scale(0.209)), 0.061, Kingdom.Gold, 7, 6);
        prev = q;
      }
    }
  }

  private keep(site: Site): void {
    const center = new V(site.x, site.h - 0.4, site.z);
    this.begin(center, site.yaw, site.size);
    const span = site.rad / site.size;
    this.block(0, -4.68, 0, 33, 10.3, 27, Kingdom.Stone, 2);
    for (let j = 0; j < 18; j++) {
      const w = 32.61 - j * 0.334;
      this.block(0, 0.47 + j * 0.283, 0, w, 0.34, w * 0.812, j % 4 === 1 ? Kingdom.Stone.scale(0.74) : Kingdom.Stone, 2);
      this.block(0, 0.36 + j * 0.282, -18.4 + j * 0.446, 6.7, 0.3, 1.23, Kingdom.Lime.scale(0.82), 2);
    }
    for (let s = -1; s <= 1; s += 2) {
      this.rails(new V(3.4 * s, 0.25, -18.69), new V(3.4 * s, 5.13, -10.91), 12, 1, true);
      for (let j = 0; j < 6; j++) {
        this.block(s * (13.6 + 0.61 * j), -1.1, 0, 1.02, 9 - j * 0.41, 16, Kingdom.Stone, 2);
      }
    }
    let y = 5.2;
    for (let level = 0; level < 5; level++) {
      const x = 12.39 - level * 1.56, z = x * 0.765;
      const height = level === 4 ? 6.87 : level === 0 ? 6.42 : 5.7;
      const walls = level === 0 ? Kingdom.Timber : level === 4 ? Kingdom.Lacquer : Kingdom.Lime;
      this.block(0, y + 0.41, 0, 2 * x + 3, 0.89, 2 * z + 3, Kingdom.Lacquer);
      this.block(0, y + height * 0.5, 0, 2 * x, height, 2 * z, walls, 8);
      for (let side = 0; side < 4; side++) {
        const u = side === 0 ? V.X : side === 1 ? V.Z : side === 2 ? V.X.scale(-1) : V.Z.scale(-1);
        const o = u.cross(V.Y);
        const width = side % 2 === 0 ? x : z, front = side % 2 === 0 ? z : x;
        const c = V.Y.scale(y).add(o.scale(front + 0.11));
        const n = 2 * Math.floor(width * 0.43) + 1;
        for (let i = 0; i <= n; i++) {
          const offset = (i * 2 / n - 1) * width;
          const p = c.add(u.scale(offset)).add(o.scale(0.09));
          if (i < n) {
            const window = p.add(u.scale(width / n)).sub(o.scale(0.04));
            this.m.box(window.up(0.56 * height), u.scale(width / n * 0.73), V.Y.scale(height * (level === 0 ? 0.37 : 0.217)), o.scale(0.134), Kingdom.Shutter, 9);
            this.m.box(window.up(0.326 * height), u.scale(width / n * 0.85), V.Y.scale(0.127), o.scale(0.45), Kingdom.Timber);
          }
          this.m.beam(p, p.up(height), 0.177, level === 0 ? Kingdom.Vermilion : Kingdom.Timber, 5, 6);
          this.m.box(p.up(height - 0.53), u.scale(0.572), V.Y.scale(0.34), o.scale(0.764), Kingdom.Lacquer);
          this.m.box(p.up(height - 0.184), u.scale(0.833), V.Y.scale(0.139), o.scale(1.1), Kingdom.Vermilion);
          this.m.box(p.up(height - 0.81), u.scale(0.48), V.Y.scale(0.065), o.scale(0.89), Kingdom.Gold, 7);
        }
        this.rails(c.sub(u.scale(width + 1.06)).add(o.scale(1.11)).up(0.66), c.add(u.scale(width + 1.06)).add(o.scale(1.11)).up(0.66), n * 2, 1.12);
        if (level === 0 && side % 2 === 0) this.gable(c.up(height + 0.05).add(o.scale(4.81)), u, o, 5.11, 4.11);
        if (level === 2) this.gable(c.up(height + 0.05).add(o.scale(4.81)), u, o, 4.61, 3.82);
      }
      this.eaves(y + height, x + 3.51, z + 3.51, level === 4 ? 6.33 : 4.68, level % 2 === 0 ? Kingdom.Roof : Kingdom.Jade.scale(0.66), true);
      if (level === 1 || level === 3) {
        for (let s = -1; s <= 1; s += 2) {
          const dx = s * (x + 0.98);
          this.m.beam(new V(dx - 1.22, y + height - 0.5, -z - 2.16), new V(dx + 1.22, y + height - 0.5, -z - 2.16), 0.101, Kingdom.Gold, 7, 6);
          this.flag(new V(dx, y + height - 0.55, -z - 2.16), 2.16, 7.92);
        }
      }
      y += height + 2.53;
    }
    for (let s = -1; s <= 1; s += 2) {
      const p = new V(s * 2.7, y + 3.8, 0);
      this.m.tube(p, p.add(new V(1.99 * s, 0, 0)), p.add(new V(1.44 * s, 3, 0)), 0.649, 0.082, Kingdom.Gold, 7, 12, 8);
      this.m.tube(p.up(0.673), p.add(new V(0.823 * s, 1.11, 0)), p.add(new V(0.47 * s, 2.68, 0)), 0.33, 0.011, Kingdom.Gold, 7, 8, 7);
    }
    this.end(); this.solids.push(new Bound(center, site.size * 13.73, site.size * (y + 5)));
    // Perimeter galleries, four corner towers and an open foregate.
    const radius = M.max(18.4, span * 0.854);
    for (let side = 0; side < 4; side++) {
      const a = site.yaw + side * M.Pi * 0.5;
      const local = Axes.fromAngles(a, 0, 0);
      const wall = center.sub(local.f.scale(radius * site.size));
      this.begin(wall, a, site.size);
      for (let s = -1; s <= 1; s += 2) {
        const gap = side === 0 ? 2.24 : 0;
        this.block(s * (radius + gap) * 0.5, -2.84, 0, radius - gap, 11.41, 1.6, Kingdom.Stone, 2);
        this.block(s * (radius + gap) * 0.5, 3.12, 0, radius - gap, 0.84, 1.94, Kingdom.Lime, 8);
        this.block(s * (radius + gap) * 0.5, 3.73, 0, radius - gap, 0.46, 2.4, Kingdom.Roof, 6);
      }
      if (side === 0) {
        this.block(0, 4.7, 0, 8.34, 3, 3.76, Kingdom.Lacquer);
        this.block(0, 4.83, -1.92, 6.73, 1.89, 0.17, Kingdom.Shutter, 9);
        this.eaves(6.18, 5.67, 3.49, 2.08, Kingdom.Roof, true);
      }
      this.end();
      const outpost = wall.add(local.r.scale(radius * site.size));
      this.begin(outpost, a, site.size * 0.88);
      this.block(0, -3.28, 0, 8.51, 15.5, 8.51, Kingdom.Stone, 2);
      for (let j = 0; j < 2; j++) {
        this.block(0, 6.11 + j * 4.64, 0, 7 - j * 1.18, 4.84, 7 - j * 1.18, Kingdom.Lime, 8);
        this.block(0, 6.3 + j * 4.64, 0, 7.21 - j * 1.18, 1.36, 7.21 - j * 1.18, Kingdom.Shutter, 9);
        this.eaves(8.39 + j * 4.64, 5.52 - 0.86 * j, 5.52 - 0.86 * j, 2.76, Kingdom.Roof, false);
      }
      this.end();
      this.solids.push(new Bound(outpost, 4.49 * site.size, 15.2 * site.size));
    }
  }
  // --- Orchard / Timberwork ---
  private timberwork(broken: boolean): void {
    if (this.origin.z > 980 || this.origin.z < 110) return;
    const knot = new Rand(Math.floor(this.origin.z * 619 + this.origin.x * 211));
    for (let sign = -1; sign <= 1; sign += 2) {
      this.block(sign * 4.791, 2.47, 0, 0.13, 1.86, 3.11, Kingdom.Shutter, 9);
      this.block(sign * 5.086, 3.71, 0, 0.36, 0.25, 7.68, Kingdom.Timber);
      this.block(sign * 4.929, 1.52, 0, 0.327, 0.171, 3.9, Kingdom.Timber);
      this.block(0, 3.793, sign * 3.273, 10.99, 0.35, 0.451, Kingdom.Timber);
      for (let ix = -2; ix <= 2; ix++) this.block(sign * 4.865, 2.31, ix * 1.46, 0.24, 3.87, 0.202, Kingdom.Timber);
      for (let j = 0; j < 6; j++) {
        this.block(sign * 4.83, 0.78 + j * 0.122, 0, 0.163, 0.089, 5.907, Kingdom.Timber);
        this.block(0, 0.78 + j * 0.122, sign * 3.018, 9.695, 0.089, 0.164, Kingdom.Timber);
      }
      this.block(0, 1.786, sign * 3.167, 0.216, 2.8, 0.19, Kingdom.Timber);
      for (let j = 0; j < 4; j++) {
        this.block(0, 0.562 - j * 0.185, sign * (4.31 + j * 0.307), 3.761, 0.228, 0.637, Kingdom.Stone, 2);
      }
      if (sign < 0 && knot.f() > 0.42) {
        const start = new V(-2.1, 3.997, -3.569);
        this.m.beam(start, start.add(V.X.scale(4.26)), 0.077, Kingdom.Timber, 5);
        for (let j = 0; j < 6; j++) {
          if (broken && j === 3) continue;
          this.flag(start.add(V.X.scale(0.352 + j * 0.704)), 0.647, knot.range(0.61, 0.954));
        }
      }
    }
    if (knot.f() < 0.543) {
      const x = knot.f() < 0.5 ? -6.69 : 6.69;
      this.block(x, 1.1, 0.71, 4.37, 3.34, 4.1, broken ? Kingdom.Stone.scale(0.8) : Kingdom.Timber, 5);
      for (let j = 0; j < 12; j++) {
        const h = 3.51 - 0.123 * j;
        this.block(x, h, -1.94 + j * 0.424, 5.02, 0.14, 0.472, Kingdom.Roof, 6);
      }
    }
    if (broken) {
      this.m.beam(new V(-1.81, 1.14, -3.35), new V(1.9, 3.51, -3.35), 0.177, Kingdom.Timber, 5, 5);
      this.m.beam(new V(-1.41, 3.46, -3.29), new V(1.89, 1.26, -3.26), 0.169, Kingdom.Timber, 5, 5);
      for (let i = 0; i < 12; i++) this.block(6.93, knot.range(0.31, 0.82), knot.range(-2.94, 2.69), knot.range(0.71, 3.22), 0.27, 0.49, Kingdom.Timber);
    }
    for (let i = 0; i < 2; i++) {
      const rx = (i === 0 ? -1 : 1) * knot.range(5.8, 7.93);
      if (knot.f() < 0.21) continue;
      let last: V = V.Zero;
      for (let j = 0; j <= 7; j++) {
        const pt = new V(rx, 0, -7.27 + j * 1.876);
        const at = this.origin.add(this.ax.localV(pt).scale(this.scale));
        pt; // y will be overwritten below
        const y = (this.land.sample(at.x, at.z) - this.origin.y) / this.scale;
        const p2 = new V(pt.x, y, pt.z);
        const h = knot.range(0.91, 1.71);
        if (!broken || j !== 5) {
          this.m.beam(p2.up(-0.31), p2.up(h), 0.132, Kingdom.Timber, 5, 6);
          if (j > 0) {
            this.m.beam(last.up(1.03), p2.up(1.03), 0.116, Kingdom.Lacquer.scale(0.857), 5, 5);
            this.m.beam(last.up(0.52), p2.up(0.52), 0.07, Kingdom.Timber, 5, 5);
          }
        }
        last = p2;
      }
    }
  }

  private terrace(x: number, z: number, length: number, heading: number): void {
    this.begin(this.land.point(x, z), heading, 1); let last: V = V.Zero;
    const seed = new Rand(Math.floor(z * 10));
    for (let i = 0; i <= length; i++) {
      const p0 = new V(0.84 * M.sin(0.15 * i) + 0.113 * M.cos(0.27 * i), 0, i);
      const q = this.origin.add(this.ax.localV(p0));
      const p = new V(p0.x, this.land.sample(q.x, q.z) - this.origin.y, p0.z);
      if (i > 0) {
        for (let j = 0; j < 3; j++) {
          if (j === 2 && i % 12 > 8) continue;
          const dx = p.sub(last).scale(seed.range(0.49, 0.65));
          this.m.box(p.add(last).scale(0.5).add(new V(seed.range(-0.09, 0.08), 0.367 * j + 0.056, 0)), V.X.scale(0.57 - 0.12 * j), V.Y.scale(seed.range(0.183, 0.254)), dx, Kingdom.Stone.scale(seed.range(0.57, 1.08)), 2);
        }
      }
      if (i % 6 === 0) this.m.beam(p, p.up(1.4), 0.156, Kingdom.Timber, 5, 6);
      last = p;
    }
    this.end();
  }

  private orchards(): void {
    this.terrace(-54, 330, 51, 0.229);
    this.terrace(-167, 316, 72, 0.38);
    this.terrace(-87, 353, 55, 0.27);
    this.terrace(-83, 120, 67, -0.26);
    this.terrace(16, 147, 61, -0.156);
    this.terrace(55, 124, 79, -0.156);
    this.terrace(82, 155, 73, -0.132);
    this.terrace(26, 322, 64, -0.211);
    this.terrace(32, 399, 61, 0.085);
  }
  // --- WindRoad / Orchard lights ---
  private pendant(suspension: V, cord: number, radius: number): void {
    const top = suspension.up(-cord);
    this.m.beam(suspension, top, 0.042 * radius, Kingdom.Shutter, 5, 6);
    const c = top.up(-1.31 * radius);
    const shape = [0.561, 0.865, 0.976, 1, 0.971, 0.82, 0.57];
    for (let j = 0; j < 6; j++) {
      const a = top.up(-0.426 * radius * j), b = a.up(-0.426 * radius);
      this.m.tube(a, V.lerp(a, b, 0.5), b, shape[j] * radius, shape[j + 1] * radius, V.hex(0xf57821), 13, 1, 12);
    }
    for (let j = -1; j <= 1; j += 2) {
      const end = c.up(j * 1.27 * radius);
      this.m.beam(end, end.up(j * 0.21 * radius), 0.757 * radius, Kingdom.Shutter, 5, 12);
      this.m.beam(end, end.up(j * 0.073 * radius), 0.79 * radius, Kingdom.Gold, 7, 12);
    }
    const baseP = c.up(-1.51 * radius);
    this.m.beam(baseP, baseP.up(-0.647 * radius), 0.071 * radius, Kingdom.Gold, 7);
    this.flag(baseP.up(-0.587 * radius), 0.281 * radius, radius * 1.12);
    this.lights.push({ p: this.origin.add(this.ax.localV(c).scale(this.scale)), size: radius * this.scale, col: new V(1.12, 0.331, 0.037), angle: 0, a: 0.37, b: c.x, c: c.y, d: 0 });
  }

  private atGate(): void {
    for (let s = -1; s <= 1; s += 2) {
      const top = new V(13.34 * s, 19.313, -0.83);
      this.m.beam(top.add(V.X.scale(s * 2.76)), top, 0.179, Kingdom.Shutter);
      this.m.beam(top.add(V.X.scale(s * 2.61)).up(-2.13), top.add(V.X.scale(s * 0.24)), 0.135, Kingdom.Gold, 7);
      this.pendant(top, 0.841, 0.879);
      this.pendant(top.add(V.X.scale(s * 1.69)), 2.81, 0.553);
      const p = new V(21.3 * s, 25.015, -0.78);
      this.pendant(p, 0.87, 0.569);
      for (let i = 0; i < 9; i++) {
        const xx = new V((14.62 - i * 0.486) * s, 18.841 - 0.219 * i, -0.17);
        this.flag(xx, 0.233, 0.57 + 0.44 * M.cos(i));
      }
    }
  }

  private windRoad(): void {
    // Ceremonial poles at the departure ledge. Nothing spans the leap.
    for (let s = -1; s <= 1; s += 2) {
      this.begin(this.land.point(14.67 * s, 4.8), 0.063 * s, 1);
      this.column(0, -2.4, 0, 11.4, 0.219, Kingdom.Lacquer);
      this.column(0, -0.7, 0, 2.15, 0.451, Kingdom.Stone);
      this.column(0, 7.53, 0, 0.27, 0.289, Kingdom.Gold);
      this.block(-s * 0.51, 7.97, 0, 4.2, 0.29, 0.341, Kingdom.Timber);
      this.block(-s * 0.53, 8.16, 0, 4.78, 0.11, 0.51, Kingdom.Gold, 7);
      this.pendant(new V(-2.16 * s, 8, 0), 0.469, 0.493);
      this.pendant(new V(-1.03 * s, 7.99, 0), 1.37, 0.309);
      this.flag(new V(1.1 * s, 7.77, 0), 0.88, 5.64);
      this.end();
      this.solids.push(new Bound(this.origin, 0.47, 9.32));
    }
    // The suspended path is built from curved ropes and individual slats.
    const z0 = 1046;
    this.begin(new V(Journey.route(z0), 29.3, z0), -0.197, 1);
    const half = 65;
    let last: V = V.Zero;
    for (let j = 0; j <= 120; j++) {
      const h = j / 60 - 1;
      const p = new V(half * h, 13.8 * h * h + 0.13 * M.sin(j * 0.3), 0.646 * M.cos(h * 4.6));
      if (j > 0) {
        const a = p.add(last).scale(0.5);
        const tangent = p.sub(last).unit;
        if (j !== 43 && j !== 91 && j !== 92) {
          const side = new V(0, 0.091 * M.sin(j * 58.41), 1);
          this.m.box(a, tangent.scale(0.484 + 0.035 * M.cos(5 * j)), V.Y.scale(0.148), side.scale(2.41 + 0.29 * M.cos(6.43 * j)), Kingdom.Timber.scale(0.891 + 0.198 * M.sin(j * 78.3)));
        }
        for (let s = -1; s <= 1; s += 2) {
          const off = V.Z.scale(s * 1.831), cable = off.add(V.Y.scale(2.74));
          this.m.beam(last.add(off), p.add(off), 0.228, Kingdom.Lacquer);
          this.m.beam(last.add(cable), p.add(cable), 0.136, Kingdom.BoneRope);
          this.m.beam(last.add(cable).up(-1.29), p.add(cable).up(-1.29), 0.057, Kingdom.BoneRope);
          if (j % 3 === 0) this.m.beam(p.add(off), p.add(cable), 0.089, Kingdom.BoneRope);
          if (j % 12 === 0) this.m.beam(p.add(off).up(-1), p.add(cable).up(0.7), 0.211, Kingdom.Vermilion);
        }
        if (j % 4 === 0) this.solids.push(new Bound(this.origin.add(this.ax.localV(a).up(-0.412)), 2.389, 3.62));
        if (j % 6 === 0) {
          const hook = a.sub(V.Z.scale(1.972));
          this.pendant(hook, 1.04 + 0.869 * M.sin(j * 2.18), 0.52);
          this.flag(hook.add(V.X.scale(1.6)), 0.341, 2.18 + 0.4 * M.sin(j));
        }
      }
      last = p;
    }
    this.end();
    // A line of votive lamps rests beneath the second arch.
    this.begin(new V(Journey.route(1352), 32, 1352), -0.16, 1);
    last = V.Zero;
    for (let j = 0; j <= 48; j++) {
      const h = j / 24 - 1;
      const p = new V(44 * h, 17 * h * h, 0);
      if (j > 0) this.m.beam(last, p, 0.137, Kingdom.BoneRope);
      if (j % 4 === 0) this.pendant(p, 0.471 + 0.85 * M.abs(M.sin(j)), 0.588);
      else this.flag(p, 0.44, 1.08 + 0.32 * M.cos(j * 2));
      last = p;
    }
    this.end();
  }
}
