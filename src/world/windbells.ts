import * as THREE from "three/webgpu";
import { M, V, Rand } from "../core/geometry.ts";
import { Journey } from "../flight/journey.ts";
import { Passage } from "./passage.ts";

function makeQuad(): THREE.BufferGeometry {
  const pos = new Float32Array([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex([0,1,2, 0,2,3]);
  return g;
}

export class WindBells {
  readonly group = new THREE.Group();
  readonly mesh: THREE.InstancedMesh;
  readonly mat: any;
  readonly count: number;

  constructor(makeMat: (source: THREE.InstancedBufferAttribute, color: THREE.InstancedBufferAttribute, random: THREE.InstancedBufferAttribute) => any) {
    const random = new Rand(185435);
    const motes: { p: V; s: number; c: V; a: number; r0: number; r1: number; r2: number; kind: number }[] = [];

    for (let b = 0; b < 6; b++) {
      const p = Passage.Center[b];
      for (let j = 0; j < 124; j++) {
        const angle = (j + random.f()) * M.Tau / 124;
        const c = random.color(0xff9832, 0xffea89);
        const length = Passage.Radius[b] * (b === 5 ? .632 : .881);
        motes.push({ p, s: length, c, a: angle, r0: random.f(), r1: random.f(), r2: random.f(), kind: 1 + b });
      }
    }
    for (let j = 0; j < 984; j++) {
      const t = 7.97 + j * (26.63 / 984);
      const p = Journey.point(t);
      const delta = random.ring(random.range(3.3, 8.2));
      const dy = random.range(-1.07, 1.11) + 1.52;
      motes.push({ p: p.add(delta).up(dy), s: random.range(.053, .183), c: new V(1, .61, .144), a: t, r0: random.f(), r1: random.f(), r2: random.f(), kind: 7 });
    }

    this.count = motes.length;
    const src = new Float32Array(this.count * 4);
    const col = new Float32Array(this.count * 4);
    const rnd = new Float32Array(this.count * 4);
    for (let i = 0; i < this.count; i++) {
      const m = motes[i];
      src[i*4]=m.p.x; src[i*4+1]=m.p.y; src[i*4+2]=m.p.z; src[i*4+3]=m.s;
      col[i*4]=m.c.x; col[i*4+1]=m.c.y; col[i*4+2]=m.c.z; col[i*4+3]=m.a;
      rnd[i*4]=m.r0; rnd[i*4+1]=m.r1; rnd[i*4+2]=m.r2; rnd[i*4+3]=m.kind;
    }
    const aSrc = new THREE.InstancedBufferAttribute(src, 4);
    const aCol = new THREE.InstancedBufferAttribute(col, 4);
    const aRnd = new THREE.InstancedBufferAttribute(rnd, 4);
    const g = makeQuad();
    g.setAttribute("iSource", aSrc); g.setAttribute("iColor", aCol); g.setAttribute("iSeed", aRnd);
    this.mat = makeMat(aSrc, aCol, aRnd);
    this.mesh = new THREE.InstancedMesh(g, this.mat, this.count);
    this.mesh.frustumCulled = false;
    this.mesh.count = this.count;
    this.group.add(this.mesh);
  }
}
