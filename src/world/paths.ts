import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from "three/webgpu";
import { Axes, M, V } from "../core/geometry.ts";
import { Journey } from "../flight/journey.ts";

/**
 * A metre-scale plan of the inhabited valley beneath the flight line.
 * Red is trodden earth, green is footing occlusion, blue is the verge,
 * alpha is the old field pattern. Ported from original-source/src/Paths.cs.
 */
export class Paths {
  static readonly W = 1024;
  static readonly H = 2048;
  readonly map = new Uint8Array(Paths.W * Paths.H * 4);
  readonly knots: V[] = [];

  constructor() {
    this.road(2.58, -249, 196, -181, 213, -122, 227, -86, 262, -44, 277, 1, 266, 39, 274, 77, 295, 127, 295, 135, 299);
    this.road(2.31, 185, 319, 198, 325, 222, 334, 264, 403);
    this.road(2.26, -110, 23, -98, 112, -108, 202, -87, 265, -92, 310, -112, 340, -118, 388, -143, 470, -144, 512);
    this.road(1.73, -184, 318, -141, 298, -112, 270, -106, 249, -98, 230, -61, 224, -43, 257, -52, 309, -92, 318);
    this.road(1.34, -150, 172, -112, 170, -52, 199, -60, 226);
    this.road(2.05, 47, 76, 25, 153, 29, 227, 40, 274, 70, 334, 91, 410, 87, 456, 65, 496, 33, 562);
    this.road(1.63, 82, 588, 90, 586, 101, 579, 106, 521, 64, 512, 43, 525);
    this.road(1.98, 149, 547, 167, 534, 195, 494, 228, 458, 251, 412);
    this.road(1.59, -143, 513, -119, 535, -96, 579, -112, 629, -144, 659, -185, 705, -160, 731, -124, 737, -93, 706, -81, 665);
    this.road(1.87, -149, 655, -184, 650, -192, 682, -178, 716, -146, 696, -112, 689, -81, 665);
    this.road(1.22, -79, 665, -45, 636, 0, 606, 30, 564, 55, 576, 82, 582);
    // A narrower, nearly reclaimed pilgrimage road under the torii.
    for (let z = 550; z <= 888; z++) {
      const x = Journey.route(z) + 1.4 * M.sin(0.101 * z) + 2 * M.sin(0.043 * z);
      this.stamp(x, z, 1.65 + 0.38 * M.sin(z * 0.124), 0, 0.56);
    }
    for (let i = 0; i < 4; i++) this.field(-185 + i * 33, 95 + i * 11, 28, 36, -0.26, 0.45 + i * 0.087);
    this.field(-161, 367, 46, 67, 0.36, 0.93);
    this.field(-119, 414, 33, 61, 0.36, 0.47);
    this.field(-159, 439, 36, 60, 0.36, 0.76);
    this.field(-186, 460, 23, 44, 0.36, 0.61);
    this.field(66, 167, 53, 88, -0.107, 0.8);
    this.field(36, 184, 38, 54, -0.107, 0.5);
    this.field(75, 230, 58, 40, -0.107, 0.56);
    this.field(49, 431, 35, 58, 0.07, 0.44);
    this.field(-45, 371, 36, 51, 0.24, 0.42);
    this.field(-70, 394, 23, 81, 0.24, 0.59);
    this.field(-60, 456, 47, 34, 0.24, 0.8);
    this.field(46, 355, 43, 72, -0.23, 0.59);
  }

  private static x(u: number): number {
    return ((512 + u * 2) | 0);
  }

  private static y(v: number): number {
    return ((64 + v * 2) | 0);
  }

  private paint(k: number, value: number): void {
    const t = (255 * M.sat(value) + 0.45) | 0;
    if (t > this.map[k]) this.map[k] = t;
  }

  private stamp(x: number, z: number, radius: number, channel: number, value: number): void {
    const pad = radius * 1.58;
    const x0 = Math.max(0, Paths.x(x - pad));
    const x1 = Math.min(Paths.W - 1, Paths.x(x + pad));
    const y0 = Math.max(0, Paths.y(z - pad));
    const y1 = Math.min(Paths.H - 1, Paths.y(z + pad));
    for (let j = y0; j <= y1; j++) {
      for (let i = x0; i <= x1; i++) {
        const dx = (i - 511.5) * 0.5 - x;
        const dz = (j - 63.5) * 0.5 - z;
        const d = M.root(dx * dx + dz * dz) / radius;
        const at = (j * Paths.W + i) * 4;
        this.paint(at + channel, M.s(1.26, 0.48, d) * value);
        if (channel === 0) this.paint(at + 2, M.s(1.58, 0.94, d) * value);
      }
    }
  }

  private road(width: number, ...c: number[]): void {
    for (let k = 0; k < c.length - 2; k += 2) {
      const low = Math.max(0, k - 2);
      const hi = Math.min(c.length - 2, k + 4);
      const n = 1 + ((2 * M.root(M.sq(c[k] - c[k + 2]) + M.sq(c[k + 1] - c[k + 3]))) | 0);
      for (let j = 0; j < n; j++) {
        const t = j / n;
        const x = M.herm(c[k], c[k + 2], 0.5 * (c[k + 2] - c[low]), 0.5 * (c[hi] - c[k]), t);
        const z = M.herm(c[k + 1], c[k + 3], 0.5 * (c[k + 3] - c[low + 1]), 0.5 * (c[hi + 1] - c[k + 1]), t);
        this.stamp(x, z, width * (0.81 + 0.39 * M.n(x * 0.19, z * 0.19)), 0, 1);
        if ((j & 3) === 0) this.knots.push(new V(x, 0, z));
      }
    }
  }

  private field(x: number, z: number, w: number, h: number, yaw: number, intensity: number): void {
    const f = Axes.fromAngles(yaw, 0, 0);
    const radius = M.max(w, h) * 0.8;
    for (let j = Math.max(0, Paths.y(z - radius)); j <= Math.min(Paths.H - 1, Paths.y(z + radius)); j++) {
      for (let i = Math.max(0, Paths.x(x - radius)); i <= Math.min(Paths.W - 1, Paths.x(x + radius)); i++) {
        const v = new V((i - 511.5) * 0.5 - x, 0, (j - 63.5) * 0.5 - z);
        const u = v.dot(f.r) + 1.72 * M.sin(v.z * 0.098 + x);
        const t = v.dot(f.f) + 2.01 * M.sin(v.x * 0.11);
        const edge = M.min(w * 0.461 - M.abs(u), h * 0.467 - M.abs(t));
        const id = (j * Paths.W + i) * 4;
        this.paint(id + 3, intensity * M.s(-1, 2.7, edge) * (0.76 + 0.164 * M.cos(u * 3.24)));
        this.paint(id + 2, 0.58 * M.s(1.6, 0, M.abs(edge)));
      }
    }
  }

  at(x: number, z: number, channel: number): number {
    const i = Paths.x(x);
    const j = Paths.y(z);
    if (i < 0 || i >= Paths.W || j < 0 || j >= Paths.H) return 0;
    return this.map[4 * (i + j * Paths.W) + channel] / 255;
  }

  house(pos: V, radius: number): void {
    if (M.abs(pos.x) > 250 || pos.z > 974 || pos.z < 10) return;
    this.stamp(pos.x, pos.z, 7.14 * radius, 1, 0.98);
    this.stamp(pos.x, pos.z, 6.89 * radius, 0, 0.69);
    const here = pos.flat;
    let target = here;
    let dist = 61;
    for (const knot of this.knots) {
      const d = knot.sub(here).len;
      if (d < dist) {
        target = knot;
        dist = d;
      }
    }
    if (dist >= 61) return;
    for (let k = 0; k < dist * 2; k++) {
      const t = (0.5 * k) / dist;
      const pt = V.lerp(here, target, t).add(V.X.scale(M.sin(t * 6.283) * dist * 0.055));
      this.stamp(pt.x, pt.z, 1.47 * radius, 0, 0.88);
    }
  }

  bakeTexture(): DataTexture {
    const tex = new DataTexture(this.map, Paths.W, Paths.H, RGBAFormat);
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.magFilter = LinearFilter;
    tex.minFilter = LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }
}
