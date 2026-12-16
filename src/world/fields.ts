import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat } from "three/webgpu";
import { M } from "../core/geometry.ts";

function tile(x: number, y: number, z: number, mask: number): number {
  const h =
    (((x & mask) + (y & mask) * 541 + (z & mask) * 532181 + 4235) >>> 0);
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

export function makeGrainTexture(): DataTexture {
  const n = 512;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const v = y / n;
      const a = tileN(u * 8, v * 8, 0, 8);
      const b = tileN(u * 16, v * 16, 0, 16);
      const c = tileN(u * 32, v * 32, 0, 32);
      const e = tileN(u * 64, v * 64, 0, 64);
      const f = tileN(u * 128, v * 128, 0, 128);
      const g = tileN(u * 256, v * 256, 0, 256);
      const h = tileN(x, y, 0, 512);
      const k = (x + y * n) * 4;
      data[k] = pack(a * 0.45 + b * 0.236 + c * 0.14 + e * 0.087 + f * 0.05 + g * 0.024 + h * 0.013);
      data[k + 1] = pack(c * 0.39 + e * 0.28 + f * 0.17 + g * 0.105 + h * 0.055);
      data[k + 2] = pack(f * 0.53 + g * 0.31 + h * 0.16);
      data[k + 3] = pack(h);
    }
  }
  const tex = new DataTexture(data, n, n, RGBAFormat);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}
