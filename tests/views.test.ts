import { describe, expect, it } from "vitest";
import { groupByCell, looksUp } from "../src/render/views.ts";

const tan = Math.tan((54 * Math.PI) / 180 / 2);

describe("looksUp (reflection skip, original Painter.cs)", () => {
  it("skips the mirror when the whole view is above the horizon", () => {
    // Pitched up 60 degrees, level wings.
    const a = Math.PI / 3;
    const f = { x: 0, y: Math.sin(a), z: Math.cos(a) };
    const u = { x: 0, y: Math.cos(a), z: -Math.sin(a) };
    const r = { x: 1, y: 0, z: 0 };
    expect(looksUp(f, r, u, tan, 16 / 9)).toBe(true);
  });

  it("keeps the mirror when the view reaches the horizon or below", () => {
    const level = { f: { x: 0, y: 0, z: 1 }, u: { x: 0, y: 1, z: 0 }, r: { x: 1, y: 0, z: 0 } };
    expect(looksUp(level.f, level.r, level.u, tan, 16 / 9)).toBe(false);
    // Slightly up, but the bottom edge still sees below the horizon.
    const a = 0.2;
    const f = { x: 0, y: Math.sin(a), z: Math.cos(a) };
    const u = { x: 0, y: Math.cos(a), z: -Math.sin(a) };
    expect(looksUp(f, level.r, u, tan, 16 / 9)).toBe(false);
  });

  it("accounts for a banked view reaching down at the corners", () => {
    // Pitched up 40 degrees and banked 60 degrees: a corner dips below.
    const a = (40 * Math.PI) / 180;
    const b = Math.PI / 3;
    const f = { x: 0, y: Math.sin(a), z: Math.cos(a) };
    const u0 = { x: 0, y: Math.cos(a), z: -Math.sin(a) };
    const r0 = { x: 1, y: 0, z: 0 };
    const r = { x: r0.x * Math.cos(b) + u0.x * Math.sin(b), y: r0.y * Math.cos(b) + u0.y * Math.sin(b), z: r0.z * Math.cos(b) + u0.z * Math.sin(b) };
    const u = { x: u0.x * Math.cos(b) - r0.x * Math.sin(b), y: u0.y * Math.cos(b) - r0.y * Math.sin(b), z: u0.z * Math.cos(b) - r0.z * Math.sin(b) };
    expect(looksUp(f, r, u, tan, 16 / 9)).toBe(false);
  });
});

describe("groupByCell", () => {
  it("groups nearby items and separates distant ones", () => {
    const items = [{ x: 10, z: 10 }, { x: 50, z: 80 }, { x: 400, z: 10 }, { x: -10, z: 10 }];
    const groups = groupByCell(items, (p) => p, 256);
    expect(groups.length).toBe(3);
    expect(groups.flat().length).toBe(items.length);
    expect(groups.find((g) => g.length === 2)).toEqual([{ x: 10, z: 10 }, { x: 50, z: 80 }]);
  });
});
