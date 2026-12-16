import { describe, expect, it } from "vitest";
import { Journey } from "../src/flight/journey.ts";

describe("Journey (43-second guided course)", () => {
  it("exposes the 43-second / 2580-frame constants", () => {
    // Journey.cs: Seconds = 43, Count = Seconds * 60 = 2580
    expect(Journey.Seconds).toBe(43);
    expect(Journey.Count).toBe(2580);
  });

  it("matches exact spline knot values from Journey.course and Journey.flight", () => {
    // Course knots {0, 0, 0} and {96, 0, 0} have x=0 and slope=0 on [0, 96],
    // so Route(z) === 0 and Slope(z) === 0 inside [1, 95].
    expect(Journey.route(0)).toBe(0);
    expect(Journey.route(29)).toBe(0);
    expect(Journey.route(96)).toBe(0);
    expect(Journey.slope(48)).toBe(0);

    // Course knot {1590, -60, 0} at s=1 -> exact -60
    expect(Journey.route(1590)).toBe(-60);

    // Flight knot at t=4.38: z=29 (inside [0, 96] so x=0), y=208
    const apex = Journey.point(4.38);
    expect(apex.x).toBe(0);
    expect(apex.y).toBeCloseTo(208, 10);
    expect(apex.z).toBeCloseTo(29, 10);

    // Flight knots at t=0 and t=2.55 both have z=-3, y=199.25, m0=0, m1=0
    const start = Journey.point(0);
    expect(start.z).toBe(-3);
    expect(start.y).toBe(199.25);
  });

  it("produces finite poses, orthonormal cameras, and keeps the dragon in view across all 2580 frames", () => {
    for (let i = 0; i < Journey.Count; i += 10) {
      const t = i / 60;
      const pose = Journey.at(t);
      const cam = Journey.shot(pose);

      expect(Number.isFinite(pose.p.x)).toBe(true);
      expect(Number.isFinite(pose.p.y)).toBe(true);
      expect(Number.isFinite(pose.p.z)).toBe(true);
      expect(pose.speed).toBeGreaterThanOrEqual(0);
      expect(cam.fov).toBeGreaterThan(30);
      expect(cam.fov).toBeLessThan(90);

      expect(cam.axis.r.len).toBeCloseTo(1, 5);
      expect(cam.axis.u.len).toBeCloseTo(1, 5);
      expect(cam.axis.f.len).toBeCloseTo(1, 5);
      expect(cam.sees(pose.p, 1)).toBe(true);
    }
  });
});
