import * as THREE from "three/webgpu";
import { M } from "../core/geometry.ts";
import { Ink } from "./ink.ts";

function Pt(x: number, y: number) { return Ink.pt(x, y); }
function Offset(p: {x:number;y:number}, x: number, y: number) { return Ink.offset(p, x, y); }
function Lerp(a: {x:number;y:number}, b: {x:number;y:number}, t: number) { return Ink.lerp(a,b,t); }
function Tint(r:number,g:number,b:number) { return Ink.tint(r,g,b); }

export function makeGrassTexture(): THREE.DataTexture {
  const k = new Ink(512, 917);
  const r = k.rng;
  for (let i = 0; i < 86; i++) {
    const x = r.range(87, 427), dx = r.range(-97, 91), w = r.range(3, 8);
    const h = r.range(115, 373) * (1 - 0.23 * M.abs(x - 260) / 170);
    k.blade(x, 518, dx, h, w, Tint(r.range(.39, .95), 0, r.f()));
  }
  for (let i = 0; i < 13; i++) {
    const x = r.range(84, 398), dx = r.range(-32, 63), h = r.range(287, 410), size = r.range(.61, 1.1);
    const b = r.range(.68, .97);
    k.blade(x, 521, dx, h, 3.4, Tint(b, 0, .5));
    for (let j = 0; j < 33; j++) {
      const a = j / 33;
      k.blade(x + dx + 11 * a, 521 - h - a * 83 * size, r.range(-13, 17) * size * (1 - .67 * a), r.range(13, 34) * size, r.range(1.5, 4.2), Tint(r.range(.76, 1), r.range(.54, 1), .3));
    }
  }
  return k.bake();
}

function leaf(k: Ink, c: {x:number;y:number}, s: number, a: number, color: string, vein = false): void {
  const shape: Array<{x:number;y:number}> = new Array(16);
  const ca = M.cos(a), sa = M.sin(a);
  for (let i = 0; i < 15; i++) {
    const t = (i - 7) * .359;
    const rr = (i % 2 === 1 ? 1 : .39) * (1.04 - .055 * M.abs(i - 7));
    const x = M.sin(t) * rr * s, y = -M.cos(t) * rr * s * 1.12;
    shape[i] = Offset(c, x * ca - y * sa, x * sa + y * ca);
  }
  shape[15] = Offset(c, -sa * .257 * s, ca * .257 * s);
  k.shape(color, shape);
  if (vein) {
    k.stroke(Tint(.47, .38, .25), s * .036, c, Offset(c, -sa * .86 * s, ca * .86 * s));
    for (let j = 1; j <= 13; j += 2) k.stroke(Tint(.94, .72, .43), s * .017, c, Lerp(c, shape[j], .91));
  }
}

export function makeLeavesTexture(): THREE.DataTexture {
  const k = new Ink(512, 8411);
  const r = k.rng;
  for (let j = 0; j < 30; j++) {
    const x = r.range(68, 444), y = 253 + Math.sqrt(1 - M.sq((x - 256) / 209)) * r.range(-177, 164);
    for (let i = 0; i < 43; i++) {
      const a = r.f() * M.Tau, size = r.range(9, 31);
      const p = Pt(x + M.cos(a) * r.range(9, 48), y + M.sin(a) * r.range(9, 47));
      const lum = r.range(.36, .89) + j * .0034 + .22 * (256 - p.y) / 512;
      leaf(k, p, size, a, Tint(lum, r.f(), r.f()));
    }
  }
  return k.bake();
}

export function makeFallingTexture(): THREE.DataTexture {
  const k = new Ink(256, 227);
  const at = Pt(126, 157);
  k.stroke(Tint(.459, .39, .25), 3.8, at, Pt(141, 226));
  k.stroke(Tint(.59, .47, .25), 2.4, Pt(141, 226), Pt(152, 247));
  for (let i = -3; i <= 3; i++) {
    const angle = i * .724 + .071;
    const span = 147 - 5.71 * i * i - 8.36 * M.abs(i);
    const dx = M.sin(angle), dy = -M.cos(angle);
    const tip = Offset(at, dx * span, dy * span);
    for (let sign = -1; sign <= 1; sign += 2) {
      const fill = Tint(.743 + .074 * sign + .03 * i, .57 + .021 * i, .6);
      const path: Array<{x:number;y:number}> = new Array(28); path[0] = at;
      for (let j = 1; j <= 26; j++) {
        const t = j / 27;
        let width = .258 * M.sin(M.Pi * Math.pow(t, .813));
        width += (j % 2 === 0 ? -.004 : .041) * M.sin(t * M.Pi);
        if (j === 9 || j === 17) width *= 1.31;
        const edge = width * span * sign;
        path[j] = Offset(Lerp(at, tip, t), -dy * edge, dx * edge);
      }
      path[27] = tip;
      k.shape(fill, path);
      for (let j = 5; j <= 23; j += 4) k.stroke(Tint(.92, .94, .64), .85, Lerp(at, tip, (j - 3) / 27), path[j]);
    }
    k.stroke(Tint(.93, .91, .62), 1.53, at, Lerp(at, tip, .936));
  }
  return k.bake();
}

function outline(k: Ink, p: {x:number;y:number}, rx: number, ry: number, light: number, count: number): void {
  const r = k.rng;
  for (let j = 0; j < count; j++) {
    const phi = r.range(0, M.Tau);
    let rr = M.root(r.f()), scale = r.range(.024, .115) * rx;
    rr *= 1 + .116 * M.sin(phi * 8.136 + rx) + .056 * M.cos(phi * 17.3 + ry);
    const a = rx * rr * M.sin(phi), b = ry * rr * M.cos(phi);
    const lum = light * (.824 - .301 * rr * M.cos(phi)) * r.range(.54, 1.279);
    const color = Tint(lum, r.f(), 1);
    k.ctx.fillStyle = color;
    k.ctx.beginPath();
    k.ctx.ellipse(p.x + a, p.y + b, scale, scale * .855, 0, 0, M.Tau);
    k.ctx.fill();
  }
}

export function makeTreeTexture(fir: boolean): THREE.DataTexture {
  const k = new Ink(512, fir ? 127 : 57);
  const r = k.rng;
  const trunk = Tint(.245, .48, 0);
  k.shape(trunk, [Pt(237, 507), Pt(248, 147), Pt(267, 73), Pt(261, 507)]);
  if (fir) {
    for (let j = 0; j < 23; j++) {
      const u = j / 23;
      const x = r.range(244, 261), y = 397 - u * 371;
      for (let s = -1; s <= 1; s += 2) {
        const ext = (34 + 141 * (1 - u)) * r.range(.64, 1.28);
        const end = Pt(x + s * ext, y + r.range(9, 54));
        k.stroke(trunk, 5, Pt(x, y - 30), end);
        for (let i = 0; i < 6; i++) {
          const f = i / 6;
          const p = Lerp(Pt(x, y - 30), end, f);
          outline(k, p, 14 + r.range(.112, .23) * ext, 10 + (1 - f) * 32, .64 + .37 * u, 156);
        }
      }
    }
  } else {
    for (let j = 0; j < 43; j++) {
      const phi = j * 2.4, dist = r.range(.35, 1) * M.s(43, 29, j);
      const x = 253 + M.cos(phi) * dist * 142, yy = 200 + M.sin(phi) * dist * 113 - j * .69;
      let y = yy;
      if (j > 32) y -= .53 * (j - 32) * 12;
      const end = Pt(x, y);
      if (j < 25) {
        const bend = Pt(242 + (x - 242) * .69, 312 + (y - 312) * .33);
        k.stroke(trunk, 8, Pt(251, 403), bend); k.stroke(trunk, 5, bend, end);
      }
      outline(k, end, r.range(41, 82), r.range(29, 56), r.range(.62, 1.06), 837);
    }
  }
  return k.bake();
}
