import * as THREE from "three/webgpu";
import { V } from "../core/geometry.ts";

export interface MeshVertex {
  p: V; n: V; c: V;
  mat: number; u: number; v: number; ao: number; par: number; a: number; b: number;
}

export interface BakedMesh {
  geometry: THREE.BufferGeometry;
  center: V;
  radius: number;
}

export function Vertex(p: V, n: V, c: V, mat = 0, u = 0, v = 0, ao = 1, par = 0, a = 0, b = 0): MeshVertex {
  return { p, n, c, mat, u, v, ao, par, a, b };
}

export class MeshBuilder {
  verts: MeshVertex[] = [];
  ids: number[] = [];

  get vCount(): number { return this.verts.length; }
  get v(): MeshVertex[] & { Count: number; Add: (vv: MeshVertex) => void } {
    const a = this.verts as any;
    if (a.Add === undefined) {
      a.Add = (vv: MeshVertex) => { a.push(vv); };
      Object.defineProperty(a, "Count", { get() { return a.length; }, configurable: true });
    }
    return a;
  }

  vert(p: V, n: V, c: V, mat = 0, u = 0, v = 0, ao = 1, par = 0, a = 0, b = 0): void {
    this.verts.push({ p, n, c, mat, u, v, ao, par, a, b });
  }

  tri(a: number, b: number, c: number): void { this.ids.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number): void { this.tri(a, b, c); this.tri(a, c, d); }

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
    const q = this.verts.length;
    this.vert(a, n, col, material, 0, 0, 1, tag);
    this.vert(b, n, col, material, 1, 0, 1, tag);
    this.vert(c, n, col, material, 1, 1, 1, tag);
    this.vert(d, n, col, material, 0, 1, 1, tag);
    this.quad(q, q + 1, q + 2, q + 3);
  }

  bake(): BakedMesh | null {
    if (this.verts.length === 0 || this.ids.length === 0) return null;
    const n = this.verts.length;
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const uvs = new Float32Array(n * 2);
    const mat = new Float32Array(n);
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < n; i++) {
      const vv = this.verts[i];
      pos[i * 3] = vv.p.x; pos[i * 3 + 1] = vv.p.y; pos[i * 3 + 2] = vv.p.z;
      nor[i * 3] = vv.n.x; nor[i * 3 + 1] = vv.n.y; nor[i * 3 + 2] = vv.n.z;
      col[i * 3] = vv.c.x; col[i * 3 + 1] = vv.c.y; col[i * 3 + 2] = vv.c.z;
      uvs[i * 2] = vv.u; uvs[i * 2 + 1] = vv.v;
      mat[i] = vv.mat;
      if (vv.p.x < minX) minX = vv.p.x; if (vv.p.x > maxX) maxX = vv.p.x;
      if (vv.p.y < minY) minY = vv.p.y; if (vv.p.y > maxY) maxY = vv.p.y;
      if (vv.p.z < minZ) minZ = vv.p.z; if (vv.p.z > maxZ) maxZ = vv.p.z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    g.setAttribute("dmat", new THREE.BufferAttribute(mat, 1));
    g.setIndex(this.ids);
    const center = new V((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
    const dx = maxX - center.x, dy = maxY - center.y, dz = maxZ - center.z;
    const radius = Math.sqrt(dx * dx + dy * dy + dz * dz);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(center.x, center.y, center.z), radius);
    return { geometry: g, center, radius };
  }
}
