import { describe, expect, it } from "vitest";
import type { Land } from "../src/world/land.ts";
import { Wyrm } from "../src/world/wyrm.ts";
import { Journey } from "../src/flight/journey.ts";

describe("Wyrm geometry", () => {
  it("has no non-finite or far-away indexed vertices", () => {
    // Wyrm only needs floor() for perch/wing clearance checks.
    const land = { floor: () => 197 } as unknown as Land;
    const wyrm = new Wyrm(land, {} as any);
    const pose = Journey.at(0);
    pose.time = 1.0;
    wyrm.animate(pose);

    const pos = (wyrm.geometry.getAttribute("position") as any).array as Float32Array;
    const idx = (wyrm.geometry.index as any).array as Uint32Array;
    const drawCount = wyrm.geometry.drawRange.count;
    const origin = pose.p;

    expect(drawCount).toBeGreaterThan(0);
    let maxDist = 0;
    for (let i = 0; i < drawCount; i++) {
      const vi = idx[i];
      const x = pos[vi * 3];
      const y = pos[vi * 3 + 1];
      const z = pos[vi * 3 + 2];
      expect(Number.isFinite(x), `x finite @${vi}`).toBe(true);
      expect(Number.isFinite(y), `y finite @${vi}`).toBe(true);
      expect(Number.isFinite(z), `z finite @${vi}`).toBe(true);
      const dx = x - origin.x;
      const dy = y - origin.y;
      const dz = z - origin.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > maxDist) maxDist = dist;
      expect(dist, `vertex ${vi} too far (${dist.toFixed(2)}m)`).toBeLessThan(80);
    }
    expect(maxDist).toBeLessThan(80);
  }, 30000);
});
