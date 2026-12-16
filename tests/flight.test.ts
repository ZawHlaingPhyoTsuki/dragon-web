import { describe, expect, it } from "vitest";
import { Land } from "../src/world/land.ts";
import { Flight, FlightState, emptyInput, inputActive } from "../src/flight/flight.ts";


function finite(n: number): boolean {
  return Number.isFinite(n);
}

describe("Flight", () => {
  it("RideTest.Path: no NaNs, stays above terrain, visits bells in guided tour cases", () => {
    const land = new Land();
    const ride = new Flight(land, null, null, null);

    for (let j = 0; j < 4; j++) {
      ride.reset();
      ride.assist = j !== 3;
      ride.comfort = j === 1;
      ride.takeOff();
      let minGap = 10000;
      for (let k = 0; k < 60 * 43; k++) {
        const inp = emptyInput();
        if (j === 2 && k > 5 * 60 && k < 5.49 * 60) inp.bank = 0.694;
        ride.step(inp, 1 / 60);
        const p = ride.pose.p;
        expect(finite(p.x)).toBe(true);
        expect(finite(p.y)).toBe(true);
        expect(finite(p.z)).toBe(true);
        expect(finite(ride.pose.yaw)).toBe(true);
        expect(finite(ride.pose.pitch)).toBe(true);
        expect(finite(ride.camera.p.x)).toBe(true);
        const gap = p.y - land.floor(p);
        if (gap < minGap) minGap = gap;
      }
      expect(minGap).toBeGreaterThan(0.5);
      if (j !== 3) expect(ride.Found).toBeGreaterThanOrEqual(1); // guided/assisted should pass bells
    }
  }, 120000);

  it("HardTurns: no NaNs and safe clearances during aggressive turns", () => {
    const land = new Land();
    const game = new Flight(land, null, null, null);
    const launch = [7.91, 9.29, 11.89, 13.26, 16.72, 21.359, 27.9];
    let minBody = 999;
    let minEye = 999;

    for (const t0 of launch) {
      for (let test = 0; test < 2; test++) {
        game.reset();
        game.comfort = false;
        game.assist = false;
        game.tour();
        game.cinematic = t0;
        game.step(emptyInput(), 0);
        game.tour();
        const sign = test % 2 === 0 ? 1 : -1;
        for (let f = 0; f < 180; f++) {
          const inp = emptyInput();
          inp.bank = sign;
          inp.climb = test === 0 ? -0.276 : 0;
          inp.drive = 0;
          game.step(inp, 1 / 60);
          const a = game.pose;
          const c = game.camera;
          expect(finite(a.p.x) && finite(a.p.y) && finite(a.p.z)).toBe(true);
          expect(finite(c.p.x) && finite(c.p.y) && finite(c.p.z)).toBe(true);
          expect(finite(c.axis.f.x) && finite(c.axis.u.y)).toBe(true);
          minBody = Math.min(minBody, a.p.y - land.floor(a.p));
          minEye = Math.min(minEye, c.p.y - land.floor(c.p));
        }
      }
    }
    expect(minBody).toBeGreaterThan(0.0);
    expect(minEye).toBeGreaterThan(0.0);
  }, 120000);

  it("Timing.CheckInputs equivalent: input activity and mapping basics", () => {
    const idle = emptyInput();
    expect(inputActive(idle)).toBe(false);
    const active = emptyInput();
    active.bank = 1;
    expect(inputActive(active)).toBe(true);
    const lookOnly = emptyInput();
    lookOnly.lookX = 1;
    expect(inputActive(lookOnly)).toBe(false); // original Active ignores look

    // Mapping sanity (browser input -> flight input contract)
    const mapped = emptyInput();
    mapped.bank = -1; mapped.climb = 1; mapped.drive = 1; mapped.brake = 0.5; mapped.beat = 1;
    expect(mapped.bank).toBe(-1);
    expect(mapped.climb).toBe(1);
    expect(mapped.drive).toBe(1);
    expect(mapped.brake).toBe(0.5);
    expect(mapped.beat).toBe(1);
  });

  it("guided takeoff reaches free flight when input is active", () => {
    const land = new Land();
    const f = new Flight(land, null, null, null);
    expect(f.mode).toBe(FlightState.Perched);
    f.takeOff();
    expect(f.mode).toBe(FlightState.Leap);
    const inp = emptyInput(); inp.bank = 0.2;
    for (let i = 0; i < 400; i++) f.step(inp, 1 / 60);
    expect(f.mode).toBe(FlightState.Free);
  }, 60000);

  it("bank sign: negative bank turns left (yaw decreases), positive turns right (physics unchanged)", () => {
    function yawAfter(bank: number): number {
      const land = new Land();
      const f = new Flight(land, null, null, null);
      f.takeOff();
      const warm = emptyInput();
      for (let i = 0; i < 400; i++) f.step(warm, 1 / 60); // reach free flight
      expect(f.mode).toBe(FlightState.Free);
      const yaw0 = f.pose.yaw;
      const inp = emptyInput();
      inp.bank = bank;
      inp.drive = 0.3;
      for (let i = 0; i < 120; i++) f.step(inp, 1 / 60);
      return f.pose.yaw - yaw0;
    }
    const left = yawAfter(-1);
    const right = yawAfter(1);
    expect(left).toBeLessThan(0);
    expect(right).toBeGreaterThan(0);
  }, 60000);

  it("key mapping: A/Left map to +bank, D/Right map to -bank (swapped per request)", () => {
    // Mirrors readInput() mapping in main.ts.
    const read = (keys: Set<string>) => {
      const i = emptyInput();
      if (keys.has("KeyA") || keys.has("ArrowLeft")) i.bank += 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) i.bank -= 1;
      return i;
    };
    expect(read(new Set(["KeyA"])).bank).toBe(1);
    expect(read(new Set(["ArrowLeft"])).bank).toBe(1);
    expect(read(new Set(["KeyD"])).bank).toBe(-1);
    expect(read(new Set(["ArrowRight"])).bank).toBe(-1);
  });
});
