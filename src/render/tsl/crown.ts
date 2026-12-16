import { DataTexture, RepeatWrapping, MeshBasicNodeMaterial, DoubleSide } from "three/webgpu";
import {
  abs, attribute, clamp, cos, dot, float, fract, length, max, mix, normalize,
  normalWorld, positionWorld, pow, sin, smoothstep, texture, uniform, vec2, vec3,
  Discard, Fn, If,
} from "three/tsl";
import { mirrorMode } from "../shadows.ts";
import { SUN_DIR } from "./common.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

/** Fire-breath light: world position of the flame's hot spot and its strength (0..1). */
export const fireGlowPos = uniform(vec3(0, -9999, 0));
export const fireGlowAmt = uniform(0);

function sqr3(v: N) { return v.mul(v); }
function sat(x: N) { return clamp(x, 0.0, 1.0); }

function sampleField(fieldTex: DataTexture, uv: N) {
  return texture(fieldTex, uv);
}

export function createCrownMaterial(fieldTex: DataTexture, sunShadowNode?: any): MeshBasicNodeMaterial {
  fieldTex.wrapS = fieldTex.wrapT = RepeatWrapping;
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  const time = uniform(0);
  const a = (name: string): any => attribute(name);

  const uv = a("uv");
  const dmat = a("dmat");
  const dao = a("dao");
  const dpar = a("dpar");
  const daux = a("daux");
  const local = a("dlocal");
  const baseCol = a("color");

  const n0 = normalize(normalWorld).toVar();

  const result = (() => {
    const n = n0.toVar();
    const p = local;
    const base = sqr3(baseCol).toVar();
    let gloss: N = float(21);
    let hard: N = float(0.27);
    let metal: N = float(0.13);
    let trans: N = float(0.0);
    let edge: N = float(0.0);
    let light: N = float(0.0);
    const grain = sampleField(fieldTex, p.xz.add(p.y.mul(vec2(0.826, -0.329))).mul(0.131));
    const pShift = grain.rgb.sub(0.5);
    const subsurface = vec3(0, 0, 0).toVar();

    // mat 20: scales
    {
      const u = uv.mul(vec2(26, 19)).toVar();
      const is1 = float(1).sub(abs(dpar.sub(1)).step(0.01)); // approx
      void is1;
      u.assign(mix(u, vec2(uv.x.mul(36.0), uv.y.mul(5.68)), smoothstep(0.5, 1.5, dpar).mul(smoothstep(1.5, 0.5, dpar)))); // par==1
      u.assign(mix(u, uv.mul(daux).mul(7.37), smoothstep(1.5, 2.0, dpar).mul(smoothstep(2.5, 2.0, dpar)))); // par==2
      u.assign(mix(u, vec2(uv.x.mul(32.0), uv.y.mul(6.0)), smoothstep(2.5, 3.0, dpar).mul(smoothstep(3.5, 3.0, dpar)))); // par==3
      u.assign(mix(u, mix(u, vec2(p.x.mul(7.2), p.y.mul(6.28)), smoothstep(0.311, 0.484, abs(uv.y.sub(0.5)))), float(1).sub(smoothstep(-0.5, 0.5, dpar))));

      const rid = u.y.floor();
      const ux = u.x.add(fract(rid.mul(0.5)).mul(2).mul(0.5)).toVar();
      const s = vec2(fract(ux).sub(0.5), fract(u.y).sub(0.5));
      const ring = length(vec2(s.x.mul(0.952), s.y.add(s.x.mul(s.x).mul(0.172)).mul(1.047)));
      const enamel = smoothstep(0.31, 0.47, ring).mul(smoothstep(0.51, 0.447, ring));
      const scaleLip = smoothstep(0.11, 0.48, s.y).mul(enamel);
      base.mulAssign(float(0.76).add(sampleField(fieldTex, uv.mul(vec2(2.58, 0.896)).add(grain.b.mul(0.009))).g.mul(0.21)));
      base.assign(mix(base, vec3(0.126, 0.388, 0.342), smoothstep(-0.14, 0.45, s.y).mul(0.18)));
      base.addAssign(vec3(0.245, 0.139, 0.044).mul(scaleLip));
      const rim = smoothstep(0.42, 0.52, ring);
      const crack = smoothstep(0.254, 0.461, abs(s.x)).mul(smoothstep(-0.34, 0.32, s.y));
      const a = float(0.77).add(grain.b.mul(0.51)).sub(rim.mul(0.44)).sub(crack.mul(0.12));
      const lap = smoothstep(-0.251, 0.37, s.y).mul(smoothstep(0.488, 0.268, abs(s.x)));
      base.mulAssign(a.mul(float(0.794).add(lap.mul(0.31))));
      base.addAssign(vec3(0.027, 0.072, 0.049).mul(lap));
      n.assign(normalize(n.add(vec3(s.x, s.x.mul(0.18), s.y).mul(0.39)).add(pShift.mul(0.135))));
      gloss = float(42); hard = float(0.51);
      n.assign(normalize(n.add(vec3(s.x, 0.047, s.y).mul(scaleLip.mul(0.39).add(0.143)))));
      edge = smoothstep(0.28, 0.44, ring).mul(float(1).sub(rim)).mul(0.34);
    }

    // mat 21: scute
    {
      const is21 = smoothstep(20.5, 21.0, dmat).mul(smoothstep(21.5, 21.0, dmat));
      const groove = abs(fract(uv.x.mul(9).add(sin(uv.y.mul(13)).mul(0.27))).sub(0.5));
      const rim = smoothstep(0.13, 0.29, abs(uv.y.sub(0.5)));
      const b21 = base.toVar();
      b21.assign(mix(b21, b21.mul(0.52).add(vec3(0.047, 0.201, 0.166)), grain.x.mul(0.66)));
      b21.mulAssign(float(0.71).add(grain.z.mul(0.51)).add(rim.mul(0.28)));
      const edge21 = smoothstep(0.84, 1.0, uv.y).mul(0.73).add(smoothstep(0.431, 0.5, groove).mul(0.36));
      const bevel = smoothstep(0.571, 0.945, uv.y).mul(smoothstep(0.996, 0.82, uv.y));
      b21.mulAssign(float(0.79).add(sampleField(fieldTex, uv.mul(vec2(2.58, 0.896)).add(grain.b.mul(0.009))).g.mul(0.261)));
      b21.addAssign(vec3(0.016, 0.086, 0.077).mul(bevel));
      b21.addAssign(vec3(0.276, 0.136, 0.031).mul(smoothstep(0.845, 0.954, uv.y)).mul(smoothstep(0.999, 0.962, uv.y)));
      const hard21 = float(0.642);
      const gloss21 = float(63);
      const metal21 = float(0.54);
      base.assign(mix(base, b21, is21));
      edge = mix(edge, edge21.add(bevel.mul(0.187)), is21);
      hard = mix(hard, hard21, is21);
      gloss = mix(gloss, gloss21, is21);
      metal = mix(metal, metal21, is21);
    }

    // Simplified mat 22/29/30 membranes & fins for this phase (keeps color/shape readable)
    {
      const is22 = smoothstep(21.5, 22.0, dmat).mul(smoothstep(22.5, 22.0, dmat));
      const is29 = smoothstep(28.5, 29.0, dmat).mul(smoothstep(29.5, 29.0, dmat));
      const is30 = smoothstep(29.5, 30.0, dmat).mul(smoothstep(30.5, 30.0, dmat));

      const webBase = mix(vec3(0.01, 0.07, 0.11), vec3(0.62, 0.27, 0.08), smoothstep(0.2, 0.9, uv.y));
      base.assign(mix(base, webBase.mul(float(0.8).add(grain.g.mul(0.3))), max(is22, is30)));
      edge = mix(edge, smoothstep(0.85, 1.0, uv.y).mul(0.5), max(is22, is30));
      trans = mix(trans, float(0.28), max(is22, is30));

      const finBase = mix(vec3(0.02, 0.05, 0.1), vec3(0.06, 0.29, 0.25), smoothstep(0.1, 0.7, uv.y));
      base.assign(mix(base, finBase, is29));
      edge = mix(edge, float(0.2), is29);
      metal = mix(metal, float(0.05), is29);
    }

    // mat 23/24 horns & bronze
    {
      const isHorn = smoothstep(22.5, 23.0, dmat).mul(smoothstep(23.5, 23.0, dmat));
      const isBronze = smoothstep(23.5, 24.0, dmat).mul(smoothstep(24.5, 24.0, dmat));
      const m = max(isHorn, isBronze);
      const rings = cos(uv.y.mul(104).add(grain.g.mul(2.35)));
      const flutes = cos(uv.x.mul(136).add(grain.g.mul(5.1)));
      const b = base.mul(float(0.691).add(grain.g.mul(0.36)).add(flutes.mul(0.073)).add(rings.mul(0.049)));
      base.assign(mix(base, b, m));
      hard = mix(hard, mix(float(0.43), float(0.88), isBronze), m);
      metal = mix(metal, mix(float(0.43), float(0.92), isBronze), m);
      gloss = mix(gloss, float(59), m);
    }

    // mat 25/28 cloth/silk
    {
      const m = max(
        smoothstep(24.5, 25.0, dmat).mul(smoothstep(25.5, 25.0, dmat)),
        smoothstep(27.5, 28.0, dmat).mul(smoothstep(28.5, 28.0, dmat)),
      );
      base.assign(mix(base, base.mul(float(0.81).add(grain.z.mul(0.35))), m));
      hard = mix(hard, float(0.075), m);
      metal = mix(metal, float(0.0), m);
      trans = mix(trans, float(0.15), m);
      light = mix(light, float(0.19), m);
    }

    // mat 26 hide
    {
      const m = smoothstep(25.5, 26.0, dmat).mul(smoothstep(26.5, 26.0, dmat));
      hard = mix(hard, float(0.12), m);
      gloss = mix(gloss, float(21), m);
    }

    // mat 27 eye
    {
      const m = smoothstep(26.5, 27.0, dmat).mul(smoothstep(27.5, 27.0, dmat));
      light = mix(light, float(0.51), m);
      gloss = mix(gloss, float(65), m);
      hard = mix(hard, float(0.83), m);
    }

    const sun = normalize(SUN_DIR);
    const ndl = dot(n, sun);
    const facing = sat(dot(n, normalize(vec3(0.2, 0.6, 1.0))));
    const fres = pow(float(1).sub(facing), float(3.7));
    const sunCol = vec3(3.283, 2.127, 1.143);
    const ambience = mix(vec3(0.233, 0.18, 0.143), vec3(0.451, 0.656, 0.829), sat(float(0.46).add(n.y.mul(0.54))));
    const ao = dao;
    const shadow = sunShadowNode ? sunShadowNode(positionWorld, n) : float(1);
    const color = base
      .mul(ambience.mul(ao).add(sunCol.mul(sat(ndl.add(0.186).mul(0.866)).add(trans.mul(float(0.29).add(abs(ndl))))).mul(shadow)).add(light))
      .toVar();
    color.addAssign(mix(vec3(0.854, 0.905, 1.0), base, metal).mul(fres.mul(hard).mul(vec3(0.28, 0.44, 0.55))));
    color.addAssign(vec3(0.957, 0.571, 0.163).mul(edge).mul(0.22));
    color.addAssign(subsurface.mul(0.6));
    // Flicker-lit by its own fire breath.
    {
      const toFire = fireGlowPos.sub(positionWorld);
      const d2 = dot(toFire, toFire);
      const facingFire = sat(dot(n, normalize(toFire)).mul(0.7).add(0.3));
      color.addAssign(base.mul(vec3(2.6, 1.05, 0.28)).mul(fireGlowAmt.mul(facingFire).div(d2.mul(0.09).add(1.0))).mul(4.0));
    }
    return color;
  })();

  mat.colorNode = Fn(() => {
    If(mirrorMode.greaterThan(0.5).and(positionWorld.y.lessThan(-0.16)), () => { Discard(); });
    return result;
  })();
  (mat.userData as Record<string, unknown>).time = time;
  return mat;
}
