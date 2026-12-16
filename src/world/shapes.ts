import { M, V } from "../core/geometry.ts";
import { MeshBuilder } from "./meshBuilder.ts";

export class Shapes extends MeshBuilder {
  static mix(a: V, b: V, c: V, t: number): V {
    return V.lerp(V.lerp(a, b, t), V.lerp(b, c, t), t);
  }

  tube(from: V, bend: V, to: V, thick: number, thin: number, col: V, mat: number, steps = 6, sides = 8, warp = 0): void {
    const start = this.vCount;
    let axis = bend.sub(from).unit;
    let r = (M.abs(axis.y) < 0.85 ? V.Y : V.X).cross(axis).unit;
    for (let i = 0; i <= steps; i++) {
      const q = i / steps;
      const c = Shapes.mix(from, bend, to, q);
      axis = V.lerp(bend.sub(from), to.sub(bend), q).unit;
      const u = axis.cross(r).unit;
      r = u.cross(axis).unit;
      const rad = M.lerp(thick, thin, q);
      for (let j = 0; j <= sides; j++) {
        const a = M.Tau * j / sides;
        const n = r.scale(M.sin(a)).add(u.scale(M.cos(a)));
        const p = c.add(n.scale(rad * (1 + warp * (M.sin(3 * a + 0.52 * i) + 0.41 * M.sin(5 * a - 0.7 * i)))));
        this.vert(p, n, col, mat, j / sides, q, 0.94);
      }
    }
    this.grid(start, sides, steps);
  }

  beam(from: V, to: V, radius: number, col: V, mat = 5, sides = 8): void {
    this.tube(from, from.add(to).scale(0.5), to, radius, radius, col, mat, 1, sides);
  }

  box(c: V, x: V, y: V, z: V, col: V, mat = 5): void {
    this.face(c.sub(x).add(y).sub(z), c.sub(x).add(y).add(z), c.add(x).add(y).add(z), c.add(x).add(y).sub(z), col, mat);
    this.face(c.add(x).sub(y).sub(z), c.add(x).sub(y).add(z), c.sub(x).sub(y).add(z), c.sub(x).sub(y).sub(z), col.scale(0.71), mat);
    this.face(c.sub(x).sub(y).sub(z), c.sub(x).add(y).sub(z), c.add(x).add(y).sub(z), c.add(x).sub(y).sub(z), col, mat);
    this.face(c.add(x).sub(y).add(z), c.add(x).add(y).add(z), c.sub(x).add(y).add(z), c.sub(x).sub(y).add(z), col, mat);
    this.face(c.sub(x).sub(y).add(z), c.sub(x).add(y).add(z), c.sub(x).add(y).sub(z), c.sub(x).sub(y).sub(z), col, mat);
    this.face(c.add(x).sub(y).sub(z), c.add(x).add(y).sub(z), c.add(x).add(y).add(z), c.add(x).sub(y).add(z), col, mat);
  }

  brick(c: V, size: V, col: V, mat = 5): void {
    this.box(c, V.X.scale(size.x * 0.5), V.Y.scale(size.y * 0.5), V.Z.scale(size.z * 0.5), col, mat);
  }
}
