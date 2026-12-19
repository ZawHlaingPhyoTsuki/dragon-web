// @ts-nocheck
import { MeshBasicNodeMaterial, DoubleSide } from "three/webgpu";
import {
  abs, attribute, clamp, cos, dot, float, Fn, If, Discard,
  mix, normalize, positionLocal, sin, texture, uniform, vec2, vec3, vec4,
  instancedBufferAttribute, cameraPosition, length, screenCoordinate,
} from "three/tsl";
import { SUN_DIR, ease, igrain } from "./common.ts";
import { GROVE_FADE_FAR_END, GROVE_FADE_FAR_START, GROVE_FADE_NEAR_END, GROVE_FADE_NEAR_START, GROVE_IMPOSTOR } from "../../world/grove.ts";

/** 1 while the tree should be drawn as a mesh, 0 once handed over to its billboard. */
export const groveLod = uniform(1);

export function createGroveNearMaterial(leavesTex: any, originAttr: any, tintAttr: any, seedAttr: any): MeshBasicNodeMaterial {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  const time = uniform(0);
  (mat as any).timeUniform = time;

  const iOrigin = instancedBufferAttribute(originAttr);
  const iTint = instancedBufferAttribute(tintAttr);
  const iSeed = instancedBufferAttribute(seedAttr);

  mat.positionNode = Fn(() => {
    const p = positionLocal.xyz.toVar();
    const a = iTint.w;
    const c = cos(a);
    const s = sin(a);
    const rx = p.x.mul(c).sub(p.z.mul(s));
    const rz = p.x.mul(s).add(p.z.mul(c));
    p.x.assign(rx); p.z.assign(rz);

    const leaf = attribute("dmat").greaterThan(0.5);
    const wave = sin(p.x.add(iOrigin.x).mul(0.248).add(time.mul(1.89)).add(p.z.add(iOrigin.z).mul(0.13)));
    const sway = clamp(p.y.sub(2.0).div(16.0), float(0), float(1)).mul(leaf.select(float(1), float(0.2))).mul(iOrigin.w);
    p.x.addAssign(wave.mul(0.147).mul(sway));
    p.z.addAssign(wave.mul(0.081).mul(sway));
    p.y.addAssign(sin(time.mul(3.172).add(p.x.mul(0.816)).add(p.z.mul(0.6))).mul(0.126).mul(leaf.select(float(1), float(0))));

    return iOrigin.xyz.add(p.mul(iOrigin.w));
  })();

  const nNode = Fn(() => {
    const n = attribute("normal").xyz.toVar();
    const a = iTint.w;
    const c = cos(a); const s = sin(a);
    const rx = n.x.mul(c).sub(n.z.mul(s));
    const rz = n.x.mul(s).add(n.z.mul(c));
    n.x.assign(rx); n.z.assign(rz);
    return normalize(n);
  })();
  mat.normalNode = nNode;

  mat.colorNode = Fn(() => {
    const uv = attribute("uv");
    const dmat = attribute("dmat");
    const isLeaf = dmat.greaterThan(0.5);
    const leaf = texture(leavesTex, uv);
    If(isLeaf.and(leaf.a.lessThan(0.38)), () => { Discard(); });
    // Original Tree(): dithered fade out as the billboard takes over.
    const lod = ease(GROVE_FADE_NEAR_END, GROVE_FADE_NEAR_START, length(cameraPosition.sub(iOrigin.xyz)));
    If(groveLod.greaterThan(0.5).and(lod.lessThan(igrain(screenCoordinate))), () => { Discard(); });


    const n = nNode;
    const ndl = clamp(dot(n, SUN_DIR), float(0), float(1));
    const back = clamp(dot(n.negate(), SUN_DIR).mul(0.4).add(0.47), float(0), float(1));
    const ambient = mix(vec3(0.24, 0.28, 0.33), vec3(0.40, 0.43, 0.54), clamp(n.y.mul(0.5).add(0.5), 0, 1));
    const sun = vec3(2.2, 1.5, 0.8).mul(ndl.mul(0.65).add(back.mul(0.18)).mul(0.6).add(0.22));
    const base = attribute("color").rgb.mul(iTint.rgb);
    const col = base.mul(base);
    const barkCol = col.mul(ambient.mul(0.7).add(sun.mul(0.4)));
    const leafCol = col.mul(ambient.mul(0.8).add(sun)).mul(float(0.55).add(leaf.r.mul(0.6)));
    return isLeaf.select(leafCol, barkCol);
  })();

  return mat;
}

export function createGroveFarMaterial(mapleTex: any, firTex: any, originAttr: any, tintAttr: any, seedAttr: any): MeshBasicNodeMaterial {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  const time = uniform(0);
  (mat as any).timeUniform = time;

  const iOrigin = instancedBufferAttribute(originAttr);
  const iTint = instancedBufferAttribute(tintAttr);
  const iSeed = instancedBufferAttribute(seedAttr);

  mat.positionNode = Fn(() => {
    const local = positionLocal.xyz.toVar();
    const kindFir = iSeed.x.greaterThan(1.5);
    const w = mix(float(23), float(12.4), kindFir.select(float(1), float(0))).mul(iOrigin.w);
    const h = mix(float(19.72), float(26), kindFir.select(float(1), float(0))).mul(iOrigin.w);
    const p = iOrigin.xyz.toVar();
    const off = vec3(local.x.mul(w), local.y.mul(h), local.z.mul(w)).toVar();
    const wind = sin(p.x.mul(0.248).add(time.mul(1.89)).add(p.z.mul(0.13)));
    off.x.addAssign(local.y.mul(wind).mul(0.27));
    p.addAssign(off);
    return p;
  })();

  mat.colorNode = Fn(() => {
    const uv = attribute("uv");
    const kindFir = iSeed.x.greaterThan(1.5);
    const aMaple = texture(mapleTex, uv);
    const aFir = texture(firTex, uv);
    const a = kindFir.select(aFir, aMaple);
    If(a.a.lessThan(0.38), () => { Discard(); });
    // Original Stand(): a near tree's billboard fades in (dithered) as its mesh fades out.
    const impostor = iSeed.z.lessThan(GROVE_IMPOSTOR + 0.5);
    const fadeIn = ease(GROVE_FADE_FAR_START, GROVE_FADE_FAR_END, length(cameraPosition.sub(iOrigin.xyz)));
    If(impostor.and(fadeIn.lessThan(igrain(screenCoordinate))), () => { Discard(); });


    const n = normalize(vec3(0, 1, 0.2));
    const ndl = clamp(dot(n, SUN_DIR), float(0), float(1));
    const ambient = vec3(0.34, 0.38, 0.44);
    const sun = vec3(1.8, 1.25, 0.72).mul(ndl.mul(0.45).add(0.35));
    const base = iTint.rgb;
    const col = base.mul(base);
    return col.mul(ambient.add(sun)).mul(float(0.5).add(a.r.mul(0.7)));
  })();

  return mat;
}
