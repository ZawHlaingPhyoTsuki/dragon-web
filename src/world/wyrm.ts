import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
} from "three/webgpu";
import { riderMesh, type RiderData } from "./rider.ts";
import { Axes, M, V } from "../core/geometry.ts";
import type { Land } from "./land.ts";
import { Pose } from "../flight/journey.ts";

const HideBlue = V.hex(0x224651);
const Dark = V.hex(0x142633);
const Blue = V.hex(0x367177);
const Jade = V.hex(0x46938b);
const Aqua = V.hex(0x74c1a1);
const Amber = V.hex(0xcf702e);
const Gild = V.hex(0xe9ae48);
const Ivory = V.hex(0xffe3a1);
const Bone = V.hex(0xbe884a);
const Red = V.hex(0xc42617);
const Leather = V.hex(0x512117);
const Black = V.hex(0x140e18);

const Scale = 20, Scute = 21, Web = 22, Horn = 23, Bronze = 24, Cloth = 25, Hide = 26, Eye = 27, Silk = 28, Flight = 29;

interface WingJoint { ca: V; sa: V; folded: number; draw: number; tipLag: number; compress: number; }

const lead = [
  new V(0.782, 0.64, 1.23), new V(3.82, 0.63, 0.31), new V(7.15, 0.82, 2.35),
  new V(7.15, 0.82, 2.35), new V(7.15, 0.82, 2.35), new V(7.15, 0.82, 2.35), new V(7.15, 0.82, 2.35),
];
const trail = [
  new V(0.451, 0.031, -3.63), new V(3.49, 0.04, -4.89), new V(5.89, 0.084, -5.41),
  new V(8.62, 0.22, -5.17), new V(10.874, 0.36, -4.23), new V(12.62, 0.57, -2.15), new V(13.55, 0.789, 0.542),
];

const cheeks: number[][] = [
  [-1.02, .293, .301, -.272, -.384], [-.69, .571, .521, -.329, -.477],
  [-.31, .764, .667, -.356, -.59], [.06, .806, .698, -.365, -.637],
  [.34, .767, .588, -.341, -.604], [.62, .662, .456, -.288, -.539],
  [.91, .529, .282, -.265, -.472], [1.13, .451, .21, -.275, -.45],
  [1.39, .468, .212, -.251, -.418], [1.59, .506, .222, -.219, -.385],
  [1.77, .449, .152, -.186, -.339], [1.92, .289, .109, -.144, -.258],
  [1.981, .043, .032, -.112, -.192], [1.989, .001, -.054, -.066, -.082],
];

const profile: number[][] = [
  [-11.62, .017, .02, -.28], [-10.4, .092, .096, -.23], [-9, .145, .17, -.19], [-7, .235, .267, -.22],
  [-5.6, .36, .348, -.27], [-4.2, .52, .46, -.25], [-3.1, .75, .642, -.13],
  [-1.86, 1.031, .837, .018], [-.65, 1.171, .938, .012], [.48, 1.23, 1.061, .03],
  [1.35, 1.097, .96, .129], [1.92, .806, .795, .27], [2.58, .594, .687, .57],
  [3.34, .511, .593, .93], [4.13, .477, .518, 1.22], [4.78, .59, .59, 1.402], [5.28, .45, .433, 1.38],
];

function herm(a: number, b: number, m0: number, m1: number, t: number): number {
  return M.herm(a, b, m0, m1, t);
}

export class Wyrm {
  private _staticReady = false;
  perf = { buildMs: 0, uploadMs: 0, totalMs: 0 };
  private readonly ground: Land;
  private readonly circles: V[][];
  private readonly pos = new Float32Array(150000 * 3);
  private readonly nrm = new Float32Array(150000 * 3);
  private readonly col = new Float32Array(150000 * 3);
  private readonly uv = new Float32Array(150000 * 2);
  private readonly matArr = new Float32Array(150000);
  // aux packs (x, y, ao, par) into one vec4: WebGPU allows at most 8 vertex buffers.
  private readonly auxArr = new Float32Array(150000 * 4);
  private readonly localArr = new Float32Array(150000 * 3);
  private readonly idx = new Uint32Array(610000);
  private nv = 0;
  private ni = 0;

  private a: Pose = new Pose();
  private t = 0; private rest = 0; private phase = 0; private beat = 0; private tuck = 0; private breath = 0;
  private readonly body: V[] = Array.from({ length: 111 }, () => V.Zero);
  private readonly widthArr = new Float32Array(111);
  private readonly heightArr = new Float32Array(111);
  private readonly axes: Axes[] = Array.from({ length: 111 }, () => Axes.fromAngles(0, 0, 0));
  private head: Axes = Axes.fromAngles(0, 0, 0);
  private skull: V = V.Zero;
  private readonly joints: WingJoint[] = [
    { ca: V.Zero, sa: V.Zero, folded: 0, draw: 0, tipLag: 0, compress: 0 },
    { ca: V.Zero, sa: V.Zero, folded: 0, draw: 0, tipLag: 0, compress: 0 },
    { ca: V.Zero, sa: V.Zero, folded: 0, draw: 0, tipLag: 0, compress: 0 },
  ];
  private readonly membranePts: V[] = Array.from({ length: 200 * 41 }, () => V.Zero);

  readonly geometry = new BufferGeometry();
  readonly mesh: Mesh;
  /** Baked rider (public/data/rider.bin) once setRider() has run; else the procedural rider is built. */
  riderMesh: Mesh | null = null;
  private riderData: RiderData | null = null;
  /** 0..1 fire-breath intensity: opens the jaw wide. */
  roar = 0;
  /** World-space mouth position and breath direction, refreshed by animate(). */
  mouth = V.Zero;
  mouthDir = new V(0, 0, 1);

  constructor(land: Land, material: any) {
    this.ground = land;
    this.circles = [];
    for (let i = 0; i < 45; i++) {
      if (i < 3) { this.circles[i] = []; continue; }
      const arr: V[] = [];
      for (let j = 0; j <= i; j++) {
        const phi = (M.Tau * j) / i;
        arr.push(new V(M.sin(phi), M.cos(phi), 0));
      }
      this.circles[i] = arr;
    }

    this.geometry.setAttribute("position", new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute("normal", new BufferAttribute(this.nrm, 3).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute("color", new BufferAttribute(this.col, 3).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute("uv", new BufferAttribute(this.uv, 2).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute("dmat", new BufferAttribute(this.matArr, 1).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute("daux", new BufferAttribute(this.auxArr, 4).setUsage(DynamicDrawUsage));
    this.geometry.setAttribute("dlocal", new BufferAttribute(this.localArr, 3).setUsage(DynamicDrawUsage));
    this.geometry.setIndex(new BufferAttribute(this.idx, 1).setUsage(DynamicDrawUsage));
    this.geometry.setDrawRange(0, 0);

    this.mesh = new Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
  }

  private getPos(i: number): V {
    return new V(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
  }

  private getLocalPos(i: number): V {
    return new V(this.localArr[i * 3], this.localArr[i * 3 + 1], this.localArr[i * 3 + 2]);
  }

  private H(x: number, y: number, z: number): V {
    return this.skull.add(this.head.local(x, y, z));
  }

  private add(p: V, n: V, color: V, mat: number, u: number, w: number, ao = 1, par = 0, x = 0, y = 0): void {
    const i = this.nv++;
    // Transform local dragon space to world space (original did this in vertex shader).
    const wp = this.a.p.add(this.a.axis.localV(p));
    const wn = this.a.axis.localV(n);
    this.pos[i * 3] = wp.x; this.pos[i * 3 + 1] = wp.y; this.pos[i * 3 + 2] = wp.z;
    this.nrm[i * 3] = wn.x; this.nrm[i * 3 + 1] = wn.y; this.nrm[i * 3 + 2] = wn.z;
    this.col[i * 3] = color.x; this.col[i * 3 + 1] = color.y; this.col[i * 3 + 2] = color.z;
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = w;
    this.matArr[i] = mat;
    this.auxArr[i * 4] = x; this.auxArr[i * 4 + 1] = y; this.auxArr[i * 4 + 2] = ao; this.auxArr[i * 4 + 3] = par;
    this.localArr[i * 3] = p.x; this.localArr[i * 3 + 1] = p.y; this.localArr[i * 3 + 2] = p.z;
  }

  private grid(first: number, cols: number, rows: number): void {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = first + y * (cols + 1) + x;
        this.idx[this.ni++] = i; this.idx[this.ni++] = i + cols + 1; this.idx[this.ni++] = i + 1;
        this.idx[this.ni++] = i + 1; this.idx[this.ni++] = i + cols + 1; this.idx[this.ni++] = i + cols + 2;
      }
    }
  }

  private static bezier(p: V, q: V, r: V, t: number): V { return V.lerp(V.lerp(p, q, t), V.lerp(q, r, t), t); }

  private ell(p: V, radii: V, frameOrCol: Axes | V, colOrMat: V | number, matOrN?: number, nOrRows?: number, rowsMaybe?: number): void {
    if (frameOrCol instanceof Axes) {
      this.ellAxes(p, radii, frameOrCol, colOrMat as V, matOrN as number, nOrRows ?? 14, rowsMaybe ?? 9);
    } else {
      this.ellAxes(p, radii, Axes.fromAngles(0, 0, 0), frameOrCol as V, colOrMat as number, matOrN ?? 14, nOrRows ?? 9);
    }
  }

  private ellAxes(p: V, radii: V, frame: Axes, col: V, mat: number, n = 14, rows = 9): void {
    const start = this.nv;
    const r = frame.r.scale(radii.x), up = frame.u.scale(radii.y), f = frame.f.scale(radii.z);
    for (let j = 0; j <= rows; j++) {
      const w = j / rows;
      const z = M.sin((w - 0.5) * M.Pi), radius = M.cos((w - 0.5) * M.Pi);
      for (let i = 0; i <= n; i++) {
        const cs = this.circles[n][i];
        const x = cs.x * radius, y = cs.y * radius;
        const normal = frame.r.scale(x / radii.x).add(frame.u.scale(y / radii.y)).add(frame.f.scale(z / radii.z)).unit;
        this.add(p.add(r.scale(x)).add(up.scale(y)).add(f.scale(z)), normal, col, mat, i / n, w, 0.84 + 0.16 * y);
      }
    }
    this.grid(start, n, rows);
  }

  private arc(p: V, q: V, r: V, baseRadius: number, middleRadius: number, tipRadius: number, col: V, end: V, mat: number, segments = 9, sides = 9, flat = 1): void {
    const start = this.nv;
    let side = V.Zero;
    for (let j = 0; j <= segments; j++) {
      const s = j / segments;
      const center = Wyrm.bezier(p, q, r, s);
      const along = V.lerp(q.sub(p), r.sub(q), s).unit;
      if (j === 0) side = (M.abs(along.y) > 0.85 ? V.X : V.Y).cross(along).unit;
      const up = along.cross(side).unit;
      side = up.cross(along);
      let rad = M.lerp(M.lerp(baseRadius, middleRadius, s), M.lerp(middleRadius, tipRadius, s), s);
      const taper = (baseRadius - tipRadius) / M.max(0.03, r.sub(p).len);
      if (mat === Horn) rad *= 1 + 0.042 * M.sin(s * 46) * (1 - s);
      const tint = V.lerp(col, end, s);
      for (let i = 0; i <= sides; i++) {
        const cs = this.circles[sides][i];
        const n = side.scale(cs.x).add(up.scale(cs.y * flat));
        if (mat === Scale) this.add(center.add(n.scale(rad)), n.add(along.scale(taper)).unit, tint, mat, i / sides, s, 0.74 + 0.26 * M.s(0, 0.45, s), 2, (baseRadius + tipRadius) * M.Pi, r.sub(p).len);
        else this.add(center.add(n.scale(rad)), n.add(along.scale(taper)).unit, tint, mat, i / sides, s, 0.74 + 0.26 * M.s(0, 0.45, s));
      }
    }
    this.grid(start, sides, segments);
  }

  private spike(p: V, q: V, r: V, thick: number, col: V, mat = Horn): void {
    this.arc(p, q, r, thick, thick * 0.52, 0.002, col, mat === Horn ? Ivory : Gild, mat, 7, 8, 0.91);
  }

  private limb(p: V, q: V, r0: number, r1: number, col: V, mat: number): void {
    this.arc(p, p.add(q).scale(0.5), q, r0, (r0 + r1) * 0.53, r1, col, col, mat, 4, 10);
  }

  private spline(i: number, f: number, k: number): number {
    const last = profile.length - 1;
    return herm(profile[i][k], profile[i + 1][k], 0.5 * (profile[i + 1][k] - profile[Math.max(0, i - 1)][k]), 0.5 * (profile[Math.min(i + 2, last)][k] - profile[i][k]), f);
  }

  private static resolve(error: number, radius: number): number {
    if (error < -radius) return 0;
    if (error > radius) return error;
    return M.sq(error + radius) / (0.004 + 4 * radius);
  }

  private spine(): void {
    const world = this.a.axis;
    const close = this.a.p.y - this.ground.floor(this.a.p) < 20;
    let seg = 0;
    for (let j = 0; j <= 110; j++) {
      const z = M.lerp(-11.62, 5.28, j / 110);
      while (seg < profile.length - 2 && z > profile[seg + 1][0]) seg++;
      const s = (z - profile[seg][0]) / (profile[seg + 1][0] - profile[seg][0]);
      const h = this.spline(seg, s, 3);
      const tail = M.s(-1, -11.5, z);
      const neck = M.s(1.5, 5, z);
      this.widthArr[j] = this.spline(seg, s, 1) * (1 + 0.014 * this.breath);
      this.heightArr[j] = this.spline(seg, s, 2) * (1 + 0.03 * this.breath);
      const drag = 1 - 0.53 * M.s(48, 98, this.a.speed);
      const swim = drag * (0.73 * M.sin(this.t * 2.34 + z * 0.529) + 0.247 * M.sin(this.t * 3.84 + z * 0.693 + 0.17));
      const slip = M.lerp(this.a.turn, this.a.tailTurn, tail);
      const trailAmt = 0.93 * this.a.bank + 1.94 * slip;
      let x = tail * (swim - trailAmt * (0.51 + 0.49 * tail)) + neck * (0.41 * this.a.bank + 0.81 * this.a.look + 0.083 * M.sin(this.t * 2.34));
      x = M.lerp(x, tail * (3.71 + M.sin(0.6 * z + this.t * 0.62) * 0.52) - neck * 1.02 * M.cos(this.t * 1.21), this.rest);
      let y = h + tail * (0.28 * swim + 0.42 * drag * M.sin(this.t * 1.74 + z * 0.526) + 0.416 * this.beat * M.sin(this.phase + z * 0.292) + 0.923 * this.a.nod - 0.24 * M.abs(this.a.bank)) + 0.152 * neck * M.sin(this.phase - 0.736) * this.beat;
      y += M.s(-0.73, 3.26, z) * (0.14 * this.beat * M.cos(this.phase - 0.48) + 0.114 * this.a.nod);
      y += tail * tail * 0.9 * this.a.flaring;
      y += neck * (0.17 * this.breath + 0.48 * this.rest - 0.39 * this.tuck - 0.45 * this.a.squat);
      y = M.lerp(y, -1.59 + 0.06 * M.sin(z * 2) - z * 0.045, this.rest * M.s(-2.2, -6.5, z));
      const center = new V(x, y, z + tail * this.rest * 0.94 + tail * x * x * 0.046 * (1 - this.rest));
      if (close && z < -2) {
        const game = this.a.p.add(world.localV(center));
        const diff = this.ground.floor(game) + this.heightArr[j] + 0.07 - game.y;
        this.body[j] = new V(center.x, center.y + M.min(4.3, Wyrm.resolve(diff, 0.41) / M.max(0.45, world.u.y)) * M.s(-2, -4.85, z), center.z);
      } else {
        this.body[j] = center;
      }
    }
    const start = this.nv;
    const sides = 38;
    for (let j = 0; j <= 110; j++) {
      const lo = Math.max(0, j - 1), hi = Math.min(110, j + 1);
      const ax = Axes.fromBasis(this.body[hi].sub(this.body[lo]), V.Y);
      this.axes[j] = ax;
      const slope = (this.widthArr[lo] - this.widthArr[hi]) / this.body[hi].sub(this.body[lo]).len;
      for (let i = 0; i <= sides; i++) {
        const cs = this.circles[sides][i];
        const arch = 1 + 0.069 * M.s(0.56, 1, cs.y);
        const n = ax.r.scale(cs.x).add(ax.u.scale(cs.y));
        const pt = this.body[j].add(ax.r.scale(this.widthArr[j] * cs.x)).add(ax.u.scale(this.heightArr[j] * cs.y * arch));
        let tint = V.lerp(HideBlue, Blue, 0.18 + 0.5 * cs.y + 0.15 * M.cos(0.78 * j));
        tint = V.lerp(tint, Bone, M.s(-0.52, -0.94, cs.y));
        tint = V.lerp(tint, Jade, 0.49 * M.s(0.06, -0.15, cs.y) * M.s(-0.55, -0.26, cs.y));
        this.add(pt, n.add(ax.f.scale(slope)).unit, tint, Scale, (i * 1) / sides, j * 0.15364, 0.87 + 0.1 * cs.y, 1, this.widthArr[j], cs.y);
      }
    }
    this.grid(start, sides, 110);

    for (let j = 6; j < 109; j += 2) {
      const ax = this.axes[j];
      const r = this.widthArr[j], h = this.heightArr[j];
      const factor = M.s(0, 43, j);
      for (let side = -1; side <= 1; side += 2) {
        for (let k = 0; k < 2; k++) {
          const phi = (0.55 + k * 0.61) * side;
          const dir = ax.r.scale(M.sin(phi)).add(ax.u.scale(M.cos(phi)));
          const center = this.body[j].add(dir.scale(M.lerp(h, r, k === 0 ? 0.28 : 0.88) * 0.963));
          const colr = k === 0 ? Blue : HideBlue;
          const tilt = Axes.fromBasis(ax.f.sub(dir.scale(0.215)), dir);
          this.ellAxes(center, new V(r * (0.255 + 0.057 * k), r * 0.119, 0.117 + 0.181 * factor), tilt, colr, Scute, 8, 5);
        }
      }
      if ((j < 66 || j > 87) && j > 14) {
        let size = (0.127 + M.s(18, 61, j) * 0.411) * (0.81 + 0.21 * M.sin(j * 4));
        if (j > 88) size *= 1.29;
        const root = this.body[j].add(ax.u.scale(h * 0.98));
        this.arc(root, root.add(ax.u.scale(size * 0.81)).sub(ax.f.scale(0.092)), root.add(ax.u.scale(size)).sub(ax.f.scale(size * 0.96 + 0.09)), size * 0.245, size * 0.19, 0.006, Dark, j % 6 === 0 ? Ivory : Gild, Scute, 6, 7, 1.48);
      }
    }

    for (let s = -1; s <= 1; s += 2) {
      const first = this.nv;
      for (let j = 0; j <= 19; j++) {
        const u = j / 19;
        const b = j;
        const wv = (0.937 + 0.28 * M.abs(this.a.bank) + 0.327 * this.a.flaring - 0.29 * this.tuck) * Math.pow(M.max(0, M.sin(u * M.Pi)), 0.601) * (0.86 + 0.141 * M.sin(u * M.Pi * 5.16));
        const edge = this.body[b].add(this.axes[b].r.scale(s * (this.widthArr[b] + wv))).add(this.axes[b].u.scale(wv * 0.56)).sub(this.axes[b].f.scale(wv * 1.86));
        for (let k = 0; k <= 5; k++) {
          const vv = k * 0.2;
          const p = V.lerp(this.body[b], edge, vv).add(this.axes[b].u.scale(0.093 * M.sin(vv * M.Pi) + vv * vv * wv * (0.183 * M.sin(3.29 * this.t + u * 4 + s) + s * this.a.turn * 0.32)));
          this.add(p, this.axes[b].u, V.lerp(Blue, Gild, M.s(0.46, 1, vv)), Flight, u, vv, 1, 0);
        }
      }
      this.grid(first, 5, 19);
      for (let j = 1; j <= 5; j++) {
        const q = this.getLocalPos(first + 6 * (j * 3) + 5);
        this.arc(this.body[7 + j * 2], V.lerp(this.body[7 + j * 2], q, 0.456).up(0.14), q, 0.029, 0.024, 0.003, Dark, Gild, Scute, 5, 5);
      }
    }
    this.skull = this.body[108];
    this.head = Axes.fromAngles(
      M.lerp(0.158 * this.a.bank + 0.299 * this.a.look + 0.053 * M.sin(this.t * 1.72), -0.432 * M.cos(1.12 * this.t), this.rest),
      -0.028 + this.rest * 0.056 + 0.043 * this.breath + 0.079 * this.a.nod - this.a.pitch * 0.086,
      -this.a.bank * 0.72,
    );
  }

  private static bulge(x: number, power: number): number {
    return (x < 0 ? -1 : 1) * Math.pow(M.abs(x), power);
  }
  private static form(k: number, u: number, col: number): number {
    const last = cheeks.length - 1;
    const l = cheeks[k][col], r = cheeks[k + 1][col];
    return herm(l, r, 0.5 * (r - cheeks[Math.max(0, k - 1)][col]), 0.5 * (cheeks[Math.min(last, k + 2)][col] - l), u);
  }

  private mask(jaw: boolean): void {
    const first = this.nv;
    const count = 36, steps = 52;
    const open = 0.037 + 0.084 * M.s(0, 1, this.rest) * (0.5 + 0.5 * this.breath) + 0.071 * this.beat * M.s(-0.33, 0.82, M.cos(this.phase)) + 0.3 * this.roar;
    for (let j = 0; j <= steps; j++) {
      const k = Math.min(12, (j / 4) | 0);
      const f = j * 0.25 - k;
      const z = Wyrm.form(k, f, 0);
      let width = Wyrm.form(k, f, 1);
      let top = Wyrm.form(k, f, 2);
      let bottom = Wyrm.form(k, f, 3);
      const slit = M.s(0.16, 1.78, z);
      if (jaw) { top = bottom - 0.009; bottom = Wyrm.form(k, f, 4); width *= 0.953; }
      const h = (top + bottom) * 0.5 - (jaw ? slit * open : 0);
      const radius = (top - bottom) * 0.5;
      const cheek = M.s(0.99, 0.31, z);
      const edge = M.s(1.31, 1.98, z);
      for (let i = 0; i <= count; i++) {
        const cs = this.circles[count][i];
        const x = cs.x, yy = cs.y;
        const wide = Wyrm.bulge(x, 0.821) * width * (1 + (jaw ? 1 : -1) * 0.112 * yy);
        const lift = Wyrm.bulge(yy, jaw ? 0.612 : 0.714) * radius + cheek * 0.074 * M.s(0.6, 1, yy) * (jaw ? 0 : 1);
        const normal = this.head.local((x * radius) / M.max(0.012, width), yy, edge * 0.41).unit;
        const p = this.H(wide, h + lift, z - (jaw ? 0.066 * slit : 0));
        let tint = jaw ? V.lerp(Bone, Dark, M.s(0.26, 0.91, yy)) : V.lerp(Blue, Dark, M.s(0.06, -0.63, yy));
        if (!jaw) tint = V.lerp(tint, Jade, 0.54 * M.s(0.66, 0.966, Math.abs(x)) * cheek);
        if (!jaw) tint = V.lerp(tint, HideBlue, 0.76 * M.s(0.7, 1.86, z));
        const shade = 0.87 + 0.109 * yy - 0.15 * M.s(0.15, -0.482, yy);
        this.add(p, normal, tint, jaw ? Horn : Scale, i / count, j * 0.065, shade, 3);
      }
    }
    for (let j = 0; j <= steps; j++) {
      for (let i = 0; i <= count; i++) {
        const k = first + j * (count + 1) + i;
        const dx = this.getPos(k + (i < count ? 1 : 1 - count)).sub(this.getPos(k - (i > 0 ? 1 : count - 1)));
        const dz = this.getPos(k + (j < steps ? count + 1 : 0)).sub(this.getPos(k - (j > 0 ? count + 1 : 0)));
        let n = dx.cross(dz).unit;
        const cur = new V(this.nrm[k * 3], this.nrm[k * 3 + 1], this.nrm[k * 3 + 2]);
        if (n.dot(cur) < 0) n = n.neg();
        const blended = cur.scale(0.21).add(n.scale(0.79)).unit;
        this.nrm[k * 3] = blended.x; this.nrm[k * 3 + 1] = blended.y; this.nrm[k * 3 + 2] = blended.z;
      }
    }
    this.grid(first, count, steps);
    if (jaw) return;
    const seam = this.nv;
    for (let j = 0; j <= steps; j++) {
      const k = Math.min(12, (j / 4) | 0);
      const f = j * 0.25 - k;
      const z = Wyrm.form(k, f, 0), w = Wyrm.form(k, f, 1), h = Wyrm.form(k, f, 3);
      const gape = M.s(0.16, 1.78, z) * open;
      for (let i = 0; i <= 20; i++) {
        const cs = this.circles[20][i];
        this.add(this.H(cs.x * w * 0.817, h - 0.5 * gape + cs.y * (0.071 + 0.66 * gape), z - 0.032), this.head.local(cs.x, cs.y, 0), Black, Hide, i / 20, j * 0.125, 0.421);
      }
    }
    this.grid(seam, 20, steps);
  }

  private gaze(side: number): void {
    const s = side;
    const outward = this.head.local(s * 0.857, 0.041, 0.515).unit;
    const orbit = Axes.fromBasis(outward, this.head.u.add(this.head.f.scale(0.11)));
    const pupil = this.H(s * 0.681, 0.192, 0.535);
    let moment = this.t - 1.815;
    moment -= 5.921 * Math.round(moment / 5.921);
    const blink = M.bell(moment / 0.072);
    const height = 0.102 * (1 - 0.971 * blink);
    this.ellAxes(pupil, new V(0.227, 0.152, 0.061), orbit, Dark, Scute, 20, 9);
    this.ellAxes(pupil.add(outward.scale(0.042)), new V(0.173, height, 0.049), orbit, V.hex(0xd47c17), Eye, 24, 11);
    this.ellAxes(pupil.add(outward.scale(0.089)), new V(0.033, height * 0.84, 0.014), orbit, Black, Hide, 12, 8);
    if (blink < 0.91) this.ell(pupil.add(outward.scale(0.092)).add(this.head.u.scale(height * 0.348)).add(this.head.f.scale(0.021)), new V(0.018, 0.018, 0.018), Ivory, Eye, 7, 5);
    const inside = this.H(0.539 * s, 0.197, 0.79), outside = this.H(0.829 * s, 0.27, 0.266);
    this.arc(inside, pupil.add(outward.scale(0.163)).add(this.head.u.scale(height * 1.78)), outside, 0.03, 0.078, 0.057, HideBlue, Dark, Scute, 12, 7);
    this.arc(inside, pupil.add(outward.scale(0.113)).sub(this.head.u.scale(height * 2.47)), outside, 0.024, 0.058, 0.031, Bone, Gild, Horn, 13, 7);
    this.arc(this.H(s * 0.301, 0.295, 0.865), this.H(s * 0.674, 0.468, 0.614), this.H(s * 0.97, 0.539, -0.18), 0.098, 0.164, 0.023, Bone, Gild, Horn, 15, 9, 0.73);
    const tip = this.H(s * 0.305, 0.189, 1.667);
    const rim = Axes.fromBasis(this.head.local(0.546 * s, 0.768, 0.436), this.head.f);
    this.ellAxes(tip, new V(0.126, 0.163, 0.071), rim, Blue, Scute, 13, 7);
    this.ellAxes(tip.add(rim.f.scale(0.055)), new V(0.074, 0.103, 0.025), rim, Black, Hide, 12, 7);
    for (let j = 0; j < 6; j++) {
      const z = 0.71 + j * 0.169;
      const x = M.lerp(0.64, 0.457, M.s(0.71, 1.13, z));
      const ridge = this.H(s * x, -0.092, z);
      this.arc(ridge, ridge.add(this.head.local(s * 0.125, 0.054, -0.127)), ridge.add(this.head.local(s * 0.194, 0.167, -0.272)), 0.066, 0.071, 0.002, Blue, j < 3 ? Gild : Aqua, Scute, 7, 6);
    }
  }

  private face(): void {
    this.mask(false); this.mask(true);
    for (let side = -1; side <= 1; side += 2) {
      const s = side;
      this.gaze(side);
      this.spike(this.H(s * 0.52, -0.145, 0.38), this.H(0.89 * s, -0.093, 0.082), this.H(1.07 * s, 0.18, -0.792), 0.207, Blue, Scute);
      for (let j = 0; j < 4; j++) {
        this.spike(this.H(s * 0.481, 0.17 - j * 0.106, -0.21), this.H(0.86 * s, 0.29 - 0.14 * j, -0.58), this.H((1.21 - 0.12 * j) * s, 0.62 - j * 0.23, -1.28 - j * 0.136), 0.18, Dark, Scute);
      }
      const horn = this.H(s * 0.45, 0.44, -0.071), bend = this.H(s * 1.56, 0.586, -0.838), tip = this.H(s * 1.58, 2.047, -2.28);
      this.arc(horn, bend, tip, 0.221, 0.147, 0.005, Bone, Ivory, Horn, 25, 12);
      let fork = Wyrm.bezier(horn, bend, tip, 0.48);
      this.spike(fork, this.H(1.39 * s, 1.38, -0.914), this.H(1.27 * s, 1.91, -1.21), 0.124, Bone);
      fork = Wyrm.bezier(horn, bend, tip, 0.688);
      this.spike(fork, this.H(1.92 * s, 1.155, -1.3), this.H(2.244 * s, 1.298, -1.931), 0.101, Bone);
      this.limb(Wyrm.bezier(horn, bend, tip, 0.12), Wyrm.bezier(horn, bend, tip, 0.177), 0.212, 0.201, Gild, Bronze);
      this.spike(this.H(s * 0.38, 0.022, 1.27), this.H(s * 1.28, -0.254, 1.602), this.H(1.28 * s, -0.842, -0.12), 0.046, Bone);
      this.arc(this.H(s * 0.41, -0.028, 0.849), this.H(s * 1.64, -0.312, 1.273), this.H(s * 1.39, -0.596 + 0.18 * this.breath, -0.763), 0.068, 0.042, 0.024, Amber, Ivory, Horn, 10, 6);
      this.arc(this.H(s * 1.39, -0.596 + 0.18 * this.breath, -0.763), this.H(s * 0.846, -0.966, -2.43), this.H(s * (1.69 + 0.23 * M.sin(4.67 * this.t)), -0.66 + 0.28 * M.cos(4.112 * this.t), -3.14), 0.026, 0.019, 0.002, Ivory, Gild, Horn, 15, 6);
      for (let j = 0; j < 6; j++) {
        const taper = j / 6;
        const start = this.H(0.533 * s, 0.358 - 0.122 * j, -0.01);
        this.arc(start, this.H(0.93 * s, 0.406 - 0.177 * j, -0.64), this.H(s * (1.298 + 0.21 * M.cos(j)), 0.942 - 0.301 * j, -1.78 + 0.311 * taper), 0.152, 0.204, 0.002, HideBlue, j % 2 === 0 ? Gild : Amber, Flight, 9, 7, 0.514);
      }
    }
    this.spike(this.H(0, 0.467, 0.18), this.H(0, 0.947, -0.026), this.H(0, 1.124, -0.62), 0.184, Gild);
  }

  private regalia(): void {
    for (let s = -1; s <= 1; s += 2) {
      for (let row = 0; row < 3; row++) {
        const first = this.nv;
        const anchor = this.H(s * (0.49 + 0.085 * row), 0.409 - 0.219 * row, -0.368);
        for (let i = 0; i <= 26; i++) {
          const u = i / 26;
          const curl = this.t * (2.66 + row * 0.207) - u * 5.47 + s * 0.62;
          const extension = 0.86 + 0.14 * this.a.wind;
          const side = 0.35 * M.sin(2.7 * u) + u * (1.103 + 0.228 * row + 0.25 * M.sin(curl));
          const swept = u * (4.071 - 0.57 * row) * extension;
          const pos = anchor.add(new V(s * side - u * u * this.a.turn * 0.75, u * (0.913 - 0.66 * row + 0.402 * M.cos(curl + row * 0.5) - 0.31 * this.rest), -swept));
          const dir = new V(s * 0.65, 1 + 0.32 * M.sin(curl * 1.62), 0.1).unit;
          const width = (0.157 - row * 0.016) * (1 - u) * (0.89 + 0.35 * M.sin(3.14 * u)) + 0.004;
          for (let j = -1; j <= 1; j++) {
            const x = pos.add(dir.scale(width * j)).add(V.X.scale(s * 0.049 * (1 - M.abs(j))));
            const norm = new V(s * 0.69, -0.43 + 0.35 * j, 0.13).unit;
            this.add(x, norm, Jade, 30, (j + 1) * 0.5, u, 0.94, row);
          }
        }
        this.grid(first, 2, 26);
      }
      for (let j = 0; j < 11; j++) {
        const b = 88 + j * 2;
        const start = this.body[b].add(this.axes[b].local(s * this.widthArr[b] * 0.74, this.heightArr[b] * 0.556, 0.01));
        const tip = start.add(new V(s * (0.71 + 0.124 * M.cos(this.t * 2.36 + j * 0.47)), 0.22 + (0.49 * j) / 11, -1.023 + 0.07 * M.sin(j)));
        this.arc(start, V.lerp(start, tip, 0.46).up(0.218), tip, 0.121, 0.143, 0.009, Blue, j % 3 === 0 ? Gild : Aqua, Scute, 5, 6, 0.545);
      }
      for (let j = 10; j < 66; j += 3) {
        const frame = this.axes[j];
        const scale = M.s(4, 37, j);
        const p = this.body[j].add(frame.local(s * this.widthArr[j] * 0.945, this.heightArr[j] * 0.281, 0));
        const tip = p.add(frame.local(s * (0.27 + 0.071 * M.sin(j)) * (0.54 + 0.64 * scale), 0.041, -0.41 - 0.378 * scale));
        this.arc(p, V.lerp(p, tip, 0.48).up(0.11), tip, 0.047 + 0.098 * scale, 0.147 * scale, 0.004, Dark, j % 2 === 0 ? Gild : Jade, Scute, 6, 7, 0.647);
      }
      for (let row = 0; row < 3; row++) {
        const first = this.nv;
        for (let j = 0; j <= 11; j++) {
          const b = 4 + row * 6 + j;
          const q = j / 11, r = Math.pow(M.max(0, M.sin(q * M.Pi)), 0.717);
          const root = this.body[b].add(this.axes[b].r.scale(this.widthArr[b] * s * 0.85));
          const tip = root.add(this.axes[b].local(s * (0.94 - 0.158 * row) * r, (0.34 + M.sin(this.t * 4.36 + j * 0.174 + row) * 0.136) * r, -(1.8 - 0.17 * row) * r));
          for (let i = 0; i <= 4; i++) {
            const f = i * 0.25;
            this.add(V.lerp(root, tip, f).up(0.077 * r * M.sin(f * M.Pi)), this.axes[b].u, Blue, 29, q, f, 0.93);
          }
        }
        this.grid(first, 4, 11);
      }
    }
  }

  private feet(sign: number, rear: boolean): void {
    const s = sign, z = rear ? -1.66 : 1.67;
    const stand = M.max(this.rest * (1 - 0.19 * this.a.squat), this.a.flaring * 0.95);
    const hip = new V((rear ? 0.78 : 0.646) * s, -0.131, z);
    let knee = V.lerp(new V((rear ? 1.135 : 0.94) * s, -0.69, z - 0.77), new V(s * 1.22, -0.79, z + (rear ? 0.52 : -0.31)), stand);
    let ankle = V.lerp(new V(0.73 * s, -0.844, z - 1.89), new V(s * (rear ? 1.406 : 0.973), -1.696, z + (rear ? -0.811 : 0.36)), stand);
    const hang = (1 - stand) * (rear ? 1 : 0.72);
    ankle = ankle.add(new V(0.041 * s * (1 - this.a.fold), 0.234 * this.tuck + 0.117 * this.beat * M.sin(this.phase - (rear ? 1.67 : 0.78)) - 0.088 * s * this.a.bank, 0.173 * this.a.load - 0.248 * this.tuck).scale(hang));
    knee = knee.add(ankle.sub(hip).scale(0.046 * hang * M.sin(this.phase - 0.28) * this.beat));
    const b = rear ? 0.576 : 0.419;
    this.ell(hip, new V(b, b * 0.861, b * 1.31), HideBlue, Scale, 12, 9);
    this.arc(hip, hip.add(knee).scale(0.5).add(V.X.scale(s * 0.093)), knee, b * 0.86, b, b * 0.5, Blue, Dark, Scale, 8, 12);
    this.ell(knee, new V(b * 0.57, b * 0.55, b * 0.68), Dark, Scute);
    this.arc(knee, knee.add(ankle).scale(0.5), ankle, b * 0.55, b * 0.491, 0.169, HideBlue, Dark, Scale, 9, 10);
    this.spike(knee, knee.add(new V(0.09 * s, 0.072, -0.28)), knee.add(new V(0.145 * s, 0.139, -0.58)), 0.081, Bone);
    this.ell(ankle, new V(0.213, 0.148, 0.301), HideBlue, Scale);
    for (let k = -1; k <= 1; k++) {
      const toe = ankle.add(new V(k * 0.135, 0, 0));
      const talon = toe.add(new V(k * 0.124, -0.04, M.lerp(-0.49, 0.35, stand)));
      this.limb(toe, talon, 0.092, 0.057, Dark, Scute);
      this.spike(talon, talon.add(new V(k * 0.06, 0.027, M.lerp(-0.14, 0.13, stand))), talon.add(new V(k * 0.07, -0.151, M.lerp(-0.2, 0.212, stand))), 0.066, Ivory);
    }
  }

  private setWing(s: number, correction: number): void {
    const flare = this.a.spread;
    const gust = 0.039 * M.sin(this.t * 2.13 + 0.337 * s) + 0.024 * M.sin(this.t * 3.452 + 0.68 * s);
    const air = M.s(31, 93, this.a.speed);
    const draw = s < 0 ? this.a.foldL : this.a.foldR;
    const angle = this.phase + 0.231 * M.sin(this.phase - M.Pi) + 0.043 * s * this.a.turn;
    const recovery = M.s(-0.44, 0.88, M.cos(angle - 0.39)) * this.beat;
    const baseAngle = 0.137 + gust - 0.08 * this.tuck + 0.134 * this.a.load + 0.085 * air;
    let elbow = baseAngle + this.beat * 0.837 * M.sin(angle - 0.094) + s * this.a.bank * 0.133;
    let wrist = -0.087 + gust * 1.3 + this.beat * 0.98 * M.sin(angle - 0.556) - 0.21 * this.tuck + 0.087 * this.a.load + s * this.a.turn * 0.128;
    let finger = -0.152 + 0.069 * M.sin(1.74 * this.t - 0.78 + s * 0.286) + this.beat * (1.093 - 0.123 * air) * M.sin(angle - 1.168) + 0.198 * this.tuck + 0.115 * this.a.load;
    wrist += recovery * 0.089 + draw * 0.338;
    finger += s * (this.a.bank * 0.091 - 0.084 * this.a.turn) - 0.251 * recovery + draw * 0.394;
    const folded = this.rest * (1 - 0.81 * flare);
    elbow = M.lerp(elbow, 0.35 + 0.04 * this.breath, folded);
    wrist = M.lerp(wrist, 0.74 + 0.042 * this.breath, folded);
    finger = M.lerp(finger, -0.71 + 0.066 * this.breath, folded);
    elbow += correction * 0.84;
    wrist += correction;
    finger += correction * 1.106;
    this.joints[1 + s] = {
      ca: new V(M.cos(elbow), M.cos(wrist), M.cos(finger)),
      sa: new V(M.sin(elbow), M.sin(wrist), M.sin(finger)),
      folded, draw, tipLag: recovery, compress: 0,
    };
  }

  private fitWing(s: number, frame: Axes, close: boolean): void {
    this.setWing(s, 0);
    if (!close) return;
    let delta = 0;
    for (let step = 0; step < 4; step++) {
      let adjust = 0;
      for (let j = 1; j <= 6; j++) {
        for (let k = 0; k <= 2; k++) {
          if (k === 0 && j > 2) continue;
          const digit = this.digit(j, k * 0.5, s);
          const p = this.a.p.add(frame.localV(digit));
          const diff = this.ground.floor(p) + 0.78 - p.y;
          const radius = step === 0 ? 0.63 : 0.12;
          if (diff <= -radius) continue;
          const lever = M.max(2, (M.abs(digit.x) - 0.68) * frame.u.y - s * frame.r.y * digit.y);
          const arc = Wyrm.resolve(diff, radius) / lever;
          adjust = M.max(adjust, arc);
        }
      }
      if (adjust < 0.0001) return;
      delta = M.min(1.47, delta + adjust * 0.92);
      this.setWing(s, delta);
    }
    for (let k = 0; k < 6; k++) {
      let closeBy = 0;
      for (let j = 1; j <= 6; j++) for (let b = 0; b <= 2; b++) {
        const p = this.a.p.add(frame.localV(this.digit(j, b * 0.5, s)));
        closeBy = M.max(closeBy, this.ground.floor(p) + 0.42 - p.y);
      }
      if (closeBy <= 0.001) break;
      const joint = this.joints[1 + s];
      joint.compress = M.min(0.93, joint.compress + 0.084 + 0.065 * closeBy);
    }
  }

  private fold(p: V, q: number, s: number): V {
    const x = p.x, z0 = p.z;
    let y = p.y;
    const joint = this.joints[s + 1];
    const folded = joint.folded;
    const A = M.limit(x - 0.78, 0, 3.04), B = M.limit(x - 3.82, 0, 3.33), C = M.max(0, x - 7.15);
    const span = this.nSpan(x);
    const outX = 0.78 + A * joint.ca.x + B * joint.ca.y + C * joint.ca.z;
    y += A * joint.sa.x + B * joint.sa.y + C * joint.sa.z;
    y += q * (0.37 * M.sin(this.t * 2.48 - 1.2 * x * 0.24) - 0.39) + this.beat * 0.73 * M.cos(this.phase - x * 0.138) * q;
    const tension = this.beat * M.cos(this.phase - 0.37 - x * 0.088);
    y += M.sin(q * M.Pi) * (0.47 + 0.16 * this.a.load - 0.151 * tension) * (1 - 0.44 * span) + span * span * (0.34 + 0.19 * this.a.wind);
    y += q * span * (s * this.a.turn * 0.347 + this.a.load * 0.387 - 0.118 * M.sin(this.t * 4.72 - span * 4.2));
    y += M.sin(x * 1.42 - this.t * 6.17 + q * 3) * q * q * 0.072;
    let sweep = M.min(1.453, folded * 0.91 + this.tuck * 1.31 + 0.33 * joint.tipLag * span + joint.draw * 1.22);
    sweep += M.max(0, s * this.a.turn) * 0.207 * (1 - folded);
    const open = M.s(0.5, 8, x);
    const bend = sweep * open;
    let newX = 0.78 + (outX - 0.78) * M.cos(bend) + M.min(0, z0) * M.sin(0.34 * bend) * 0.52 * open;
    let z = z0 - M.sin(bend) * (outX - 0.78) * 0.915;
    newX = M.lerp(newX, 0.78 + M.min(x, 3.82) * 0.438 + M.max(x - 3.82, 0) * 0.15, folded * 0.69);
    y = M.lerp(y, y * 0.66 + 0.463 * open, folded);
    z -= folded * open * 0.74;
    y -= this.tuck * M.s(3, 9, x) * 1.211;
    let result = new V(s * newX, y, z);
    if (joint.compress > 0.0001) {
      const k = joint.compress;
      result = V.lerp(result, new V(s * 0.914, 0.863, 0.936), k);
      result = new V(result.x, result.y + span * 0.61 * k, result.z);
    }
    return result;
  }

  private nSpan(x: number): number { return M.sat((x - 0.78) / 12.77); }

  private digit(u: number, q: number, s: number): V {
    const w = M.limit(u, 0, 6);
    const k = Math.min(5, Math.floor(w));
    const f = w - k;
    const front = V.lerp(lead[k], lead[k + 1], f);
    const rear = V.lerp(trail[k], trail[k + 1], f);
    const arch = M.sin(f * M.Pi);
    const rear2 = this.ruffle(rear, k, f, arch);
    const p = V.lerp(front, rear2, q);
    const p2 = new V(
      p.x + 0.22 * M.sin(q * M.Pi) * M.s(1, 5, u),
      p.y + arch * M.sin(q * M.Pi * 0.81) * (0.297 - 0.085 * M.s(1, 4, w)) * (1 + this.beat * 0.47 * M.cos(this.phase)),
      p.z + M.sin(M.Pi * q) * (0.175 + 0.45 * M.s(3, 6, u)),
    );
    return this.fold(p2, q, s);
  }

  private ruffle(edge: V, k: number, f: number, arc: number): V {
    const offset = arc * (0.695 + 0.065 * k) + 0.078 * M.sin(f * 25.132) * arc + 0.052 * M.sin(f * 51.4) * arc;
    return new V(
      edge.x - offset * (0.14 + 0.146 * k),
      edge.y + 0.31 * arc + 0.06 * M.sin(f * 16 - this.t * 6.67) * arc,
      edge.z + offset * (k === 5 ? 0.42 : 1),
    );
  }

  private pinions(s: number): void {
    for (let j = 0; j < 21; j++) {
      const u = 0.154 + j * 0.083;
      const root = this.digit(u, 0.032, s);
      let tip = this.digit(u + 0.134, 0.183 + 0.06 * M.sin(j * 0.31), s);
      const h = 0.156 + 0.143 * M.s(1.78, 0.293, u);
      const root2 = root.up(h);
      tip = new V(tip.x, tip.y + 0.045, tip.z);
      const curve = V.lerp(root2, tip, 0.375).up(0.167 + 0.063 * M.cos(this.t * 2.45 - 0.137 * j));
      this.arc(root2, curve, tip, 0.138, 0.23, 0.011, j % 2 === 1 ? Blue : HideBlue, j % 5 === 0 ? Ivory : Aqua, Scute, 6, 7, 0.486);
    }
    for (let k = 1; k < 6; k++) {
      const baseTip = this.digit(k, 1, s), last = this.digit(k, 0.94, s);
      const sweep = baseTip.sub(last).unit;
      const len = 0.334 + 0.411 * M.sin((k * M.Pi) / 6);
      const tip = baseTip.add(sweep.scale(len)).add(V.Y.scale(0.143 + 0.133 * M.sin(this.t * 5.07 - k * 0.41)));
      this.arc(last, baseTip.add(sweep.scale(0.25)), tip, 0.051, 0.049, 0.002, Dark, Ivory, 23, 7, 7);
    }
  }

  private wing(s: number): void {
    const nr = 32, nc = 6 * 24;
    const first = this.nv;
    for (let j = 0; j <= nr; j++) for (let i = 0; i <= nc; i++) {
      const q = j / nr, u = i / 24;
      this.membranePts[i + j * (nc + 1)] = this.digit(u, q, s);
    }
    for (let j = 0; j <= nr; j++) for (let i = 0; i <= nc; i++) {
      const k = i + j * (nc + 1);
      const q = j / nr, u = i / 24;
      const p = this.membranePts[k];
      const dx = this.membranePts[k + (i < nc ? 1 : 0)].sub(this.membranePts[k - (i > 0 ? 1 : 0)]);
      const dz = this.membranePts[k + (j < nr ? nc + 1 : 0)].sub(this.membranePts[k - (j > 0 ? nc + 1 : 0)]);
      let normal = dx.cross(dz).scale(s);
      normal = normal.len2 < 1e-9 ? V.Y : normal.unit;
      const chord = M.sat((u + q * 0.162) / 6);
      const root = M.s(0.16, 1.38, u);
      this.add(p, normal, Blue, Web, u, q, 0.66 + 0.34 * root, chord, this.tuck, s);
    }
    this.grid(first, nc, nr);

    const shoulder = this.digit(0, 0, s), elbow = this.digit(1, 0, s), wrist = this.digit(2, 0, s);
    this.ell(shoulder, new V(0.611, 0.514, 0.842), HideBlue, Scale, 18, 12);
    for (let k = 0; k <= 1; k++) {
      for (let j = 0; j < 8; j++) {
        const f = j / 8, g = (j + 1) / 8;
        const b = k === 0 ? 0.511 : 0.269, e = k === 0 ? 0.239 : 0.178;
        const l = this.digit(k + f, 0, s), r = this.digit(k + g, 0, s);
        const size = M.lerp(b, e, f) + 0.073 * M.sin(M.Pi * f);
        this.arc(l, V.lerp(l, r, 0.5), r, size, size, M.lerp(b, e, g) + 0.073 * M.sin(M.Pi * g), Blue, HideBlue, Scale, 2, 12, 0.839);
        const rear = l.add(new V(0.121 * s, 0.043, -0.746 * (1 - 0.35 * k)));
        this.spike(l.up(size * 0.63), V.lerp(l, rear, 0.53).up(size * 0.93), rear.up(size * 0.55), size * 0.454, Blue, Scute);
      }
    }
    this.ell(elbow, new V(0.281, 0.284, 0.323), Dark, Scute);
    const thumb = wrist.add(new V(0.127 * s, 0.18, 0.383));
    this.ell(wrist, new V(0.287, 0.23, 0.351), Axes.fromAngles(0, -0.467, 0), HideBlue, Scale, 18, 13);
    this.arc(wrist, thumb, thumb.add(new V(0.223 * s, 0.079, 0.063)), 0.237, 0.222, 0.082, Blue, Dark, Scute, 9, 11);
    this.spike(thumb, thumb.add(new V(0.14 * s, 0.54, 0.547)), thumb.add(new V(0.554 * s, 0.767, 0.619)), 0.145, Bone);
    for (let k = -1; k <= 1; k++) {
      const p = wrist.add(new V(s * 0.12 * k, 0.194, 0.161));
      const q = this.digit(k + 4, 0.168, s);
      this.arc(p, V.lerp(p, q, 0.42).up(0.199), q.up(0.028), 0.101, 0.091, 0.006, Dark, Gild, Scute, 8, 8);
    }
    for (let j = 0; j < 7; j++) {
      const u = 0.08 + j * 0.135;
      const root = this.digit(1 + u, 0, s).up(0.14);
      const tip = root.add(new V(s * 0.36, 0.173, -0.543));
      this.arc(root, V.lerp(root, tip, 0.49).up(0.15), tip, 0.138, 0.103, 0.004, Blue, j % 3 === 0 ? Bone : Jade, Scute, 6, 7);
    }
    this.spike(elbow, elbow.add(new V(0.137 * s, 0.353, 0.347)), elbow.add(new V(0.26 * s, 0.43, 0.653)), 0.125, Gild);
    for (let i = 1; i <= 6; i++) {
      const start2 = this.nv;
      for (let j = 0; j <= nr; j++) {
        const q = j / nr;
        const c = this.digit(i, q, s);
        const ax = Axes.fromBasis(this.digit(i, q + 0.002, s).sub(this.digit(i, q - 0.002, s)), V.Y);
        const r = (i === 6 ? 0.195 : i === 1 ? 0.14 : 0.123) * (1 - 0.888 * q);
        const colr = V.lerp(i === 6 ? Blue : Dark, i === 6 ? Gild : Bone, M.s(0.46, 1, q));
        for (let k = 0; k <= 10; k++) {
          const circle = this.circles[10][k];
          const n = ax.r.scale(circle.x).add(ax.u.scale(circle.y));
          this.add(c.add(n.scale(r)), n, colr, Scute, k * 0.1, q, 0.93);
        }
      }
      this.grid(start2, 10, nr);
      const tip = this.digit(i, 1, s), last = this.digit(i, 0.94, s);
      this.spike(tip, tip.add(tip.sub(last).scale(0.57)), tip.add(tip.sub(last).scale(1.073)).add(V.Y.scale(0.092)), 0.033, Bone);
    }
    this.pinions(s);
    for (let k = 0; k < nc; k++) {
      const p = this.membranePts[k + nr * (nc + 1)], q = this.membranePts[k + 1 + nr * (nc + 1)];
      this.arc(p, p.add(q).scale(0.5), q, 0.026, 0.025, 0.022, Dark, Blue, Scute, 1, 4);
    }
  }

  private cloak(collar: V): void {
    let start = this.nv;
    const nx = 21, ny = 32;
    const lean = 1 - this.rest;
    for (let j = 0; j <= ny; j++) {
      const u = j / ny;
      for (let i = 0; i <= nx; i++) {
        const w = i / nx, x = w * 2 - 1;
        const flow = M.sin(this.t * 8.2 - u * 7 + x) * 0.117 + M.sin(this.t * 4.62 - u * 4.1) * 0.089;
        const p = collar.add(new V(
          x * (0.275 + 0.265 * u) + M.sin(u * 4 - this.t * 5) * u * 0.196 - this.a.bank * u * 0.59,
          -u * (0.89 - 0.62 * lean) + u * flow + 0.065 * M.cos(x * 11 + u * 4.6 - this.t * 4.1) - x * x * 0.14,
          -u * (1.34 + 0.74 * lean + 0.07 * M.cos(x * 22)) + 0.059 * M.sin(w * 20),
        ));
        let colr = V.lerp(Red, V.hex(0xf33a14), w);
        if (i === 0 || i === nx || j === ny - 1) colr = Gild;
        this.add(p, new V(0.34 * M.sin(w * 19 + u * 5 - this.t * 4), 1, -0.32 - this.rest).unit, colr, Cloth, w, u, 0.89);
      }
    }
    this.grid(start, nx, ny);
    for (let s = -1; s <= 1; s += 2) {
      start = this.nv;
      for (let j = 0; j <= 47; j++) {
        const u = j / 47;
        const c = collar.add(new V(
          s * (0.173 + u * 0.36) + 0.27 * u * M.sin(u * 7 - this.t * 6 + s) - this.a.bank * u * 1.3,
          u * (0.442 * M.sin(8 * u - this.t * 7 + s) + 0.12 * M.sin(14 * u - this.t * 6) - this.rest * 0.45),
          -u * (3.08 + s * 0.64),
        ));
        const d = new V(M.cos(u * 8 - this.t * 5), M.sin(u * 8 - this.t * 5), 0).scale(0.055 - 0.021 * u);
        this.add(c.add(d), V.Y, Red, Silk, 0, u);
        this.add(c.sub(d), V.Y, Amber, Silk, 1, u);
      }
      this.grid(start, 1, 47);
    }
  }

  private rider(): void {
    const saddle = new V(0, 1.021, 0.076);
    this.ell(saddle, new V(0.651, 0.195, 0.78), Leather, Hide, 18, 9);
    this.ell(saddle.up(0.079).sub(V.Z.scale(0.403)), new V(0.55, 0.228, 0.404), Bone, Bronze);
    if (this.riderData) {
      // Baked rider: only the reins (to its hands) and the saddle straps are built here.
      const { handLeft, handRight } = this.riderData;
      for (let s = -1; s <= 1; s += 2) {
        const hand = (handLeft.x < handRight.x) === (s < 0) ? handLeft : handRight;
        this.arc(hand, hand.add(new V(s * 0.19, -0.231, 0.938)), this.H(s * 0.492, -0.212, -0.12), 0.019, 0.024, 0.022, Bone, Leather, Hide, 22, 5);
        this.arc(new V(0.39 * s, 1.13, -0.49), new V(1.82 * s, 0.474, -0.49), new V(0.879 * s, -0.74, -0.49), 0.08, 0.084, 0.076, Leather, Bone, Hide, 17, 8);
      }
      return;
    }
    const seat = saddle.up(0.207);
    const hunch = 0.21 + 0.277 * this.tuck + 0.092 * M.cos(this.phase) * this.beat + 0.1 * this.a.squat;
    const collar = seat.add(new V(-this.a.bank * 0.173, 0.693 - hunch * 0.25, hunch));
    this.ell(seat.add(collar).scale(0.5), new V(0.293, 0.444, 0.23), Axes.fromAngles(0, -hunch, 0), V.hex(0x551f25), Cloth, 18, 13);
    this.ell(collar, new V(0.379, 0.154, 0.249), Red, Cloth);
    this.ell(collar.up(0.121), new V(0.224, 0.066, 0.219), Ivory, Cloth);
    this.ell(collar.add(new V(0, 0.287, 0.051)), new V(0.202, 0.244, 0.22), Black, Hide, 18, 12);
    this.ell(collar.add(new V(0, 0.303, -0.008)), new V(0.237, 0.286, 0.24), V.hex(0x382638), Cloth, 21, 15);
    this.arc(collar.add(new V(-0.192, 0.174, -0.028)), collar.add(new V(0, 0.031, -0.426)), collar.add(new V(0.192, 0.174, -0.028)), 0.046, 0.083, 0.046, Red, Amber, Cloth, 14, 7);
    this.arc(collar.add(new V(0, 0.119, -0.198)), collar.add(new V(0, 0.372, -0.33)), collar.add(new V(0, 0.563, -0.074)), 0.008, 0.012, 0.008, Gild, Bone, Bronze, 14, 5);
    this.spike(collar.up(0.504), collar.up(0.61).sub(V.Z.scale(0.084)), collar.up(0.512).sub(V.Z.scale(0.314)), 0.092, Dark, Hide);
    for (let s = -1; s <= 1; s += 2) {
      const arm = collar.add(new V(s * 0.277, -0.047, 0)), elbow = arm.add(new V(s * 0.115, -0.27, 0.062)), hand = elbow.add(new V(-s * 0.064, -0.033, 0.407));
      this.limb(arm, elbow, 0.134, 0.1, Red, Cloth); this.limb(elbow, hand, 0.111, 0.073, Leather, Hide);
      this.ell(hand, new V(0.08, 0.086, 0.12), Black, Hide);
      const knee = seat.add(new V(0.716 * s, -0.302, 0.216)), boot = knee.add(new V(s * 0.218, -0.431, -0.164));
      this.limb(seat.add(V.X.scale(s * 0.139)), knee, 0.174, 0.13, Black, Hide);
      this.limb(knee, boot, 0.151, 0.102, Leather, Hide);
      this.ell(boot, new V(0.119, 0.112, 0.223), Black, Hide);
      this.arc(hand, hand.add(new V(s * 0.19, -0.231, 0.938)), this.H(s * 0.492, -0.212, -0.12), 0.019, 0.024, 0.022, Bone, Leather, Hide, 22, 5);
      this.arc(new V(0.39 * s, 1.13, -0.49), new V(1.82 * s, 0.474, -0.49), new V(0.879 * s, -0.74, -0.49), 0.08, 0.084, 0.076, Leather, Bone, Hide, 17, 8);
    }
    this.cloak(collar.sub(V.Z.scale(0.183)));
  }

  /** Mouth point between the lips, in world space, plus the breath direction. */
  private aimBreath(): void {
    const open = 0.3 * this.roar;
    const local = this.H(0, -0.06 - 0.5 * open, 1.9);
    this.mouth = this.a.p.add(this.a.axis.localV(local));
    this.mouthDir = this.a.axis.localV(this.head.local(0, -0.08 - 0.25 * open, 1)).unit;
  }

  /**
   * Replace the procedural rider and cloak with a baked mesh. Call before the first animate():
   * the dragon's index and colours are uploaded once, so the vertex layout must not change later.
   */
  setRider(data: RiderData): Mesh {
    this.riderData = data;
    this.riderMesh = riderMesh(data, this.mesh.material);
    this._staticReady = false;
    return this.riderMesh;
  }

  tip(side: number): V { return this.digit(6, 1, side); }

  poseRig(pose: Pose): void {
    this.a = pose;
    this.t = pose.time;
    this.rest = pose.perch;
    this.phase = pose.phase;
    this.beat = pose.flap;
    this.tuck = pose.fold;
    this.breath = 0.74 * M.sin(this.t * 2.2) + 0.26 * M.sin(this.t * 1.437 + 0.667);
    const close = pose.p.y - this.ground.floor(pose.p) < 54;
    this.fitWing(-1, pose.axis, close);
    this.fitWing(1, pose.axis, close);
  }

  framePoints(pose: Pose, points: V[]): void {
    this.poseRig(pose);
    let k = 0;
    for (let s = -1; s <= 1; s += 2) {
      points[k++] = this.digit(1, 0, s);
      points[k++] = this.digit(2, 0, s);
      points[k++] = this.digit(6, 0.5, s);
      for (let i = 1; i <= 6; i++) points[k++] = this.digit(i, 1, s);
    }
    points[k++] = new V(-1.8 * pose.tailTurn, -0.2, -11.58);
    points[k++] = new V(0, 1.41, 6.41);
  }

  animate(pose: Pose): void {
    const t0 = performance.now();
    this.poseRig(pose);
    this.nv = 0;
    this.ni = 0;
    this.spine();
    this.face();
    this.regalia();
    for (let s = -1; s <= 1; s += 2) { this.feet(s, true); this.feet(s, false); this.wing(s); }
    this.rider();
    this.aimBreath();
    if (this.riderMesh) {
      const { r, u, f } = pose.axis, p = pose.p;
      this.riderMesh.matrix.set(r.x, u.x, f.x, p.x, r.y, u.y, f.y, p.y, r.z, u.z, f.z, p.z, 0, 0, 0, 1);
      this.riderMesh.matrixWorldNeedsUpdate = true;
    }
    const t1 = performance.now();

    // Update draw range and mark only changed attributes dirty.
    this.geometry.setDrawRange(0, this.ni);
    const pos = this.geometry.getAttribute("position") as BufferAttribute;
    const nrm = this.geometry.getAttribute("normal") as BufferAttribute;
    const loc = this.geometry.getAttribute("dlocal") as BufferAttribute;
    for (const a of [pos, nrm, loc]) {
      a.needsUpdate = true;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.nv * 3);
    }
    // Static attrs and index are deterministic; upload once.
    if (!this._staticReady) {
      for (const name of ["color", "uv", "dmat", "daux"] as const) {
        const a = this.geometry.getAttribute(name) as BufferAttribute;
        a.needsUpdate = true;
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.nv * a.itemSize);
      }
      const idx = this.geometry.index as BufferAttribute;
      idx.needsUpdate = true;
      idx.clearUpdateRanges();
      idx.addUpdateRange(0, this.ni);
      this._staticReady = true;
    }
    // Fixed bounds avoid per-frame recompute; dragon stays near pose.
    if (!this.geometry.boundingSphere) this.geometry.computeBoundingSphere();
    const bs = this.geometry.boundingSphere!;
    bs.center.set(this.a.p.x, this.a.p.y, this.a.p.z);
    bs.radius = 20;
    const t2 = performance.now();
    this.perf.buildMs = t1 - t0;
    this.perf.uploadMs = t2 - t1;
    this.perf.totalMs = t2 - t0;
  }
}
