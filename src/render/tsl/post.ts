// @ts-nocheck
import { MeshBasicNodeMaterial } from "three/webgpu";
import {
  abs, clamp, dot, float, Fn, max, mix, normalize, pow, screenUV, texture, uniform, vec2, vec3, vec4,
  cameraNear, cameraFar, cameraPosition, positionWorld,
} from "three/tsl";
import { perspectiveDepthToViewZ } from "three/tsl";
import { SUN_DIR, skyBase } from "./common.ts";

export function createPostMaterial(sceneTex: any, depthTex: any) {
  const mat = new MeshBasicNodeMaterial();
  const enableFog = uniform(1);
  const enableGrade = uniform(1);
  const time = uniform(0);
  (mat as any).enableFog = enableFog;
  (mat as any).enableGrade = enableGrade;
  (mat as any).timeUniform = time;

  const uv = screenUV;

  const grade = Fn(([rgb]) => {
    // Grade curve (ported compactly from Air.hlsl Grade)
    const x = max(rgb.mul(0.927).sub(0.0086), vec3(0));
    const y = x.mul(x.mul(2.07).add(0.037)).div(x.mul(x.mul(2.059).add(0.624)).add(0.159));
    const c = clamp(y, vec3(0), vec3(1)).toVar();
    // saturation/contrast-ish tweaks
    const luma = dot(c, vec3(0.22, 0.68, 0.10));
    c.assign(mix(vec3(luma), c, float(1.032)));
    c.assign(pow(clamp(c, vec3(0), vec3(1)), vec3(0.486, 0.478, 0.462)));
    const deep = vec3(0.009, 0.031, 0.057);
    c.assign(c.mul(vec3(1.012, 1.003, 0.993)).add(deep.mul(clamp(float(1).sub(c.g.mul(1.26)), float(0), float(1)).mul(clamp(float(1).sub(c.g.mul(1.26)), float(0), float(1))))));
    const value = dot(c, vec3(0.246, 0.66, 0.094));
    c.addAssign(c.sub(0.46).mul(0.042).mul(clamp(value.sub(0.025).div(0.235), float(0), float(1))).mul(clamp(float(1).sub(value).div(0.21), float(0), float(1))));
    c.assign(mix(c, vec3(value), clamp(value.sub(0.79).div(0.196), float(0), float(1)).mul(0.098)));
    c.addAssign(vec3(0.018, 0.006, -0.013).mul(clamp(c.r.sub(0.46).div(0.42), float(0), float(1))));
    return clamp(c, vec3(0), vec3(1));
  });

  mat.colorNode = Fn(() => {
    const scene = texture(sceneTex, uv).rgb.toVar();
    const d = texture(depthTex, uv).x;

    // Fog/haze (compact Atmosphere port; no god-rays, no DOF)
    const viewZ = perspectiveDepthToViewZ(d, cameraNear, cameraFar);
    const dist = viewZ.negate().toVar(); // positive distance in view units

    // Approximate ray dir from screen uv for sky tint (good enough for fog color)
    const rayDir = normalize(vec3(uv.x.sub(0.5).mul(2.0), uv.y.sub(0.5).mul(1.0), float(-1.0)));
    const air = skyBase(rayDir);

    const fogOn = enableFog.greaterThan(0.5);
    const pY = cameraPosition.y.add(rayDir.y.mul(dist)); // rough
    const ground = max(float(0), pY.add(cameraPosition.y).mul(-0.0012)).exp();
    const mist = clamp(pY.sub(2.0).div(188.0).negate().add(1.0), float(0), float(1)).mul(clamp(dist.sub(1150.0).div(-890.0).negate(), float(0), float(1)));
    const depthFog = dist.mul(float(0.000112).add(ground.mul(0.000336))).add(mist.mul(0.06));
    const extinction = vec3(depthFog.mul(1.0), depthFog.mul(0.905), depthFog.mul(0.833)).negate().exp();
    const cosSun = clamp(dot(normalize(rayDir), SUN_DIR), float(0), float(1));
    const horizon = mix(vec3(0.112, 0.287, 0.464), vec3(0.64, 0.471, 0.312), pow(cosSun, float(4.93))).toVar();
    horizon.assign(mix(horizon, air, clamp(dist.sub(1600.0).div(8750.0), float(0), float(1)).mul(0.8)));

    const fogged = mix(horizon, scene, extinction);
    const outColor = fogOn.select(mix(scene, fogged, clamp(dist.div(20000.0), float(0), float(1)).mul(0.0).add(1.0)), scene).toVar();

    // Don't fog sky/background too weirdly: if depth near far plane, keep scene mostly
    const isSky = d.greaterThan(0.999999);
    outColor.assign(isSky.select(scene, fogged));

    const graded = enableGrade.greaterThan(0.5).select(grade(fogOn.select(outColor, scene)), fogOn.select(outColor, scene));
    return vec4(graded, 1.0);
  })();

  return mat;
}
