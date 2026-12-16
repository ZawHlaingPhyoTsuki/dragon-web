import { describe, expect, it } from "vitest";
import { Axes, M, Rand, V } from "../src/core/geometry.ts";

describe("V (3D vector)", () => {
  it("handles hex color conversion and vector arithmetic", () => {
    // 0xe9ae48 -> R=0xe9 (233), G=0xae (174), B=0x48 (72), divided by 255
    const c = V.hex(0xe9ae48);
    expect(c.x).toBeCloseTo(233 / 255, 10);
    expect(c.y).toBeCloseTo(174 / 255, 10);
    expect(c.z).toBeCloseTo(72 / 255, 10);

    // (1,2,3) + (4,-1,2) = (5,1,5); dot((1,2,3),(4,-1,2)) = 4 - 2 + 6 = 8
    const a = new V(1, 2, 3);
    const b = new V(4, -1, 2);
    expect(a.add(b)).toEqual(new V(5, 1, 5));
    expect(a.dot(b)).toBe(8);
    // (1,0,0) x (0,1,0) = (0,0,1)
    expect(V.X.cross(V.Y)).toEqual(V.Z);
  });

  it("falls back to V.Y when normalizing near-zero vector", () => {
    // Geometry.cs: len2 < 1e-14f ? Y : ...
    expect(V.Zero.unit).toEqual(V.Y);
    expect(new V(1e-8, 0, 0).unit).toEqual(V.Y);
    // 3 / sqrt(3^2 + 4^2) = 3/5 = 0.6, 4/5 = 0.8 (evaluated via * (1 / sqrt(l)))
    const u = new V(3, 4, 0).unit;
    expect(u.x).toBeCloseTo(0.6, 12);
    expect(u.y).toBeCloseTo(0.8, 12);
    expect(u.z).toBe(0);
  });
});

describe("Axes (orthonormal basis)", () => {
  it("matches identity basis at yaw=0, pitch=0, bank=0", () => {
    // By substitution into Axes.fromAngles(0,0,0):
    // sy=0, cy=1, sp=0, cp=1 -> f=(0,0,1), right=(1,0,0), r=(1,0,0), u=f x r=(0,1,0)
    const ax = Axes.fromAngles(0, 0, 0);
    expect(ax.r.x).toBeCloseTo(1, 10);
    expect(ax.r.y).toBeCloseTo(0, 10);
    expect(ax.r.z).toBeCloseTo(0, 10);
    expect(ax.u.x).toBeCloseTo(0, 10);
    expect(ax.u.y).toBeCloseTo(1, 10);
    expect(ax.u.z).toBeCloseTo(0, 10);
    expect(ax.f.x).toBeCloseTo(0, 10);
    expect(ax.f.y).toBeCloseTo(0, 10);
    expect(ax.f.z).toBeCloseTo(1, 10);
  });

  it("produces unit orthogonal axes for arbitrary angles", () => {
    const ax = Axes.fromAngles(0.45, -0.28, 0.62);
    expect(ax.r.len).toBeCloseTo(1, 8);
    expect(ax.u.len).toBeCloseTo(1, 8);
    expect(ax.f.len).toBeCloseTo(1, 8);
    expect(ax.r.dot(ax.u)).toBeCloseTo(0, 8);
    expect(ax.u.dot(ax.f)).toBeCloseTo(0, 8);
    expect(ax.f.dot(ax.r)).toBeCloseTo(0, 8);
  });
});

describe("Rand (32-bit xorshift PRNG)", () => {
  it("matches hand-calculated first xorshift step for seed 0", () => {
    // Derivation from Geometry.cs Rand(0):
    // state = (0 >>> 0) + 137 = 137 (0x00000089)
    // x ^= x << 13 -> 0x89 ^ 0x112000 = 0x112089
    // x ^= x >>> 17 -> 0x112089 ^ 0x8 = 0x112081
    // x ^= x << 5 -> 0x112081 ^ 0x2241020 = 0x023530a1 (37040289)
    // f() = (0x023530a1 >>> 8) / 16777216 = 0x023530 / 16777216 = 144688 / 16777216
    const rng = new Rand(0);
    expect(rng.next()).toBe(0x023530a1);

    const rng2 = new Rand(0);
    expect(rng2.f()).toBe(144688 / 16777216);
  });

  it("keeps f(), int(), ring(), and disc() within expected bounds", () => {
    const rng = new Rand(77004);
    for (let i = 0; i < 100; i++) {
      const f = rng.f();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const k = rng.int(7);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThan(7);
      expect(rng.ring(5).len).toBeCloseTo(5, 8);
      expect(rng.disc(5).len).toBeLessThanOrEqual(5 + 1e-8);
    }
  });
});

describe("M (math, splines, and deterministic value noise)", () => {
  it("evaluates smoothstep, window, hermite, and angle wrap analytically", () => {
    // M.cub(0.5) = 0.25 * (3 - 1) = 0.5
    expect(M.cub(0.5)).toBe(0.5);
    expect(M.s(10, 20, 15)).toBe(0.5);
    expect(M.s(10, 20, 5)).toBe(0);
    expect(M.s(10, 20, 25)).toBe(1);
    // Reversed bounds: (15 - 20)/(10 - 20) = 0.5 -> 0.5
    expect(M.s(20, 10, 15)).toBe(0.5);
    expect(M.window(0, 10, 20, 30, 15)).toBe(1);
    expect(M.window(0, 10, 20, 30, -1)).toBe(0);
    expect(M.window(0, 10, 20, 30, 31)).toBe(0);

    // Linear ramp a=2, b=6, m0=4, m1=4 -> exact midpoint 4 at t=0.5
    expect(M.herm(2, 6, 4, 4, 0)).toBe(2);
    expect(M.herm(2, 6, 4, 4, 0.5)).toBe(4);
    expect(M.herm(2, 6, 4, 4, 1)).toBe(6);

    // M.wrap(Pi + 1) = (Pi + 1) - Tau * floor((2*Pi + 1)/Tau) = 1 - Pi
    expect(M.wrap(M.Pi + 1)).toBeCloseTo(1 - M.Pi, 7);
  });

  it("evaluates hash(0)=0, exact lattice noise M.n(i, j) = M.r(i, j), and bounded fBm", () => {
    // hash(0) = 0 because shifts/XORs/multiplications of 0 stay 0
    expect(M.hash(0)).toBe(0);
    // At integer lattice points, cub(0) = 0 so bilinear lerp reduces to M.r(i, j)
    expect(M.n(3, -4)).toBe(M.r(3, -4));
    expect(M.n(0, 0)).toBe(M.r(0, 0));

    // Weights in M.fb sum to 0.535 + 0.266 + 0.132 + 0.067 = 1.0, each octave in [0, 1)
    for (let i = -5; i <= 5; i++) {
      const val = M.fb(i * 1.37, i * -0.83);
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(1);
    }
  });
});
