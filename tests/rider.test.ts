import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Land } from "../src/world/land.ts";
import { parseRider, riderGeometry } from "../src/world/rider.ts";
import { Wyrm } from "../src/world/wyrm.ts";
import { Journey } from "../src/flight/journey.ts";

const file = readFileSync(new URL("../public/data/rider.bin", import.meta.url));
const buffer = () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;

describe("rider.bin", () => {
  const data = parseRider(buffer());

  it("parses into a sane, finite mesh", () => {
    expect(data.vertexCount).toBeGreaterThan(1000);
    expect(data.index.length % 3).toBe(0);
    // One pass, one assert each: a per-value expect() is too slow for ~86k vertices.
    let notFinite = 0, badColor = 0, badMat = 0;
    for (const arr of [data.positions, data.normals, data.colors, data.materials]) {
      for (const x of arr) if (!Number.isFinite(x)) notFinite++;
    }
    for (const c of data.colors) if (c < 0 || c > 1) badColor++;
    for (const m of data.materials) if (m !== 25 && m !== 26) badMat++;
    expect({ notFinite, badColor, badMat }).toEqual({ notFinite: 0, badColor: 0, badMat: 0 });
  });

  it("sits on the saddle in the dragon's body frame", () => {
    // Saddle is at (0, 1.021, 0.076); the rider spans about a metre and a half around it.
    let outside = 0;
    for (let i = 0; i < data.vertexCount; i++) {
      const x = data.positions[i * 3], y = data.positions[i * 3 + 1], z = data.positions[i * 3 + 2];
      if (Math.abs(x) >= 1.5 || y <= 0.3 || y >= 2.6 || Math.abs(z - 0.1) >= 1.2) outside++;
    }
    expect(outside).toBe(0);
    for (const h of [data.handLeft, data.handRight]) {
      expect(Math.abs(h.x)).toBeLessThan(0.8);
      expect(h.y).toBeGreaterThan(1);
      expect(h.z).toBeGreaterThan(0);
    }
  });

  it("builds every attribute the crown material reads", () => {
    const g = riderGeometry(data);
    for (const name of ["position", "normal", "color", "uv", "dmat", "daux", "dlocal"]) {
      expect(g.getAttribute(name).count, name).toBe(data.vertexCount);
    }
    expect(g.index!.count).toBe(data.index.length);
    let other = 0;
    for (const m of g.getAttribute("dmat").array as Float32Array) if (m !== 31 && m !== 32) other++;
    expect(other).toBe(0);
  });

  it("rejects broken files", () => {
    expect(() => parseRider(new ArrayBuffer(8))).toThrow(/too short/);
    const bad = buffer(); new Uint8Array(bad)[0] = 0x58;
    expect(() => parseRider(bad)).toThrow(/magic/);
    expect(() => parseRider(buffer().slice(0, file.byteLength - 2))).toThrow(/size/);
    const wrongIndex = buffer(); const v = new DataView(wrongIndex);
    const ni = v.getUint32(8, true);
    v.setUint16(wrongIndex.byteLength - 2, 65535, true);
    if (data.vertexCount < 65535 && ni > 0) expect(() => parseRider(wrongIndex)).toThrow(/out of range/);
  });

  it("replaces the procedural rider and keeps the dragon finite", () => {
    const land = { floor: () => 197 } as unknown as Land;
    const pose = Journey.at(0); pose.time = 1;
    const plain = new Wyrm(land, {} as any);
    plain.animate(pose);
    const withRider = new Wyrm(land, {} as any);
    const mesh = withRider.setRider(data);
    withRider.animate(pose);
    // No cloak, ribbons or procedural body any more, only reins and straps.
    expect(withRider.geometry.drawRange.count).toBeLessThan(plain.geometry.drawRange.count);
    const pos = (withRider.geometry.getAttribute("position") as any).array as Float32Array;
    let notFinite = 0;
    for (let i = 0; i < withRider.geometry.drawRange.count; i++) if (!Number.isFinite(pos[i])) notFinite++;
    expect(notFinite).toBe(0);
    // The rider's matrix follows the dragon: its seat lands at pose.p + axis * saddle.
    const e = mesh.matrix.elements;
    const seat = pose.p.add(pose.axis.local(0, 1.34, 0.04));
    expect(e[0] * 0 + e[4] * 1.34 + e[8] * 0.04 + e[12]).toBeCloseTo(seat.x, 4);
    expect(e[1] * 0 + e[5] * 1.34 + e[9] * 0.04 + e[13]).toBeCloseTo(seat.y, 4);
    expect(e[2] * 0 + e[6] * 1.34 + e[10] * 0.04 + e[14]).toBeCloseTo(seat.z, 4);
  }, 30000);
});
