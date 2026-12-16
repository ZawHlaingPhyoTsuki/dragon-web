import * as THREE from "three/webgpu";
import { M, Rand } from "../core/geometry.ts";

function tint(r: number, g: number, b: number): string {
  const rr = Math.round(M.sat(r) * 255);
  const gg = Math.round(M.sat(g) * 255);
  const bb = Math.round(M.sat(b) * 255);
  return `rgb(${rr},${gg},${bb})`;
}

export class Ink {
  readonly size: number;
  readonly ctx: CanvasRenderingContext2D;
  readonly canvas: HTMLCanvasElement;
  readonly rng: Rand;

  constructor(res: number, seed: number) {
    this.size = res;
    this.canvas = document.createElement("canvas");
    this.canvas.width = res;
    this.canvas.height = res;
    const ctx = this.canvas.getContext("2d");
    if (!ctx) throw new Error("2d context unavailable");
    this.ctx = ctx;
    this.ctx.clearRect(0, 0, res, res);
    this.rng = new Rand(seed);
  }

  static tint = tint;

  shape(color: string, pts: Array<{ x: number; y: number }>): void {
    if (pts.length < 3) return;
    const c = this.ctx;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.closePath();
    c.fill();
  }

  stroke(color: string, w: number, p: { x: number; y: number }, q: { x: number; y: number }): void {
    const c = this.ctx;
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(p.x, p.y);
    c.lineTo(q.x, q.y);
    c.stroke();
  }

  static pt(x: number, y: number) { return { x, y }; }
  static offset(p: { x: number; y: number }, x: number, y: number) { return { x: p.x + x, y: p.y + y }; }
  static lerp(a: { x: number; y: number }, b: { x: number; y: number }, t: number) {
    return { x: M.lerp(a.x, b.x, t), y: M.lerp(a.y, b.y, t) };
  }

  bake(): THREE.DataTexture {
    const img = this.ctx.getImageData(0, 0, this.size, this.size);
    const tex = new THREE.DataTexture(img.data, this.size, this.size, THREE.RGBAFormat);
    tex.needsUpdate = true;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    return tex;
  }

  blade(x: number, y: number, dx: number, h: number, w: number, col: string): void {
    const path: Array<{ x: number; y: number }> = new Array(16);
    for (let i = 0; i <= 7; i++) {
      const s = i / 7;
      const r = w * (1 - s * s) * 0.5;
      path[i] = Ink.pt(x + dx * s * s - r, y - h * s);
      path[15 - i] = Ink.pt(x + dx * s * s + r, y - h * s);
    }
    this.shape(col, path);
  }
}
