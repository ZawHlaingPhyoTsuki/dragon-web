import { describe, expect, it } from "vitest";
import { Site } from "../src/world/sites.ts";

describe("Site (settlement terraces)", () => {
  it("contains all 22 authored sites from Sites.cs", () => {
    // Counted directly from Site.All array literal in original-source/src/Sites.cs lines 10-33
    expect(Site.All).toHaveLength(22);
  });

  it("checks reservation inside and outside site bounds", () => {
    // Origin (0,0) is outside all sites' (rad + 4) square boxes
    expect(Site.reserved(0, 0)).toBe(false);
    // Every site center is inside its own reserved square
    for (const s of Site.All) {
      expect(Site.reserved(s.x, s.z)).toBe(true);
    }
  });

  it("flattens terrain height to s.h at isolated site centers and leaves far terrain untouched", () => {
    // At an isolated site's center (d = 0 <= s.rad), u = 0, rim = 0, sin(0) = 0,
    // so Terraces returns M.lerp(s.h, h, 0) + 0 = s.h regardless of input h.
    // Site 18 (-1347, 105, h=286, outer=229) and Site 21 (90, -1451, h=245, outer=276)
    // do not overlap any neighbor's outer box.
    expect(Site.terraces(-1347, 105, 999)).toBe(286);
    expect(Site.terraces(-1347, 105, -50)).toBe(286);
    expect(Site.terraces(90, -1451, 12)).toBe(245);

    // At (0,0), |0 - s.x| > s.outer or |0 - s.z| > s.outer for all 22 sites, so h is unchanged.
    expect(Site.terraces(0, 0, 123.45)).toBe(123.45);
  });
});
