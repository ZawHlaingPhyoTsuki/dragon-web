// @ts-nocheck
import { MeshBasicNodeMaterial, DoubleSide } from "three/webgpu";
import { attribute, clamp, dot, float, mix, normalWorld, normalize, positionWorld, uniform, vec3, vertexColor, Discard, Fn, If } from "three/tsl";
import { SUN_DIR } from "./common.ts";
import { mirrorMode } from "../shadows.ts";
import { stoneShade } from "./surface.ts";

export function createWorldSolidMaterial(
  sunShadowNode?: any,
  fieldTex?: any,
  slateTex?: any,
): MeshBasicNodeMaterial {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  mat.colorNode = Fn(() => {
    If(mirrorMode.greaterThan(0.5).and(positionWorld.y.lessThan(-0.16)), () => { Discard(); });

    const dmat = attribute("dmat");
    const n0 = normalize(normalWorld);
    const sun = normalize(SUN_DIR);
    const shadow = sunShadowNode ? sunShadowNode(positionWorld, n0) : float(1);
    const ndl = clamp(dot(n0, sun), float(0), float(1));
    const ambient = mix(vec3(0.18, 0.22, 0.28), vec3(0.34, 0.46, 0.62), clamp(n0.y.mul(0.5).add(0.5), 0.0, 1.0));
    const base = vertexColor().rgb;

    // Stone/basalt (mat 2/3) uses terrain stone shading (facet normals, moss, runnels).
    const stoneLike = dmat.greaterThan(1.5).and(dmat.lessThan(3.5));
    const rock = (fieldTex && slateTex) ? stoneShade(slateTex, fieldTex, positionWorld, n0) : null;
    const rockN = rock ? rock.normal : n0;
    const rockNdl = clamp(dot(rockN, sun), float(0), float(1));
    const rockShadow = sunShadowNode ? sunShadowNode(positionWorld, rockN) : float(1);
    const rockLit = rock
      ? rock.color.mul(ambient.mul(0.85).add(vec3(1.25, 1.02, 0.76).mul(rockNdl).mul(rockShadow)))
      : base.mul(float(0.22).add(ndl.mul(0.95).mul(shadow)));

    // mat 2 (stone structures/keeps) tinted a bit by vertex color
    const isMat2 = dmat.greaterThan(1.5).and(dmat.lessThan(2.5));
    const mat2 = rock
      ? rock.color.mul(base.mul(1.2)).mul(ambient.mul(0.8).add(vec3(1.2, 0.98, 0.74).mul(rockNdl).mul(rockShadow)))
      : generic;
    const mat3 = rockLit;

    const genericLight = float(0.28).add(ndl.mul(0.82).mul(shadow));
    const generic = base.mul(genericLight);

    const stoneResult = isMat2.select(mat2, mat3);
    return stoneLike.select(stoneResult, generic);
  })();
  return mat;
}
