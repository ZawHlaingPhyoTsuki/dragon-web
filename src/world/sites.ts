/**
 * Architectural settlement terrace sites and cylindrical obstacle bounds.
 * Ported from original-source/src/Sites.cs.
 */

import { M, V } from "../core/geometry.ts";

export class Site {
  readonly x: number;
  readonly z: number;
  readonly h: number;
  readonly rad: number;
  readonly outer: number;
  readonly size: number;
  readonly yaw: number;
  readonly tiers: number;

  constructor(
    east: number,
    north: number,
    height: number,
    topRadius: number,
    edge: number,
    scale: number,
    levels: number,
    angle: number,
  ) {
    this.x = east;
    this.z = north;
    this.h = height;
    this.rad = topRadius;
    this.outer = edge;
    this.size = scale;
    this.tiers = levels;
    this.yaw = angle;
  }

  static readonly All: readonly Site[] = [
    new Site(-143, 510, 41, 20, 105, 1.09, 5, -0.26),
    new Site(89, 429, 19, 16, 47, 0.78, 3, -0.51),
    new Site(-230, 833, 214, 37, 201, 2.31, 7, 0.33),
    new Site(208, 954, 163, 32, 162, 1.8, 5, 0.11),
    new Site(-82, 682, 23, 14, 71, 0.67, 3, 0.42),
    new Site(-95, 1126, 105, 17, 57, 0.87, 3, 0.3),
    new Site(127, 1201, 146, 24, 98, 1.39, 5, 1.23),
    new Site(-213, 1438, 287, 29, 142, 1.71, 7, 0.35),
    new Site(67, 1546, 231, 28, 104, 1.72, 5, -0.164),
    new Site(436, 2865, 251, 88, 299, 4.27, 7, 0.42),
    new Site(283, 2774, 118, 46, 102, 1.31, 3, 0.273),
    new Site(681, 3050, 144, 63, 175, 2.06, 5, -0.71),
    new Site(-305, 3031, 148, 74, 262, 3.07, 5, 0.04),
    new Site(-451, 3275, 83, 51, 142, 1.47, 3, 0.09),
    new Site(1205, 3610, 245, 107, 416, 4.13, 7, 0.17),
    new Site(-968, 2626, 246, 63, 298, 2.37, 5, -0.54),
    new Site(159, 3948, 177, 115, 261, 2.88, 5, 0.55),
    new Site(1133, 2252, 219, 47, 251, 1.79, 5, -0.16),
    new Site(-1347, 105, 286, 75, 229, 2.05, 5, 0.51),
    new Site(1829, 217, 293, 86, 225, 3.15, 7, -0.61),
    new Site(-264, -713, 177, 69, 208, 2.63, 5, 0.17),
    new Site(90, -1451, 245, 83, 276, 2.75, 5, -0.49),
  ];

  static terraces(
    x: number,
    z: number,
    h: number,
    sites: readonly Site[] = Site.All,
  ): number {
    for (let i = 0; i < sites.length; i++) {
      const s = sites[i];
      const dx = x - s.x;
      const dz = z - s.z;
      if (M.abs(dx) > s.outer || M.abs(dz) > s.outer) continue;
      const d = M.root(dx * dx + dz * dz);
      const u = M.s(s.rad, s.outer, d);
      const w =
        M.n(x * 0.09, z * 0.082) * 0.29 + M.n(x * 0.017, z * 0.018) * 0.71;
      const rim = M.s(
        s.rad,
        s.outer,
        d + (w - 0.5) * (s.outer - s.rad) * 0.45 * M.s(0, 0.218, u),
      );
      h = M.lerp(s.h, h, rim) + (w - 0.5) * s.h * 0.17 * M.sin(M.Pi * rim);
    }
    return h;
  }

  static reserved(x: number, z: number, margin = 4): boolean {
    for (const s of Site.All) {
      if (M.abs(x - s.x) < s.rad + margin && M.abs(z - s.z) < s.rad + margin) {
        return true;
      }
    }
    return false;
  }
}

export class Bound {
  readonly c: V;
  readonly r: number;
  readonly top: number;

  constructor(p: V, radius: number, height: number) {
    this.c = p;
    this.r = radius;
    this.top = p.y + height;
  }
}
