import * as THREE from "three/webgpu";
import { M, V, Rand } from "../core/geometry.ts";
import type { Fall } from "./stone.ts";

function makeQuadGeometry(): THREE.BufferGeometry {
  const pos = new Float32Array([
    -1, -1, 0,
     1, -1, 0,
     1,  1, 0,
    -1,  1, 0,
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex([0,1,2, 0,2,3]);
  return g;
}

export class Cataracts {
  readonly group = new THREE.Group();
  readonly veils: THREE.Mesh;
  readonly spray: THREE.InstancedMesh;
  readonly sprayCount: number;
  readonly timeUniforms: { value: number }[] = [];

  constructor(falls: Fall[], makeFallsMat: () => any, makeSprayMat: (pos: THREE.InstancedBufferAttribute, vel: THREE.InstancedBufferAttribute, seed: THREE.InstancedBufferAttribute) => any) {
    // Build veil geometry
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const layers: number[] = [];
    const heights: number[] = [];
    const qs: number[] = [];
    const indices: number[] = [];

    const mist: { p: V; s: number; n: V; a: number; b: number; c: number; kind: number }[] = [];
    const r = new Rand(38449);

    for (const f of falls) {
      const lip = f.p.add(f.normal.scale(-15)).up(f.height);
      for (let layer = 0; layer < 3; layer++) {
        const n = 58, steps = 44;
        const first = positions.length / 3;
        for (let j = 0; j <= steps; j++) for (let i = 0; i <= n; i++) {
          const u = i / n, t = j / steps;
          const qq = (u - .5) * f.width;
          const chaos = M.n(6.13 * u + layer * .57, f.p.z + 1.22);
          const v = 15 * t + (.6 + layer * .83 + 2 * chaos) * (.31 + .83 * t);
          let p = lip.add(f.axis.scale(qq * (1 + .23 * t * t))).add(f.normal.scale(v - 1.35));
          p = new V(p.x, p.y + 1.34 + chaos * 1.7 - (f.height + 4) * t * t, p.z);
          p = p.add(f.normal.scale(.4 * M.sin(qq * 3.4 + t * 2.42) + .7 * chaos));
          const normal = V.Y.scale((1 - t) * .28).add(f.normal.scale(t + .01)).unit;
          positions.push(p.x, p.y, p.z);
          normals.push(normal.x, normal.y, normal.z);
          uvs.push(u, t);
          layers.push(layer);
          heights.push(f.height);
          qs.push(qq);
        }
        for (let y = 0; y < steps; y++) {
          for (let x = 0; x < n; x++) {
            const i0 = first + y * (n + 1) + x;
            indices.push(i0, i0 + n + 1, i0 + n + 2, i0, i0 + n + 2, i0 + 1);
          }
        }
      }

      for (let j = 0; j < 693; j++) {
        const p = f.p.add(f.axis.scale(r.range(-f.width * .713, f.width * .713))).add(f.normal.scale(r.range(-2, 6.45)));
        mist.push({ p, s: r.range(.027, .128), n: f.normal.add(r.disc(.53)), a: 0, b: r.f(), c: r.f(), kind: 2 });
      }
      for (let j = 0; j < 153; j++) {
        const vv = r.f();
        let p = f.p.add(f.axis.scale(r.range(-f.width * .637, f.width * .637))).add(f.normal.scale(r.range(-2.1, 5.71)));
        p = new V(p.x, r.range(.42, 2.43), p.z);
        mist.push({ p, s: r.range(1.14, 6.22), n: f.normal, a: r.f() * M.Tau, b: vv, c: r.f(), kind: j < 39 ? 0 : 1 });
      }
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute("layer", new THREE.Float32BufferAttribute(layers, 1));
    g.setAttribute("height", new THREE.Float32BufferAttribute(heights, 1));
    g.setAttribute("q", new THREE.Float32BufferAttribute(qs, 1));
    g.setIndex(indices);
    g.computeBoundingSphere();

    const fallsMat = makeFallsMat();
    if (fallsMat.timeUniform) this.timeUniforms.push(fallsMat.timeUniform);
    this.veils = new THREE.Mesh(g, fallsMat);
    this.veils.frustumCulled = false;
    this.group.add(this.veils);

    // spray
    const sprayGeom = makeQuadGeometry();
    const posArr = new Float32Array(mist.length * 4);
    const velArr = new Float32Array(mist.length * 4);
    const seedArr = new Float32Array(mist.length * 4);
    for (let i = 0; i < mist.length; i++) {
      const m = mist[i];
      posArr[i*4]=m.p.x; posArr[i*4+1]=m.p.y; posArr[i*4+2]=m.p.z; posArr[i*4+3]=m.s;
      velArr[i*4]=m.n.x; velArr[i*4+1]=m.n.y; velArr[i*4+2]=m.n.z; velArr[i*4+3]=m.kind;
      seedArr[i*4]=m.b; seedArr[i*4+1]=m.c; seedArr[i*4+2]=m.a; seedArr[i*4+3]=r.f();
    }
    const iPos = new THREE.InstancedBufferAttribute(posArr, 4);
    const iVel = new THREE.InstancedBufferAttribute(velArr, 4);
    const iSeed = new THREE.InstancedBufferAttribute(seedArr, 4);
    sprayGeom.setAttribute("iPos", iPos);
    sprayGeom.setAttribute("iVel", iVel);
    sprayGeom.setAttribute("iSeed", iSeed);
    const sprayMat = makeSprayMat(iPos, iVel, iSeed);
    if ((sprayMat as any).timeUniform) this.timeUniforms.push((sprayMat as any).timeUniform);
    this.spray = new THREE.InstancedMesh(sprayGeom, sprayMat, mist.length);
    this.spray.count = mist.length;
    this.spray.frustumCulled = false;
    this.sprayCount = mist.length;
    this.group.add(this.spray);
  }

  update(timeSec: number): void {
    for (const u of this.timeUniforms) u.value = timeSec;
  }
}
