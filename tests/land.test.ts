import { describe, expect, it } from "vitest";
import { M, V } from "../src/core/geometry.ts";
import { Land } from "../src/world/land.ts";

describe("Land (terrain generation, sampling, and tiled mesh)", () => {
  it("builds strictly increasing non-uniform axes covering the center and outer wings", () => {
    const xs = Land.axis(-144, 144, 12400);
    const zs = Land.axis(-65, 1585, 12400);

    // Strictly increasing coordinates
    for (let i = 1; i < xs.length; i++) {
      expect(xs[i]).toBeGreaterThan(xs[i - 1]);
    }
    for (let j = 1; j < zs.length; j++) {
      expect(zs[j]).toBeGreaterThan(zs[j - 1]);
    }

    // Center region spacing starts at 1.6 m around x=0, z=0
    expect(xs[0]).toBeGreaterThanOrEqual(-144 - 12400);
    expect(xs[0]).toBeLessThan(-12400);
    expect(xs[xs.length - 1]).toBeGreaterThan(12400);
    expect(xs[xs.length - 1]).toBeLessThan(144 + 12400);
  });

  it("evaluates analytical Peak and Ridge helper bounds", () => {
    // Peak at center: v = 0 => (1 - 0)^2 = 1; at edge: v = 1 => (1 - 1)^2 = 0; outside: 0
    expect(Land.peak(10, 20, 10, 20, 50, 80)).toBe(1);
    expect(Land.peak(60, 20, 10, 20, 50, 80)).toBe(0);
    expect(Land.peak(100, 20, 10, 20, 50, 80)).toBe(0);

    // Since M.n in [0, 1), 1 - |2 * M.n - 1| lies in [0, 1]
    for (let i = -3; i <= 3; i++) {
      const r = Land.ridge(i * 0.41, i * -0.73);
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(1);
    }
  });

  it("generates finite heights, clamped AO [0.39, 1.09], and consistent tiled mesh data", { timeout: 30000 }, () => {
    const land = new Land();

    // Land.cs line 50 clamps ambient to [0.39, 1.09]
    for (let i = 0; i < land.ambient.length; i += 97) {
      expect(Number.isFinite(land.heights[i])).toBe(true);
      expect(land.ambient[i]).toBeGreaterThanOrEqual(0.39 - 1e-6);
      expect(land.ambient[i]).toBeLessThanOrEqual(1.09 + 1e-6);
    }

    // Launch ledge near (0, -3) blends toward top ~ 197.3 (Land.cs lines 117-121);
    // valley meadow near (0, 400) blends toward ~5.6 (Land.cs lines 100-106).
    const ledgeY = land.sample(0, -3);
    const meadowY = land.sample(0, 400);
    expect(ledgeY).toBeGreaterThan(170);
    expect(ledgeY).toBeLessThan(225);
    expect(meadowY).toBeGreaterThan(0);
    expect(meadowY).toBeLessThan(20);

    // Floor clamps sample to >= 0
    expect(land.floor(new V(0, 0, 1200))).toBeGreaterThanOrEqual(0);

    // Normal is unit length with positive Y
    const n = land.normal(0, 400);
    expect(n.len).toBeCloseTo(1, 5);
    expect(n.y).toBeGreaterThan(0);

    // Mesh & tile index partitioning invariants
    const mesh = land.buildMeshData();
    const expectedVerts = land.nx * land.nz;
    const expectedIndices = (land.nx - 1) * (land.nz - 1) * 6;
    expect(mesh.positions.length).toBe(expectedVerts * 3);
    expect(mesh.normals.length).toBe(expectedVerts * 3);
    expect(mesh.colors.length).toBe(expectedVerts * 3);
    expect(mesh.indices.length).toBe(expectedIndices);

    let totalTileIndices = 0;
    for (const tile of mesh.tiles) {
      expect(tile.first).toBe(totalTileIndices);
      expect(tile.count).toBeGreaterThan(0);
      expect(tile.radius).toBeGreaterThan(0);
      totalTileIndices += tile.count;
    }
    expect(totalTileIndices).toBe(expectedIndices);

    // Spot-check vertex colors stay non-negative and finite
    for (let i = 0; i < mesh.colors.length; i += 307) {
      expect(Number.isFinite(mesh.colors[i])).toBe(true);
      expect(mesh.colors[i]).toBeGreaterThanOrEqual(0);
    }
    expect(M.max(0, 1)).toBe(1);
  });
});
