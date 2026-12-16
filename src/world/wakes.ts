import * as THREE from "three/webgpu";
import { M, V } from "../core/geometry.ts";
import { Journey, type Pose, type FlightCamera } from "../flight/journey.ts";
import type { Wyrm } from "./wyrm.ts";

type Track = { l: V; r: V; up: V; side: V; time: number; power: number; humid: number };
const KNOTS = 39;

function at(pose: Pose, wyrm: Wyrm): Track {
  const ax = pose.axis;
  const p = pose.p;
  const cloud = M.window(155, 252, 511, 595, p.y);
  const spray = M.s(27, 8, p.y) * M.window(864, 998, 1466, 1590, p.z);
  const fast = M.s(62, 84, pose.speed);
  return {
    time: pose.time,
    up: ax.u,
    side: ax.r,
    l: p.add(ax.localV(wyrm.tip(-1))),
    r: p.add(ax.localV(wyrm.tip(1))),
    humid: M.max(cloud, spray),
    power: M.s(40, 65, pose.speed) * (0.27 * fast + 0.73 * cloud + 0.33 * spray) * (0.79 + 0.21 * pose.flap),
  };
}

export class Wakes {
  readonly trail: Track[] = Array.from({ length: KNOTS }, () => ({ l: V.Zero, r: V.Zero, up: V.Y, side: V.X, time: 0, power: 0, humid: 0 }));
  count = 0;
  readonly geometry: THREE.BufferGeometry;
  readonly mesh: THREE.Mesh;
  readonly maxVerts = KNOTS * 2 * 4;
  readonly maxIdx = (KNOTS - 1) * 6 * 4;
  readonly pos = new Float32Array(this.maxVerts * 3);
  readonly uv = new Float32Array(this.maxVerts * 2);
  readonly ao = new Float32Array(this.maxVerts);
  readonly idx = new Uint32Array(this.maxIdx);

  constructor(mat: THREE.Material) {
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    this.geometry.setAttribute("uv", new THREE.BufferAttribute(this.uv, 2));
    this.geometry.setAttribute("ao", new THREE.BufferAttribute(this.ao, 1));
    this.geometry.setIndex(new THREE.BufferAttribute(this.idx, 1));
    this.geometry.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geometry, mat);
    this.mesh.frustumCulled = false;
  }

  update(pose: Pose, cam: FlightCamera, wyrm: Wyrm, free: boolean): void {
    let nv = 0, ni = 0;
    if (free) {
      const dt = pose.time - this.trail[0].time;
      if (dt < 0 || dt > 0.153) this.count = 0;
      if (dt > 0.0001 || this.count === 0) {
        for (let i = Math.min(KNOTS - 1, this.count); i > 0; i--) this.trail[i] = this.trail[i - 1];
        this.count = Math.min(this.count + 1, KNOTS);
      }
      this.trail[0] = at(pose, wyrm);
    } else {
      this.count = 0;
      if (pose.speed < 32 || pose.time > 44) { this.geometry.setDrawRange(0, 0); this.mesh.visible = false; return; }
      const n = pose.p.y < 110 ? 25 : KNOTS;
      for (let i = 0; i < n; i++) {
        const old = i === 0 ? pose : Journey.at(pose.time - i * 0.0135);
        if (i !== 0) wyrm.poseRig(old);
        this.trail[this.count++] = at(old, wyrm);
      }
      wyrm.poseRig(pose);
    }

    if (this.count < 2) { this.geometry.setDrawRange(0, 0); this.mesh.visible = false; return; }

    for (let sign = -1; sign <= 1; sign += 2) for (let ribbon = 0; ribbon < 2; ribbon++) {
      const start = nv;
      let last = V.Zero;
      for (let i = 0; i < this.count; i++) {
        const k = this.trail[i];
        const age = pose.time - k.time;
        const f = M.sat(age / 0.48);
        const strength = k.power * (1 - M.s(0.021, 0.394, age));
        const theta = age * 11.18 + ribbon * 2.97 + M.sin(k.time * 3.61) * 0.37;
        const roll = k.side.scale(sign * M.cos(theta)).add(k.up.scale(M.sin(theta)));
        const head = sign < 0 ? k.l : k.r;
        const p = head.add(roll.scale(0.074 + f * 0.623)).add(V.X.scale(age * 2.16)).add(V.Y.scale(age * (1.7 + 0.83 * M.sin(k.time * 6))));
        const tangent = i > 0 ? p.sub(last).unit : pose.axis.f.scale(-1);
        const scale = ribbon === 0 ? 0.57 : 1.82;
        const w = (0.022 + f * (0.427 + 0.87 * k.humid)) * scale;
        const side = tangent.cross(cam.p.sub(p)).unit.scale(w);
        const opacity = strength * (ribbon === 0 ? 0.71 : 0.17) * M.s(1, 0.2, f);
        const p0 = p.sub(side); const p1 = p.add(side);
        // vert 0
        this.pos[nv*3]=p0.x; this.pos[nv*3+1]=p0.y; this.pos[nv*3+2]=p0.z; this.uv[nv*2]=0; this.uv[nv*2+1]=f; this.ao[nv]=opacity; nv++;
        this.pos[nv*3]=p1.x; this.pos[nv*3+1]=p1.y; this.pos[nv*3+2]=p1.z; this.uv[nv*2]=1; this.uv[nv*2+1]=f; this.ao[nv]=opacity; nv++;
        last = p;
        if (i === 0) continue;
        const j = start + (i - 1) * 2;
        this.idx[ni++]=j; this.idx[ni++]=j+2; this.idx[ni++]=j+1; this.idx[ni++]=j+1; this.idx[ni++]=j+2; this.idx[ni++]=j+3;
      }
    }

    (this.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute("uv") as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute("ao") as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.index as THREE.BufferAttribute).needsUpdate = true;
    this.geometry.setDrawRange(0, ni);
    this.mesh.visible = ni > 0;
  }
}
