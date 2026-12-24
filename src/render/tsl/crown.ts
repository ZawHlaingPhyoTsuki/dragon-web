// @ts-nocheck
// Dragon and rider material: a port of the original Crown.hlsl Enamel().
// Material ids (dmat): 20 scales, 21 scutes, 22 wing membrane, 23 horn,
// 24 bronze, 25/28 cloth and silk, 26 hide, 27 eye, 29 fins, 30 sails,
// 31 baked rider cloth and hair, 32 baked rider skin (web port: public/data/rider.bin).
import { DataTexture, RepeatWrapping, MeshBasicNodeMaterial, DoubleSide } from "three/webgpu";
import {
  abs, attribute, cameraPosition, clamp, cos, dot, float, floor, fract, length, max, mix, normalize,
  normalWorld, positionWorld, pow, reflect, sin, texture, uniform, vec2, vec3,
  Discard, Fn, If,
} from "three/tsl";
import { mirrorMode } from "../shadows.ts";
import { SUN_DIR, ease, skyBase } from "./common.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

/** Fire-breath light: world position of the flame's hot spot and its strength (0..1). */
export const fireGlowPos = uniform(vec3(0, -9999, 0));
export const fireGlowAmt = uniform(0);

/** Dragon body frame (original C[16], C[17], AHEAD) and position (BEAST). Set each frame. */
export const crownBodyR = uniform(vec3(1, 0, 0));
export const crownBodyU = uniform(vec3(0, 1, 0));
export const crownBodyF = uniform(vec3(0, 0, 1));
export const crownBeast = uniform(vec3(0, 200, 0));

function sqr3(v: N) { return v.mul(v); }
function sat(x: N) { return clamp(x, 0.0, 1.0); }
function near(x: N, k: number) { return abs(x.sub(k)).lessThan(0.5); }
function bodyDir(v: N) { return crownBodyR.mul(v.x).add(crownBodyU.mul(v.y)).add(crownBodyF.mul(v.z)); }

export function createCrownMaterial(fieldTex: DataTexture, sunShadowNode?: any): MeshBasicNodeMaterial {
  fieldTex.wrapS = fieldTex.wrapT = RepeatWrapping;
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  const time = uniform(0);
  const field = (uv: N) => texture(fieldTex, uv);

  mat.colorNode = Fn(() => {
    If(mirrorMode.greaterThan(0.5).and(positionWorld.y.lessThan(-0.16)), () => { Discard(); });

    const uv = attribute("uv");
    const dmat = attribute("dmat");
    // daux packs (aux.xy, ao, par): WebGPU allows at most 8 vertex buffers.
    const aux = attribute("daux", "vec4");
    const uvZW = aux.xy;
    const ao = aux.z;
    const tintA = aux.w;
    const p = attribute("dlocal");
    const tint = attribute("color");

    const n = normalize(normalWorld).toVar();
    const v = normalize(cameraPosition.sub(positionWorld));
    const l = SUN_DIR;
    const base = sqr3(tint.rgb).toVar();
    const gloss = float(21).toVar();
    const hard = float(0.27).toVar();
    const metal = float(0.13).toVar();
    const trans = float(0).toVar();
    const edge = float(0).toVar();
    const light = float(0).toVar();
    const grain = field(p.xz.add(p.y.mul(vec2(0.826, -0.329))).mul(0.131));
    const pShift = bodyDir(grain.rgb.sub(0.5));
    const subsurface = vec3(0, 0, 0).toVar();
    const forward = sat(dot(v.negate(), l));
    const membrane = float(0).toVar();
    const skinDetail = field(uv.mul(vec2(2.58, 0.896)).add(grain.b.mul(0.009)));

    If(near(dmat, 20), () => {
      const u = uv.mul(vec2(26, 19)).toVar();
      If(near(tintA, 1), () => { u.assign(vec2(uv.x.mul(36), uv.y.mul(5.68))); });
      If(near(tintA, 2), () => { u.assign(uv.mul(uvZW).mul(7.37)); });
      If(near(tintA, 3), () => { u.assign(vec2(uv.x.mul(32), uv.y.mul(6))); });
      If(near(tintA, 0), () => { u.assign(mix(u, vec2(p.x.mul(7.2), p.y.mul(6.28)), ease(0.311, 0.484, abs(uv.y.sub(0.5))))); });
      const rid = floor(u.y);
      const s = vec2(fract(u.x.add(fract(rid.mul(0.5)))), fract(u.y)).sub(0.5);
      const ring = length(vec2(s.x.mul(0.952), s.y.add(s.x.mul(s.x).mul(0.172)).mul(1.047)));
      const enamel = ease(0.31, 0.47, ring).mul(ease(0.51, 0.447, ring));
      const scaleLip = ease(0.11, 0.48, s.y).mul(enamel);
      base.mulAssign(float(0.76).add(skinDetail.g.mul(0.21)));
      base.assign(mix(base, vec3(0.126, 0.388, 0.342), ease(-0.14, 0.45, s.y).mul(0.18)));
      base.addAssign(vec3(0.245, 0.139, 0.044).mul(scaleLip));
      const rim = ease(0.42, 0.52, ring);
      const crack = ease(0.254, 0.461, abs(s.x)).mul(ease(-0.34, 0.32, s.y));
      const a = float(0.77).add(grain.b.mul(0.51)).sub(rim.mul(0.44)).sub(crack.mul(0.12));
      const lap = ease(-0.251, 0.37, s.y).mul(ease(0.488, 0.268, abs(s.x)));
      base.mulAssign(a.mul(float(0.794).add(lap.mul(0.31))));
      base.addAssign(vec3(0.027, 0.072, 0.049).mul(lap));
      n.assign(normalize(n.add(bodyDir(vec3(s.x, s.x.mul(0.18), s.y).mul(0.39))).add(pShift.mul(0.135))));
      gloss.assign(42); hard.assign(0.51);
      n.assign(normalize(n.add(bodyDir(vec3(s.x, 0.047, s.y)).mul(scaleLip.mul(0.39).add(0.143)))));
      edge.assign(ease(0.28, 0.44, ring).mul(float(1).sub(rim)).mul(0.34));
    });

    If(near(dmat, 21), () => {
      const groove = abs(fract(uv.x.mul(9).add(sin(uv.y.mul(13)).mul(0.27))).sub(0.5));
      const rim = ease(0.13, 0.29, abs(uv.y.sub(0.5)));
      base.assign(mix(base, base.mul(0.52).add(vec3(0.047, 0.201, 0.166)), grain.x.mul(0.66)));
      base.mulAssign(float(0.71).add(grain.z.mul(0.51)).add(rim.mul(0.28)));
      edge.assign(ease(0.84, 1, uv.y).mul(0.73).add(ease(0.431, 0.5, groove).mul(0.36)));
      const bevel = ease(0.571, 0.945, uv.y).mul(ease(0.996, 0.82, uv.y));
      base.mulAssign(float(0.79).add(skinDetail.g.mul(0.261)));
      base.addAssign(vec3(0.016, 0.086, 0.077).mul(bevel));
      base.addAssign(vec3(0.276, 0.136, 0.031).mul(ease(0.845, 0.954, uv.y)).mul(ease(0.999, 0.962, uv.y)));
      edge.addAssign(bevel.mul(0.187));
      hard.assign(0.642); gloss.assign(63); metal.assign(0.54);
    });

    If(near(dmat, 22), () => {
      // Wing membrane: veins, translucent cells, pigment bands and a golden selvedge.
      const a = uv.x;
      const q = uv.y;
      const f = fract(a);
      const f0 = abs(f.sub(0.5)).mul(2);
      const skin = field(vec2(a.mul(0.17), q.mul(0.56)).add(grain.r.mul(0.047)));
      const vein = abs(fract(a.mul(16).add(skin.r.mul(1.82)).add(sin(q.mul(8).add(a)).mul(0.36))).sub(0.5));
      const trace = ease(0.47, 0.497, vein).mul(ease(0.31, 0.78, skin.g));
      const stria = cos(q.add(skin.r.mul(0.032)).mul(157).add(cos(a.mul(7.7))));
      const rim = ease(0.73, 1, f0);
      const band = q.add(cos(a.mul(6.283)).mul(0.079)).add(skin.r.sub(0.5).mul(0.035)).add(sin(a.mul(16.7)).mul(0.025));
      const blue = mix(vec3(0.008, 0.045, 0.092), vec3(0.026, 0.298, 0.264), sat(q.add(skin.g.mul(0.26)).sub(rim.mul(0.45))));
      const copper = mix(vec3(0.231, 0.037, 0.015), vec3(0.698, 0.236, 0.042), sat(q.mul(1.436).sub(0.244).add(skin.r.sub(0.5).mul(0.39))));
      const region = ease(0.36, 0.65, a.add(skin.r.mul(0.21))).mul(ease(0.165, 0.45, q));
      base.assign(mix(blue, copper, region.mul(0.95)));
      const ink = ease(0.689, 0.727, band).mul(ease(0.931, 0.853, band));
      const gold = ease(0.016, 0.002, abs(band.sub(0.692))).add(ease(0.011, 0.002, abs(band.sub(0.91))));
      base.assign(mix(base, blue.mul(0.55), ink.mul(0.94)));
      base.assign(mix(base, vec3(0.874, 0.54, 0.169), sat(gold).mul(0.72)));
      const o = length(vec2(f.sub(0.5).mul(1.22), q.sub(0.735).mul(2.37)));
      const scaleMark = ease(0.151, 0.109, o).mul(ease(0.052, 0.108, o));
      base.assign(mix(base, vec3(0.762, 0.452, 0.114), scaleMark.mul(0.83)));
      base.assign(mix(base, vec3(0.084, 0.462, 0.404), ease(0.089, 0.071, o)));
      base.assign(mix(base, blue.mul(0.45), ease(0.856, 0.988, q)));
      base.mulAssign(float(0.662).add(skin.g.mul(0.59)).sub(rim.mul(0.34)).sub(trace.mul(0.31)).add(stria.mul(0.062)));
      const bristle = abs(fract(a.mul(45).add(sin(q.mul(2).add(a)).mul(3)).add(skin.r.mul(1.92))).sub(0.5));
      base.mulAssign(float(1).sub(ease(0.349, 0.48, bristle).mul(ease(0.15, 0.31, q)).mul(ease(0.88, 0.68, q)).mul(0.34)));
      const bal = field(uv.mul(vec2(0.21, 0.92)).add(skin.r.mul(0.08))).g;
      const cells = ease(0.058, 0.005, abs(bal.sub(0.43).add(skin.b.mul(0.08))));
      base.mulAssign(float(0.728).add(bal.mul(0.34)).add(grain.x.mul(0.18)).sub(cells.mul(0.19)));
      const freckles = ease(0.695, 0.748, grain.b).mul(ease(0.22, 0.5, q)).mul(ease(0.94, 0.86, q));
      base.assign(mix(base, vec3(0.982, 0.621, 0.171), freckles.mul(0.46)));
      base.assign(mix(base, vec3(0.031, 0.022, 0.019), ease(0.945, 1, f0)));
      n.assign(normalize(n.add(pShift.mul(0.13))));
      // Pigment runs down the tensile cords. Each translucent cell has a thin
      // corona, branched capillaries and a scalloped golden selvedge.
      const core = ease(0.049, 0.318, q).mul(ease(0.978, 0.899, q)).mul(ease(0.95, 0.22, f0));
      const cellUv = vec2(a.sub(0.5).mul(7.19), q.mul(8.7))
        .add(vec2(sin(q.mul(21.4).add(a.mul(2.14))), sin(a.mul(14.21).sub(q.mul(4.2)))).mul(0.32))
        .add(skin.rg.mul(0.54));
      const hcell = fract(cellUv).sub(0.5);
      const t1 = abs(fract(cellUv.x.add(abs(hcell.y).mul(0.31))).sub(0.5));
      const t2 = abs(fract(cellUv.y.add(hcell.x.mul(0.43))).sub(0.5));
      const vein2 = ease(0.384, 0.477, max(t1, t2)).mul(ease(0.19, 0.603, skinDetail.g));
      const spiral = abs(fract(a.mul(3.1).add(sin(q.mul(4.2).sub(a.mul(3.1))).mul(0.44)).add(skin.r.mul(0.38))).sub(0.5));
      const branches = ease(0.436, 0.496, spiral).mul(ease(0.524, 0.113, q));
      const thin = ease(0.194, 0.734, q.add(skin.b.sub(0.5).mul(0.24)));
      const inkBlue = vec3(0.005, 0.042, 0.069);
      base.assign(mix(base, inkBlue, branches.mul(0.73).add(vein2.mul(0.22))));
      base.assign(mix(base, vec3(0.984, 0.248, 0.028), core.mul(thin).mul(float(1).sub(ink)).mul(0.42)));
      const mark = ease(0.113, 0.089, abs(spiral.sub(0.262))).mul(ease(0.688, 0.792, q)).mul(ease(0.923, 0.817, q));
      const chips = ease(0.831, 0.93, skinDetail.b.add(skin.g.mul(0.14)));
      const thread = ease(0.036, 0.004, abs(o.sub(0.194))).mul(ease(0.54, 0.7, q));
      edge.assign(gold.mul(0.61).add(thread.mul(0.65)).add(ease(0.897, 1, q).mul(0.582)).add(mark.mul(0.21)));
      base.addAssign(vec3(0.531, 0.331, 0.105).mul(chips.mul(0.47).add(edge.mul(0.23))).mul(ease(0.12, 0.62, q)));
      base.addAssign(vec3(0.032, 0.078, 0.092).mul(ink));
      const warp = bodyDir(vec3(skinDetail.x.sub(0.5).mul(0.13), stria.mul(0.04), skinDetail.y.sub(0.5).mul(0.106)));
      n.assign(normalize(n.add(warp).add(bodyDir(vec3(hcell.x.mul(0.117), 0, hcell.y.mul(0.082))).mul(core))));
      trans.assign(float(1).sub(rim.mul(0.95)).mul(ease(0.04, 0.43, q)).mul(0.41));
      gloss.assign(21); hard.assign(0.146); metal.assign(0.093);
      membrane.assign(float(0.43).add(thin.mul(0.74)).mul(float(0.34).add(core.mul(0.8))).mul(float(1).sub(rim.mul(0.81))).mul(ease(0.061, 0.303, q)));
      const thickness = float(1).sub(trace.mul(0.81)).mul(float(1).sub(vein2.mul(0.53))).mul(float(1).sub(branches.mul(0.65)));
      const blood = mix(vec3(0.988, 0.263, 0.018), vec3(0.039, 0.237, 0.274), sat(ink.add(ease(0.37, 0.13, q))));
      subsurface.assign(blood.mul(thickness).mul(membrane).mul(float(0.129).add(pow(forward, 3.25).mul(0.91))));
      subsurface.addAssign(vec3(0.94, 0.503, 0.051).mul(edge.add(scaleMark.mul(0.216))).mul(float(0.27).add(pow(forward, 5).mul(0.36))));
      edge.assign(gold.mul(0.81).add(ease(0.89, 1, q).mul(0.53)));
    });

    If(near(dmat, 23).or(near(dmat, 24)), () => {
      const flutes = cos(uv.x.mul(136).add(grain.g.mul(5.1)));
      const rings = cos(uv.y.mul(104).add(grain.g.mul(2.35)));
      base.mulAssign(float(0.691).add(grain.g.mul(0.36)).add(flutes.mul(0.073)).add(rings.mul(0.049)));
      base.assign(mix(base, base.mul(vec3(0.63, 0.427, 0.28)), ease(0.29, 0.061, uv.y).mul(0.744)));
      base.mulAssign(float(0.89).add(ease(0.23, 0.58, grain.z).mul(0.18)));
      const bronze = near(dmat, 24);
      hard.assign(bronze.select(float(0.88), float(0.43)));
      metal.assign(bronze.select(float(0.92), float(0.43)));
      gloss.assign(59);
      n.assign(normalize(n.add(pShift.mul(0.075))));
    });

    If(near(dmat, 25).or(near(dmat, 28)), () => {
      hard.assign(0.075); metal.assign(0); trans.assign(0.36);
      const symbol = abs(abs(uv.x.sub(0.5)).add(abs(uv.y.sub(0.44)).mul(0.56)).sub(0.21));
      If(near(dmat, 25).and(tint.r.greaterThan(0.58)).and(p.z.lessThan(0)), () => {
        base.assign(mix(base, vec3(1, 0.58, 0.115), ease(0.018, 0.006, symbol)));
      });
      base.mulAssign(float(0.81).add(grain.z.mul(0.35)));
      light.assign(0.19);
    });

    If(near(dmat, 26), () => { hard.assign(0.12); gloss.assign(21); });
    // Baked rider: matte, so black clothes and hair stay black instead of washing out to grey.
    const rider = dmat.greaterThan(30.5);
    If(near(dmat, 31), () => { hard.assign(0.03); gloss.assign(12); metal.assign(0); trans.assign(0.05); });
    If(near(dmat, 32), () => { hard.assign(0.09); gloss.assign(18); metal.assign(0); trans.assign(0.12); });
    If(near(dmat, 27), () => { light.assign(0.51); gloss.assign(65); hard.assign(0.83); });

    If(near(dmat, 29), () => {
      base.assign(mix(vec3(0.018, 0.039, 0.102), vec3(0.039, 0.304, 0.263), ease(0.076, 0.634, uv.y)));
      const vv = uv.y.add(sin(uv.x.mul(25)).mul(0.119));
      base.assign(mix(base, vec3(0.684, 0.254, 0.041), ease(0.58, 0.71, vv).mul(ease(1.05, 0.91, vv))));
      const shafts = abs(fract(uv.x.mul(15.2).add(sin(uv.y.mul(4.36)).mul(0.32))).sub(0.5));
      const serration = cos(uv.x.mul(73.32).add(uv.y.mul(8)).add(grain.r.mul(2)));
      base.mulAssign(float(0.661).add(grain.g.mul(0.49)).add(serration.mul(0.071)).sub(ease(0.391, 0.475, shafts).mul(0.45)));
      const margin = ease(0.934, 0.99, uv.y).add(ease(0.141, 0.012, abs(vv.sub(0.624))).mul(0.516));
      base.assign(mix(base, vec3(0.64, 0.356, 0.069), sat(margin)));
      n.assign(normalize(n.add(bodyDir(vec3(serration.mul(0.13), 0, shafts.sub(0.25).mul(0.63))))));
      const vane = ease(0.67, 0.37, vv).mul(ease(0.04, 0.26, vv));
      base.assign(mix(base, vec3(0.017, 0.146, 0.146).mul(float(0.37).add(grain.b.mul(0.82))), vane.mul(0.51)));
      trans.assign(0.218); edge.assign(float(0.057).add(margin.mul(0.26))); hard.assign(0.136);
    });

    If(near(dmat, 30), () => {
      const lip = ease(0.29, 0.47, abs(uv.x.sub(0.5)));
      base.assign(mix(vec3(0.102, 0.46, 0.376), vec3(1, 0.472, 0.044), ease(0.26, 0.84, uv.y)));
      base.assign(mix(base, vec3(0.886, 0.591, 0.193), lip));
      hard.assign(0.32); trans.assign(0.79); gloss.assign(38);
      edge.assign(lip.mul(0.73).add(uv.y.mul(0.74)));
      subsurface.assign(vec3(0.861, 0.506, 0.167).mul(uv.y.mul(0.193)));
    });

    const sh = sunShadowNode ? sunShadowNode(positionWorld, n) : float(1);
    const ndl = dot(n, l);
    const twoSided = near(dmat, 22).or(near(dmat, 29));
    const facing = sat(twoSided.select(abs(dot(n, v)), dot(n, v)));
    const fres = pow(float(1).sub(facing), 3.7);
    const sun = vec3(3.283, 2.127, 1.143);
    const ambience = mix(vec3(0.233, 0.18, 0.143), vec3(0.451, 0.656, 0.829), sat(n.y.mul(0.54).add(0.46)));
    const color = base.mul(ambience.mul(ao).add(sun.mul(sh).mul(sat(ndl.add(0.186).mul(0.866)).add(trans.mul(abs(ndl).add(0.29))))).add(light)).toVar();
    const h = normalize(v.add(l));
    const sheen = pow(sat(dot(n, h)), gloss);
    color.addAssign(mix(vec3(0.854, 0.905, 1), base, metal).mul(sun.mul(sheen.mul(hard).mul(sh)).add(vec3(0.28, 0.44, 0.55).mul(fres.mul(hard)))));
    color.addAssign(vec3(0.957, 0.571, 0.163).mul(edge).mul(sh.mul(0.261).add(0.071)));
    color.addAssign(vec3(1, 0.72, 0.34).mul(pow(float(1).sub(facing), 3)).mul(sat(ndl.add(0.14)).mul(0.47).add(0.044)).mul(sh).mul(rider.select(float(0.12), float(1))));
    const skyRim = pow(float(1).sub(facing), 3.9).mul(ease(-0.59, 0.78, n.y));
    color.addAssign(mix(vec3(0.054, 0.118, 0.131), vec3(0.088, 0.142, 0.178), ease(108, 6, crownBeast.y)).mul(skyRim).mul(float(1).sub(sh)).mul(rider.select(float(0.2), float(1))));
    const sunSide = sat(dot(n, l).mul(0.74).add(0.54));
    const wetland = ease(922, 998, crownBeast.z).mul(ease(1694, 1493, crownBeast.z)).mul(ease(97, 31, crownBeast.y));
    const rimGold = mix(vec3(1.633, 0.764, 0.168), vec3(0.18, 0.786, 1.016), wetland);
    If(near(dmat, 20).or(near(dmat, 21)), () => {
      const r = reflect(v.negate(), n);
      const facingSky = ease(-0.09, 0.37, r.y);
      const jewel = cos(facing.mul(8.51).add(n.y.mul(2.771)).add(grain.z.mul(0.71))).mul(0.5).add(0.5);
      const sheenTint = mix(vec3(0.061, 0.096, 0.26), vec3(0.021, 0.247, 0.201), jewel);
      const roughness = float(0.68).add(grain.y.mul(0.45));
      color.mulAssign(float(0.877).add(skinDetail.r.mul(0.096)));
      color.addAssign(sheenTint.mul(fres.mul(0.77).add(0.209)).mul(facingSky.mul(0.71).add(0.39)).mul(ao).mul(roughness));
      color.addAssign(skyBase(r).mul(fres.mul(0.093).add(0.027)).mul(facingSky).mul(sh.mul(0.69).add(0.23)).mul(ao));
      const glossEdge = pow(sat(dot(n, h)), 94).mul(sh);
      color.addAssign(vec3(1.31, 0.718, 0.29).mul(glossEdge).mul(roughness));
      const backRim = pow(float(1).sub(facing), 2.7).mul(forward.mul(0.75).add(0.26));
      color.addAssign(rimGold.mul(backRim).mul(sunSide.add(0.42)).mul(sh.mul(0.79).add(0.122)));
      color.addAssign(vec3(0.028, 0.116, 0.093).mul(edge).mul(sh.mul(0.39).add(0.68)));
    });
    If(near(dmat, 23).or(near(dmat, 24)).or(near(dmat, 29)).or(near(dmat, 30)), () => {
      color.addAssign(rimGold.mul(sh.mul(0.49).add(0.09)).mul(sunSide.mul(0.92).add(0.18)).mul(edge.mul(0.25).add(fres))
        .mul(near(dmat, 29).select(float(0.223), float(1))));
    });
    If(near(dmat, 29), () => { color.mulAssign(vec3(0.754, 0.872, 0.863)); });
    color.addAssign(subsurface.mul(sh.mul(0.844).add(0.36)));
    If(near(dmat, 22), () => {
      color.addAssign(vec3(0.021, 0.064, 0.099).mul(membrane).mul(wetland).add(rimGold.mul(fres).mul(sh.mul(0.45).add(0.86)).mul(0.162)));
    });
    // Flicker-lit by its own fire breath (web port addition).
    {
      const toFire = fireGlowPos.sub(positionWorld);
      const d2 = dot(toFire, toFire);
      const facingFire = sat(dot(n, normalize(toFire)).mul(0.7).add(0.3));
      color.addAssign(base.mul(vec3(2.6, 1.05, 0.28)).mul(fireGlowAmt.mul(facingFire).div(d2.mul(0.09).add(1.0))).mul(4.0));
    }
    return color;
  })();
  (mat.userData as Record<string, unknown>).time = time;
  return mat;
}
