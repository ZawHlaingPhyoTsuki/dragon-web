/**
 * Core math, deterministic PRNG, value noise, and mesh helpers.
 * Ported from original-source/src/Geometry.cs.
 */

export class V {
  readonly x: number;
  readonly y: number;
  readonly z: number;

  constructor(x: number, y: number, z: number) {
    this.x = x;
    this.y = y;
    this.z = z;
  }

  static readonly Zero = new V(0, 0, 0);
  static readonly X = new V(1, 0, 0);
  static readonly Y = new V(0, 1, 0);
  static readonly Z = new V(0, 0, 1);

  add(b: V): V {
    return new V(this.x + b.x, this.y + b.y, this.z + b.z);
  }

  sub(b: V): V {
    return new V(this.x - b.x, this.y - b.y, this.z - b.z);
  }

  neg(): V {
    return new V(-this.x, -this.y, -this.z);
  }

  scale(s: number): V {
    return new V(this.x * s, this.y * s, this.z * s);
  }

  mul(b: V): V {
    return new V(this.x * b.x, this.y * b.y, this.z * b.z);
  }

  div(s: number): V {
    return this.scale(1 / s);
  }

  dot(a: V): number {
    return this.x * a.x + this.y * a.y + this.z * a.z;
  }

  cross(a: V): V {
    return new V(
      this.y * a.z - this.z * a.y,
      this.z * a.x - this.x * a.z,
      this.x * a.y - this.y * a.x,
    );
  }

  get len2(): number {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }

  get len(): number {
    return Math.sqrt(this.len2);
  }

  get unit(): V {
    const l = this.len2;
    return l < 1e-14 ? V.Y : this.scale(1 / Math.sqrt(l));
  }

  get flat(): V {
    return new V(this.x, 0, this.z);
  }

  up(dy: number): V {
    return new V(this.x, this.y + dy, this.z);
  }

  static hex(rgb: number): V {
    return new V(
      ((rgb >> 16) & 255) / 255,
      ((rgb >> 8) & 255) / 255,
      (rgb & 255) / 255,
    );
  }

  static lerp(a: V, b: V, t: number): V {
    return new V(
      a.x + (b.x - a.x) * t,
      a.y + (b.y - a.y) * t,
      a.z + (b.z - a.z) * t,
    );
  }

  toString(): string {
    return `(${this.x.toFixed(2)}, ${this.y.toFixed(2)}, ${this.z.toFixed(2)})`;
  }
}

export class Axes {
  readonly r: V;
  readonly u: V;
  readonly f: V;

  constructor(r: V, u: V, f: V) {
    this.r = r;
    this.u = u;
    this.f = f;
  }

  static fromBasis(forward: V, up: V): Axes {
    const f = forward.unit;
    const r = up.cross(f).unit;
    const u = f.cross(r);
    return new Axes(r, u, f);
  }

  static fromAngles(yaw: number, pitch: number, bank: number): Axes {
    const sy = M.sin(yaw);
    const cy = M.cos(yaw);
    const sp = M.sin(pitch);
    const cp = M.cos(pitch);
    const f = new V(sy * cp, sp, cy * cp);
    const right = new V(cy, 0, -sy);
    const up = f.cross(right);
    const r = right.scale(M.cos(bank)).sub(up.scale(M.sin(bank)));
    const u = f.cross(r);
    return new Axes(r, u, f);
  }

  local(x: number, y: number, z: number): V {
    return new V(
      this.r.x * x + this.u.x * y + this.f.x * z,
      this.r.y * x + this.u.y * y + this.f.y * z,
      this.r.z * x + this.u.z * y + this.f.z * z,
    );
  }

  localV(v: V): V {
    return this.local(v.x, v.y, v.z);
  }
}

/** Deterministic 32-bit xorshift PRNG matching Geometry.cs Rand. */
export class Rand {
  private state: number;

  constructor(seed: number) {
    this.state = ((seed >>> 0) + 137) >>> 0;
  }

  next(): number {
    let x = this.state;
    x = (x ^ (x << 13)) >>> 0;
    x = (x ^ (x >>> 17)) >>> 0;
    x = (x ^ (x << 5)) >>> 0;
    this.state = x;
    return x;
  }

  f(): number {
    return (this.next() >>> 8) * (1 / 16777216);
  }

  range(a: number, b: number): number {
    return a + (b - a) * this.f();
  }

  int(n: number): number {
    return (this.next() % (n >>> 0)) | 0;
  }

  ring(rad: number): V {
    const a = this.f() * M.Tau;
    return new V(M.cos(a) * rad, 0, M.sin(a) * rad);
  }

  disc(radius: number): V {
    return this.ring(M.root(this.f()) * radius);
  }

  color(a: number, b: number): V {
    return V.lerp(V.hex(a), V.hex(b), this.f());
  }
}

/** Math, interpolation, and deterministic 2D value/fBm noise matching Geometry.cs M. */
export const M = {
  Pi: 3.14159265,
  Tau: 6.28318531,
  Deg: 3.14159265 / 180,

  sin(a: number): number {
    return Math.sin(a);
  },

  cos(a: number): number {
    return Math.cos(a);
  },

  /** Note: matches C# M.Atan(x, y) -> Math.Atan2(x, y). */
  atan(x: number, y: number): number {
    return Math.atan2(x, y);
  },

  root(a: number): number {
    return Math.sqrt(a);
  },

  pow(a: number, b: number): number {
    return Math.pow(a, b);
  },

  abs(a: number): number {
    return Math.abs(a);
  },

  sq(a: number): number {
    return a * a;
  },

  sat(a: number): number {
    return a < 0 ? 0 : a > 1 ? 1 : a;
  },

  limit(a: number, b: number, c: number): number {
    return a < b ? b : a > c ? c : a;
  },

  max(a: number, b: number): number {
    return a > b ? a : b;
  },

  min(a: number, b: number): number {
    return a < b ? a : b;
  },

  lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
  },

  cub(x: number): number {
    return x * x * (3 - 2 * x);
  },

  s(a: number, b: number, x: number): number {
    return M.cub(M.sat((x - a) / (b - a)));
  },

  window(a: number, b: number, c: number, d: number, x: number): number {
    return M.s(a, b, x) * M.s(d, c, x);
  },

  bell(x: number): number {
    return Math.exp(-x * x);
  },

  herm(a: number, b: number, m0: number, m1: number, t: number): number {
    return (
      a +
      t *
        (m0 +
          t *
            (3 * (b - a) -
              2 * m0 -
              m1 +
              t * (2 * (a - b) + m0 + m1)))
    );
  },

  wrap(a: number): number {
    return a - M.Tau * Math.floor((a + M.Pi) / M.Tau);
  },

  damp(a: number, target: number, speed: number, dt: number): number {
    return M.lerp(a, target, 1 - Math.exp(-speed * dt));
  },

  hash(x: number): number {
    let h = x >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    h = Math.imul(h, 0x7feb352d) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0;
    h = Math.imul(h, 0x846ca68b) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h;
  },

  r(x: number, y: number): number {
    const hx = Math.imul(x | 0, 0x96de1b17) >>> 0;
    const hy = Math.imul(y | 0, 0x236847ad) >>> 0;
    return (M.hash((hx + hy) >>> 0) >>> 8) * (1 / 16777216);
  },

  /** Smooth value noise, consistently seeded across the world and all tools. */
  n(x: number, y: number): number {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const a = M.cub(x - i);
    const b = M.cub(y - j);
    return M.lerp(
      M.lerp(M.r(i, j), M.r(i + 1, j), a),
      M.lerp(M.r(i, j + 1), M.r(i + 1, j + 1), a),
      b,
    );
  },

  fb(x: number, y: number): number {
    return (
      0.535 * M.n(x, y) +
      0.266 * M.n(1.56 * x + 1.33 * y, 1.56 * y - 1.33 * x) +
      0.132 * M.n(4.16 * y, -4.16 * x) +
      0.067 * M.n(x * 8.1, y * 8.1)
    );
  },
};

export interface Vertex {
  p: V;
  mat: number;
  n: V;
  ao: number;
  col: V;
  par: number;
  s: number;
  t: number;
  a: number;
  b: number;
}

export function makeVertex(
  pos: V,
  normal: V,
  color: V,
  material = 0,
  u = 0,
  v = 0,
  occlusion = 1,
  tag = 0,
  aux = 0,
  aux2 = 0,
): Vertex {
  return {
    p: pos,
    mat: material,
    n: normal,
    ao: occlusion,
    col: color,
    par: tag,
    s: u,
    t: v,
    a: aux,
    b: aux2,
  };
}

export interface Instance {
  p: V;
  size: number;
  col: V;
  angle: number;
  a: number;
  b: number;
  c: number;
  d: number;
}

export function makeInstance(
  pos: V,
  scale: number,
  color: V,
  rot: number,
  x = 0,
  y = 0,
  z = 0,
  w = 0,
): Instance {
  return { p: pos, size: scale, col: color, angle: rot, a: x, b: y, c: z, d: w };
}

export class MeshBuilder {
  readonly v: Vertex[] = [];
  readonly ids: number[] = [];

  tri(a: number, b: number, c: number): void {
    this.ids.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  grid(first: number, nx: number, ny: number): void {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const i = first + y * (nx + 1) + x;
        this.quad(i, i + nx + 1, i + nx + 2, i + 1);
      }
    }
  }

  face(a: V, b: V, c: V, d: V, col: V, material: number, tag = 0): void {
    const n = b.sub(a).cross(d.sub(a)).unit;
    const q = this.v.length;
    this.v.push(
      makeVertex(a, n, col, material, 0, 0, 1, tag),
      makeVertex(b, n, col, material, 1, 0, 1, tag),
      makeVertex(c, n, col, material, 1, 1, 1, tag),
      makeVertex(d, n, col, material, 0, 1, 1, tag),
    );
    this.quad(q, q + 1, q + 2, q + 3);
  }
}
