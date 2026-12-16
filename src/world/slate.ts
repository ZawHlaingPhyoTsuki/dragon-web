import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from "three/webgpu";
import { M } from "../core/geometry.ts";

function tile(x: number, y: number, z: number, mask: number): number {
  const h = (((x & mask) + (y & mask) * 541 + (z & mask) * 532181 + 4235) >>> 0);
  return ((M.hash(h) >>> 8) * (1 / 16777216));
}

function tileN(x: number, y: number, z: number, n: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const k = Math.floor(z);
  const a = M.cub(x - i);
  const b = M.cub(y - j);
  const c = M.cub(z - k);
  const m = n - 1;
  const lo = M.lerp(
    M.lerp(tile(i, j, k, m), tile(i + 1, j, k, m), a),
    M.lerp(tile(i, j + 1, k, m), tile(i + 1, j + 1, k, m), a),
    b,
  );
  if (c === 0) return lo;
  return M.lerp(
    lo,
    M.lerp(
      M.lerp(tile(i, j, k + 1, m), tile(i + 1, j, k + 1, m), a),
      M.lerp(tile(i, j + 1, k + 1, m), tile(i + 1, j + 1, k + 1, m), a),
      b,
    ),
    c,
  );
}

function pack(x: number): number {
  return (M.sat(x) * 255 + 0.5) | 0;
}

function fault(
  a: number,
  b: number,
  n: number,
): { d: number; rock: number } {
  const x = Math.floor(a);
  const y = Math.floor(b);
  let d0 = 100;
  let d1 = 100;
  let rock = 0.5;
  for (let j = y - 1; j <= y + 1; j++) {
    for (let i = x - 1; i <= x + 1; i++) {
      const p = i - a + 0.137 + 0.73 * tile(i, j, 4, n - 1);
      const q = j - b + 0.137 + 0.73 * tile(i, j, 13, n - 1);
      const dist = p * p + q * q;
      if (dist < d0) {
        d1 = d0;
        d0 = dist;
        rock = tile(i, j, 8, n - 1);
      } else if (dist < d1) {
        d1 = dist;
      }
    }
  }
  return { d: M.root(d1) - M.root(d0), rock };
}

export function makeSlateTexture(): DataTexture {
  const N = 1024;
  const pixels = new Uint8Array(N * N * 4);
  const z = new Float32Array(N * N);

  for (let j = 0; j < N; j++) {
    const v = j / N;
    for (let i = 0; i < N; i++) {
      const u = i / N;
      const k = i + N * j;
      const soft = tileN(u * 8, v * 8, 0, 8);
      const l = tileN(u * 16, v * 16, 3, 16);
      const m = tileN(u * 32, v * 32, 8, 32);
      const p = tileN(u * 64, v * 64, 2, 64);
      const fleck = tileN(u * 128, v * 128, 4, 128);
      const r = tileN(u * 256, v * 256, 0, 256);
      const fine = tileN(u * 512, v * 512, 0, 512);
      const dust = tile(i, j, 0, 1023);
      const a = u + 0.054 * (soft - 0.5) + 0.0067 * (m - 0.5) + 0.0013 * fleck + 0.00063 * fine;
      const b = v + 0.022 * (l - 0.5) + 0.0021 * p + 0.00081 * r + 0.00049 * dust;
      const w1 = fault(4 * a + 4 * b, 8 * b - 4 * a, 4);
      const w2 = fault(8 * a, 16 * b + 8 * a, 8);
      const w3 = fault(16 * a - 16 * b, 32 * b, 16);
      const broad = 0.32 * soft + 0.216 * l + 0.182 * m + 0.122 * p + 0.08 * fleck + 0.049 * r + 0.031 * fine;
      const rock = 0.52 * w1.rock + 0.27 * w2.rock + 0.21 * w3.rock;
      const cuts =
        M.s(0.11, 0.003, w1.d) * 0.65 * M.s(0.17, 0.52, p) +
        M.s(0.073, 0, w2.d) * 0.47 * M.s(0.3, 0.6, m) +
        0.22 * M.s(0.142, 0.023, w3.d) * M.s(0.32, 0.67, fleck);
      const line = M.abs(broad + 0.04 * rock - 0.487);
      const seam = M.s(0.0084, 0.0008, line) * M.s(0.38, 0.64, p);
      const slope =
        0.41 * rock + 0.43 * broad + 0.11 * M.s(0.04, 0.39, w1.d) + 0.05 * M.s(0.031, 0.43, w2.d);
      z[k] = slope - 0.18 * cuts + 0.012 * fine + 0.007 * dust + 0.008 * seam;
      pixels[k * 4 + 2] = pack(
        0.49 + (slope - 0.5) * 0.88 - 0.59 * cuts + 0.072 * (fine - 0.51) + 0.114 * (dust - 0.51) + 0.172 * seam,
      );
      pixels[k * 4 + 3] = pack(0.19 * rock + 0.657 * broad + 0.153 * r + 0.279 * seam);
    }
  }

  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const du = z[j * N + ((i - 1) & 1023)] - z[j * N + ((i + 1) & 1023)];
      const dv = z[((j - 1) & 1023) * N + i] - z[((j + 1) & 1023) * N + i];
      pixels[k * 4] = pack(0.5 + du * 3.75);
      pixels[k * 4 + 1] = pack(0.5 + dv * 3.75);
    }
  }

  const tex = new DataTexture(pixels, N, N, RGBAFormat);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
