import * as THREE from "three/webgpu";
import { M, V, Rand } from "../core/geometry.ts";
import { Journey } from "../flight/journey.ts";
import type { Land } from "./land.ts";

export type DriftItem = { p: V; s: number; c: V; a: number; r0: number; r1: number; h: number; kind: number };

function makeQuad(): THREE.BufferGeometry {
  const pos = new Float32Array([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0]);
  const uv = new Float32Array([0,0, 1,0, 1,1, 0,1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex([0,1,2, 0,2,3]);
  return g;
}

export class Drift {
  readonly group = new THREE.Group();
  readonly mesh: THREE.InstancedMesh;
  readonly count: number;
  readonly mat: any;

  constructor(land: Land, trees: { p: V; col: V; size: number }[], makeMat: (p: THREE.InstancedBufferAttribute, c: THREE.InstancedBufferAttribute, v: THREE.InstancedBufferAttribute) => any) {
    const rng = new Rand(73091);
    const items: DriftItem[] = [];

    for (const tree of trees) {
      if (tree.col.x < .47) continue;
      const basePt = tree.p;
      let howMany = basePt.z < 28 && basePt.y > 150 ? 144 : 18;
      howMany = Math.min(204, howMany);
      if (M.abs(basePt.x - Journey.route(basePt.z)) > 165) howMany = 3;
      for (let j = 0; j < howMany; j++) {
        const q = basePt.add(rng.disc(10.54 * tree.size));
        items.push({ p: q, s: rng.range(.089, .264), c: rng.color(0xaa170b, 0xff6a0a), a: rng.range(0, M.Tau), r0: rng.f(), r1: rng.f(), h: tree.size * 17, kind: 0 });
      }
    }
    for (let j = 0; j < 13868; j++) {
      const z = rng.range(524, 955);
      const x = Journey.route(z) + rng.range(-26, 26);
      const y = M.max(0, land.sample(x, z));
      items.push({ p: new V(x, y + .074, z), s: rng.range(.111, .254), c: rng.f() < .63 ? rng.color(0x9f0a0e, 0xff4111) : rng.color(0xd5390f, 0xf9bb27), a: rng.range(0, M.Tau), r0: rng.f(), r1: rng.f(), h: rng.range(11, 26), kind: 0 });
    }
    for (let j = 0; j < 23701; j++) {
      const z = rng.range(518, 932);
      const x = Journey.route(z) + rng.range(-25, 25);
      const q = land.point(x, z).up(.076);
      if (q.y < 1.01) continue;
      items.push({ p: q, s: rng.range(.143, .362), c: rng.color(0xad150b, 0xef6817), a: rng.range(0, M.Tau), r0: rng.f(), r1: rng.f(), h: 0, kind: 2 });
    }
    for (let j = 0; j < 10842; j++) {
      const z = rng.range(166, 658); const x = Journey.route(z) + rng.range(-46, 46);
      const q = land.point(x, z).up(rng.range(.35, 3.01));
      items.push({ p: q, s: rng.range(.013, .046), c: rng.color(0xf6b73a, 0xffe4a3), a: rng.range(0, M.Tau), r0: rng.f(), r1: rng.f(), h: 0, kind: 1 });
    }
    for (let j = 0; j < 344; j++) {
      const q = new V(rng.range(-22, 23), 196.4, rng.range(-15, 33));
      items.push({ p: q, s: rng.range(.098, .192), c: rng.color(0xa51312, 0xf65a0b), a: rng.range(0, M.Tau), r0: rng.f(), r1: rng.f(), h: rng.range(6.58, 19), kind: 0 });
    }
    for (let j = 0; j < 1307; j++) {
      items.push({ p: new V(rng.f(), rng.f(), rng.f()), s: rng.range(.009, .042), c: rng.color(0xefba6c, 0xffe5b3), a: rng.f() * M.Tau, r0: rng.f(), r1: rng.f(), h: 0, kind: 3 });
    }
    for (let j = 0; j < 682; j++) {
      const x = rng.range(-14, 12), z = rng.range(-14, 8);
      const q = land.point(x, z).up(rng.range(.111, .231));
      items.push({ p: q, s: rng.range(.126, .283), c: rng.color(0x832414, 0xef810a), a: rng.range(0, M.Tau), r0: rng.f(), r1: rng.f(), h: 0, kind: 2 });
    }

    this.count = items.length;
    const pArr = new Float32Array(this.count * 4);
    const cArr = new Float32Array(this.count * 4);
    const vArr = new Float32Array(this.count * 4);
    for (let i = 0; i < this.count; i++) {
      const it = items[i];
      pArr[i*4]=it.p.x; pArr[i*4+1]=it.p.y; pArr[i*4+2]=it.p.z; pArr[i*4+3]=it.s;
      cArr[i*4]=it.c.x; cArr[i*4+1]=it.c.y; cArr[i*4+2]=it.c.z; cArr[i*4+3]=it.a;
      vArr[i*4]=it.r0; vArr[i*4+1]=it.r1; vArr[i*4+2]=it.h; vArr[i*4+3]=it.kind;
    }
    const ip = new THREE.InstancedBufferAttribute(pArr, 4);
    const ic = new THREE.InstancedBufferAttribute(cArr, 4);
    const iv = new THREE.InstancedBufferAttribute(vArr, 4);
    const g = makeQuad();
    g.setAttribute("iP", ip); g.setAttribute("iC", ic); g.setAttribute("iV", iv);
    this.mat = makeMat(ip, ic, iv);
    this.mesh = new THREE.InstancedMesh(g, this.mat, this.count);
    this.mesh.frustumCulled = false;
    this.mesh.count = this.count;
    this.group.add(this.mesh);
  }
}
