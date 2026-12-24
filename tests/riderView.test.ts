import { describe, expect, it } from "vitest";
import { RiderView } from "../src/flight/riderView.ts";
import { Journey } from "../src/flight/journey.ts";

describe("RiderView", () => {
  const pose = Journey.at(5);
  const focus = pose.p.add(pose.axis.localV(RiderView.Focus));

  it("looks at the rider from the chosen distance, starting from behind", () => {
    const view = new RiderView();
    const c = view.camera(pose);
    expect(c.p.sub(focus).len).toBeCloseTo(view.distance, 4);
    const toFocus = focus.sub(c.p).unit;
    expect(toFocus.dot(c.axis.f)).toBeCloseTo(1, 4);
    // From behind: the camera is on the dragon's tail side of the rider.
    expect(c.p.sub(focus).dot(pose.axis.f)).toBeLessThan(0);
  });

  it("turns to the front and clamps height and zoom", () => {
    const view = new RiderView();
    view.turn(Math.PI, 0);
    expect(view.camera(pose).p.sub(focus).dot(pose.axis.f)).toBeGreaterThan(0);
    view.turn(0, 100); expect(view.elevation).toBe(1.45);
    view.turn(0, -100); expect(view.elevation).toBe(-1.2);
    view.zoom(-100); expect(view.distance).toBe(1.2);
    view.zoom(100); expect(view.distance).toBe(14);
    for (const x of [view.camera(pose).p.x, view.camera(pose).p.y, view.camera(pose).p.z]) expect(Number.isFinite(x)).toBe(true);
  });
});
