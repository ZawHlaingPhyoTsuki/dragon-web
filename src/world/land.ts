/**
 * Sculpted valley/mountain heightfield, 6-ray ambient occlusion, and 54x54 tile mesh builder.
 * Ported from original-source/src/Land.cs.
 */

import { M, V } from "../core/geometry.ts";
import { Journey } from "../flight/journey.ts";
import { Site } from "./sites.ts";

export interface LandTile {
  centerX: number;
  centerY: number;
  centerZ: number;
  radius: number;
  first: number;
  count: number;
}

export interface LandData {
  xs: Float32Array;
  zs: Float32Array;
  nx: number;
  nz: number;
  heights: Float32Array;
  ambient: Float32Array;
}

export interface LandMeshData extends LandData {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  tiles: LandTile[];
}

export class Land {
  static readonly CacheVersion = 11;
  static readonly Sea = 0;

  readonly xs: Float32Array;
  readonly zs: Float32Array;
  readonly nx: number;
  readonly nz: number;
  readonly heights: Float32Array;
  readonly ambient: Float32Array;

  constructor(data?: LandData, onStage?: (stage: string) => void) {
    if (data) {
      this.xs = data.xs;
      this.zs = data.zs;
      this.nx = data.nx;
      this.nz = data.nz;
      this.heights = data.heights;
      this.ambient = data.ambient;
      return;
    }

    this.xs = Land.axis(-144, 144, 12400);
    this.zs = Land.axis(-65, 1585, 12400);
    this.nx = this.xs.length;
    this.nz = this.zs.length;
    this.heights = new Float32Array(this.nx * this.nz);
    this.ambient = new Float32Array(this.nx * this.nz);
    onStage?.("Sculpting valley heightfield...");
    this.populateHeights();
    onStage?.("Computing terrain ambient occlusion...");
    this.populateAmbient();
  }

  static axis(a: number, b: number, c: number): Float32Array {
    const l: number[] = [];
    for (let x = a; x >= a - c; ) {
      l.push(x);
      const t = a - x;
      x -= 1.6 + M.min(80, t * 0.0109 + M.max(0, t - 3060) * 0.0081);
    }
    l.reverse();
    for (let x = a + 1.6; x < b - 1e-3; x += 1.6) l.push(x);
    for (let x = b; x < b + c; ) {
      l.push(x);
      const t = x - b;
      x += 1.6 + M.min(80, t * 0.0109 + M.max(0, t - 3060) * 0.0081);
    }
    return new Float32Array(l);
  }

  static peak(
    x: number,
    z: number,
    cx: number,
    cz: number,
    wx: number,
    wz: number,
  ): number {
    const v = M.sq((x - cx) / wx) + M.sq((z - cz) / wz);
    return v > 1 ? 0 : M.sq(1 - M.root(v));
  }

  static ridge(x: number, z: number): number {
    return 1 - M.abs(2 * M.n(x, z) - 1);
  }

  static sculpt(
    x: number,
    z: number,
    track: number,
    sites: readonly Site[] = Site.All,
  ): number {
    const d = x - track;
    const abs = M.abs(d);
    const n = M.n(x * 0.008 + 3, z * 0.008);
    const n2 = M.n(x * 0.023, z * 0.023 + 85);
    const edge = M.fb(0.0041 * x + 90, 0.0041 * z - 2);
    const wx = x + 260 * (edge - 0.5);
    const wz = z + 214 * (M.fb(0.0038 * x, 0.0038 * z) - 0.5);
    const m = M.fb(wx * 0.00088, wz * 0.00088);
    const r = Land.ridge(wx * 0.00192 + 8, wz * 0.00192 + 3);
    const teeth = Land.ridge(wx * 0.0057, wz * 0.0047);
    const far = M.s(1120, 6300, M.max(M.abs(x), M.abs(z - 1450)));
    const cut = M.n(wx * 0.00049, wz * 0.00049 + 70);
    let h = m * 0.9 + r * 0.16 + cut * 0.37 + 0.055 * teeth - 0.625;
    h = h * (1270 + 1860 * far) + 90 * far;
    h +=
      far * 165 +
      2200 * Land.peak(wx, wz, -1380, 5400, 3070, 3020) +
      1367 * Land.peak(wx, wz, 2650, 4920, 2010, 2170) +
      1230 * Land.peak(wx, wz, -3120, 2120, 2070, 1820) +
      1500 * Land.peak(wx, wz, 880, -3100, 1910, 2010);
    h +=
      M.s(-24, 380, h) *
      ((edge - 0.5) * 278 +
        (n - 0.5) * 116 +
        (n2 - 0.5) * 42 +
        17 * (M.n(x * 0.07, z * 0.07) - 0.5));

    const lake =
      M.window(1730, 2620, 4290, 5500, z) *
      M.s(1900, 970, M.abs(x + 135 * M.sin(z * 0.005)));
    h = M.lerp(
      h,
      (edge - 0.53) * 398 + (m - 0.5) * 289 + (n2 - 0.5) * 53 - 23,
      lake * 0.91,
    );

    const valley = M.window(-850, -40, 1610, 2690, z);
    const width = 412 + 89 * M.sin(z * 0.007) + 109 * (edge - 0.5);
    const ridge = M.s(126, 654, abs) * M.s(1540, 750, abs) * valley;
    h = h * (1 - 0.33 * valley) + ridge * (144 + 230 * edge + 28 * n + 70 * r);
    const reach = M.s(93, 428, abs) * valley;
    h +=
      reach *
      (151 * (M.fb(wx * 0.014, wz * 0.013) - 0.5) +
        63 * (M.n(x * 0.054 + 7, z * 0.053) - 0.5) +
        38 * (M.n(x * 0.095 + 7, z * 0.099 + 3) - 0.5));

    const inner =
      M.window(-500, 0, 1550, 2200, z) * M.s(width * 1.7, width * 0.66, abs);
    let meadow =
      5.64 +
      M.limit((481 - z) * 0.0043, -1.5, 1.4) +
      1.1 * (n - 0.45) +
      0.26 * (n2 - 0.5);
    meadow += M.s(10, 204, abs) * (0.9 + 35 * edge + 21 * (n - 0.5));
    let river = 148 + 42 * M.sin(z * 0.0082) + 22 * M.sin(0.018 * z);
    river *= M.s(1002, 758, z);
    const riverwidth = 21 + 12 * n + 7 * M.sin(z * 0.015);
    meadow -=
      15 *
      M.s(
        riverwidth + 17,
        riverwidth - 11,
        M.abs(x - river) + 5 * (n2 - 0.5),
      ) *
      M.window(-100, 220, 889, 972, z);
    h = M.lerp(h, meadow, inner);

    const ravine = M.window(816, 1000, 1530, 1782, z);
    const lip =
      22 +
      15 * n +
      5 * M.sin(z * 0.043) +
      5 * M.sin(z * 0.121) +
      4 * M.sin(z * 0.0206);
    const outcrop = M.n(x * 0.087, z * 0.042);
    const cliff = M.s(
      lip - 6,
      lip + 25 + 59 * n,
      abs + 29 * (edge - 0.5) + 17 * (n2 - 0.5) + 10 * (outcrop - 0.5),
    );
    const spine =
      37 + 40 * M.sin(0.0103 * z + 0.66 * x * 0.01) + 84 * edge + 47 * n + 38 * n2;
    let ravY = -9 + cliff * spine + M.s(33, 275, abs) * (53 + 72 * teeth) + 7 * (n - 0.5);
    ravY +=
      M.s(18, 61, abs) *
      (22 * (M.n(x * 0.051, z * 0.073) - 0.5) +
        9 * (M.n(x * 0.13, z * 0.12) - 0.5));
    h = M.lerp(h, ravY, ravine * M.s(492, 186, abs));
    h = M.lerp(
      h,
      -14 + 18 * (n - 0.5),
      M.s(115, 27, abs) * M.window(920, 973, 1890, 2390, z),
    );

    const spur =
      15 - z - 0.014 * x * x + M.s(6, 54, M.abs(x)) * 12 * (n2 - 0.5);
    const platform =
      M.s(-10, 8, spur) *
      M.s(257 + M.max(0, -z) * 0.42, 62, M.abs(x)) *
      M.s(-691, -206, z);
    const top =
      197.3 -
      0.017 * (z + 3) +
      M.s(7, 94, M.abs(x) + M.abs(z + 3)) *
        (48 * (n - 0.5) + 15 * (n2 - 0.5) + 85 * edge - 42) +
      0.28 * (M.n(0.18 * x, 0.18 * z) - 0.5);
    h = M.lerp(h, top, platform);

    if (h > 418) {
      const ridges = Land.ridge(wx * 0.00617 + 0.043 * n, wz * 0.00431);
      const cuts = Land.ridge(wx * 0.01271, wz * 0.00768 + n2 * 0.14);
      const rock = M.s(418, 1170, h);
      h +=
        rock *
          (118 * (ridges - 0.43) + 81 * (cuts - 0.5) + 43 * (n2 - 0.44)) +
        0.116 * rock * M.max(0, h - 671);
    }

    return Site.terraces(x, z, h, sites);
  }

  private populateHeights(): void {
    const { xs, zs, nx, nz, heights } = this;
    const rowSites: Site[] = [];
    for (let j = 0; j < nz; j++) {
      const z = zs[j];
      const track = Journey.route(z);
      rowSites.length = 0;
      for (let s = 0; s < Site.All.length; s++) {
        const site = Site.All[s];
        if (M.abs(z - site.z) <= site.outer) rowSites.push(site);
      }
      const row = j * nx;
      for (let i = 0; i < nx; i++) {
        heights[row + i] = Land.sculpt(xs[i], z, track, rowSites);
      }
    }
  }

  private populateAmbient(): void {
    const { xs, zs, nx, nz, heights, ambient } = this;
    const dirs: [number, number][] = [];
    for (let q = 0; q < 6; q++) {
      const a = (q * M.Pi) / 3;
      dirs.push([M.cos(a), M.sin(a)]);
    }

    // Precompute X interpolation indices & weights for both radii across all columns,
    // and Z indices/weights per row, avoiding ~22M binary searches while matching sample() exactly.
    const radii = [42, 133];
    const xIdx = new Int32Array(12 * nx);
    const xFrac = new Float64Array(12 * nx);
    for (let r = 0; r < 2; r++) {
      const rad = radii[r];
      for (let q = 0; q < 6; q++) {
        const dx = dirs[q][0] * rad;
        const base = (r * 6 + q) * nx;
        let hint = 0;
        for (let i = 0; i < nx; i++) {
          const tx = xs[i] + dx;
          while (hint < nx - 2 && tx >= xs[hint + 1]) hint++;
          while (hint > 0 && tx < xs[hint]) hint--;
          xIdx[base + i] = hint;
          xFrac[base + i] = M.sat((tx - xs[hint]) / (xs[hint + 1] - xs[hint]));
        }
      }
    }

    const zIdx = new Int32Array(12);
    const zFrac = new Float64Array(12);

    for (let j = 0; j < nz; j++) {
      const z = zs[j];
      for (let r = 0; r < 2; r++) {
        const rad = radii[r];
        for (let q = 0; q < 6; q++) {
          const slot = r * 6 + q;
          const tz = z + dirs[q][1] * rad;
          const jj = Land.find(zs, tz);
          zIdx[slot] = jj * nx;
          zFrac[slot] = M.sat((tz - zs[jj]) / (zs[jj + 1] - zs[jj]));
        }
      }

      const row = j * nx;
      for (let i = 0; i < nx; i++) {
        const id = row + i;
        const y = heights[id];
        let exposure = 0;
        for (let q = 0; q < 6; q++) {
          const s0 = q;
          const k0 = xIdx[s0 * nx + i] + zIdx[s0];
          const u0 = xFrac[s0 * nx + i];
          const v0 = zFrac[s0];
          const h0 =
            u0 < v0
              ? heights[k0] +
                v0 * (heights[k0 + nx] - heights[k0]) +
                u0 * (heights[k0 + nx + 1] - heights[k0 + nx])
              : heights[k0] +
                u0 * (heights[k0 + 1] - heights[k0]) +
                v0 * (heights[k0 + nx + 1] - heights[k0 + 1]);

          const s1 = 6 + q;
          const k1 = xIdx[s1 * nx + i] + zIdx[s1];
          const u1 = xFrac[s1 * nx + i];
          const v1 = zFrac[s1];
          const h1 =
            u1 < v1
              ? heights[k1] +
                v1 * (heights[k1 + nx] - heights[k1]) +
                u1 * (heights[k1 + nx + 1] - heights[k1 + nx])
              : heights[k1] +
                u1 * (heights[k1 + 1] - heights[k1]) +
                v1 * (heights[k1 + nx + 1] - heights[k1 + 1]);

          const v = M.max((h0 - y) / 42, (h1 - y) / 133);
          exposure += M.limit(v, -0.45, 1.8);
        }
        ambient[id] = M.limit(1 - exposure * 0.053, 0.39, 1.09);
      }
    }
  }

  private static find(coords: Float32Array, x: number): number {
    let lo = 0;
    let hi = coords.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (x >= coords[mid]) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  sample(x: number, z: number): number {
    const i = Land.find(this.xs, x);
    const j = Land.find(this.zs, z);
    const k = i + j * this.nx;
    const u = M.sat((x - this.xs[i]) / (this.xs[i + 1] - this.xs[i]));
    const v = M.sat((z - this.zs[j]) / (this.zs[j + 1] - this.zs[j]));
    const h = this.heights;
    return u < v
      ? h[k] + v * (h[k + this.nx] - h[k]) + u * (h[k + this.nx + 1] - h[k + this.nx])
      : h[k] + u * (h[k + 1] - h[k]) + v * (h[k + this.nx + 1] - h[k + 1]);
  }

  point(x: number, z: number): V {
    return new V(x, this.sample(x, z), z);
  }

  floor(v: V): number {
    return M.max(0, this.sample(v.x, v.z));
  }

  normal(x: number, z: number, delta = 2): V {
    return new V(
      this.sample(x - delta, z) - this.sample(x + delta, z),
      delta * 2,
      this.sample(x, z - delta) - this.sample(x, z + delta),
    ).unit;
  }

  /**
   * Build vertex positions, normals, simple height/slope/AO colors,
   * 32-bit triangle indices, and 54x54 cell tile descriptors.
   */
  buildMeshData(): LandMeshData {
    const { xs, zs, nx, nz, heights, ambient } = this;
    const vertexCount = nx * nz;
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const colors = new Float32Array(vertexCount * 3);

    for (let j = 0; j < nz; j++) {
      const a = Math.max(j - 1, 0);
      const b = Math.min(j + 1, nz - 1);
      const dz = zs[b] - zs[a];
      const z = zs[j];
      const row = j * nx;
      for (let i = 0; i < nx; i++) {
        const l = Math.max(i - 1, 0);
        const r = Math.min(i + 1, nx - 1);
        const id = row + i;
        const x = xs[i];
        const y = heights[id];

        const gx = (heights[row + l] - heights[row + r]) / (xs[r] - xs[l]);
        const gz = (heights[a * nx + i] - heights[b * nx + i]) / dz;
        const invLen = 1 / Math.sqrt(gx * gx + 1 + gz * gz);
        const nxVal = gx * invLen;
        const nyVal = invLen;
        const nzVal = gz * invLen;

        const v3 = id * 3;
        positions[v3] = x;
        positions[v3 + 1] = y;
        positions[v3 + 2] = z;

        normals[v3] = nxVal;
        normals[v3 + 1] = nyVal;
        normals[v3 + 2] = nzVal;

        // Simple Phase 1 preview colors (no textures, sky, or water):
        // blend riverbed/valley grass/slate rock/alpine snow by height, slope, and AO.
        const ao = ambient[id];
        const rock = M.s(0.84, 0.48, nyVal);
        const alpine = M.s(540, 920, y) * M.s(0.28, 0.72, nyVal);
        const lowland = M.s(190, 20, y);
        const wet = M.s(4.5, 0.2, y);

        let cr = M.lerp(0.16, 0.48, lowland);
        let cg = M.lerp(0.27, 0.37, lowland);
        let cb = M.lerp(0.14, 0.13, lowland);

        // Blend toward dark slate/basalt on steep cliffs
        cr = M.lerp(cr, 0.23, rock);
        cg = M.lerp(cg, 0.24, rock);
        cb = M.lerp(cb, 0.25, rock);

        // Darken submerged / river channel floor
        cr = M.lerp(cr, 0.11, wet);
        cg = M.lerp(cg, 0.14, wet);
        cb = M.lerp(cb, 0.15, wet);

        // Snow-dusted high peaks
        cr = M.lerp(cr, 0.76, alpine);
        cg = M.lerp(cg, 0.82, alpine);
        cb = M.lerp(cb, 0.88, alpine);

        colors[v3] = cr * ao;
        colors[v3 + 1] = cg * ao;
        colors[v3 + 2] = cb * ao;
      }
    }

    const indices = new Uint32Array((nx - 1) * (nz - 1) * 6);
    const tiles: LandTile[] = [];
    const tileSize = 54;
    let k = 0;

    for (let j = 0; j < nz - 1; j += tileSize) {
      for (let i = 0; i < nx - 1; i += tileSize) {
        const x1 = Math.min(i + tileSize, nx - 1);
        const z1 = Math.min(j + tileSize, nz - 1);
        const first = k;
        let top = -10000;
        let bot = 10000;

        for (let z = j; z <= z1; z++) {
          const row = z * nx;
          for (let x = i; x <= x1; x++) {
            const n = row + x;
            const h = heights[n];
            if (h > top) top = h;
            if (h < bot) bot = h;
            if (z === z1 || x === x1) continue;
            indices[k++] = n;
            indices[k++] = n + nx;
            indices[k++] = n + nx + 1;
            indices[k++] = n;
            indices[k++] = n + nx + 1;
            indices[k++] = n + 1;
          }
        }

        const cx = (xs[i] + xs[x1]) * 0.5;
        const cy = (bot + top) * 0.5;
        const cz = (zs[j] + zs[z1]) * 0.5;
        const dx = xs[x1] - xs[i];
        const dy = top - bot;
        const dz = zs[z1] - zs[j];
        const radius = Math.sqrt(dx * dx + dy * dy + dz * dz) * 0.5;

        tiles.push({
          centerX: cx,
          centerY: cy,
          centerZ: cz,
          radius,
          first,
          count: k - first,
        });
      }
    }

    return {
      xs,
      zs,
      nx,
      nz,
      heights,
      ambient,
      positions,
      normals,
      colors,
      indices,
      tiles,
    };
  }
}
