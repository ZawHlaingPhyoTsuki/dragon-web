// @ts-nocheck
// Full-screen atmosphere and grade, ported from the original Air.hlsl
// Atmosphere() and Grade(). Input is the linear HDR scene (half float);
// output is the graded, display-encoded image.
//
// Left out for now: volumetric clouds (Vapor 3D noise is approximated with
// the 2D Grain field), contact shadows, shadow-map shafts (shade = 1 unless
// ?shadows=1 is used for the scene), bloom and depth of field.
import { MeshBasicNodeMaterial, Vector3 } from "three/webgpu";
import {
  abs, clamp, dot, exp, float, Fn, If, int, Loop, max, min, mix, normalize, pow, screenUV,
  sRGBTransferEOTF, texture, uniform, vec2, vec3, vec4, perspectiveDepthToViewZ,
} from "three/tsl";
import { SUN_DIR, ease, skyBase, skyTime } from "./common.ts";

export function createPostMaterial(sceneTex: any, depthTex: any, fieldTex: any) {
  const mat = new MeshBasicNodeMaterial();
  const enableFog = uniform(1);
  const enableGrade = uniform(1);
  /** Ray-march steps for the sun in-scattering (original: 10 High, 14 Ultra). 0 = off. */
  const steps = uniform(8);
  // Main camera (the post pass itself uses an orthographic camera).
  const eye = uniform(new Vector3());
  const col0 = uniform(new Vector3(1, 0, 0));
  const col1 = uniform(new Vector3(0, 1, 0));
  const col2 = uniform(new Vector3(0, 0, 1));
  const invP = uniform(vec2(1, 1)); // 1 / projection[0], 1 / projection[5]
  const near = uniform(0.32);
  const far = uniform(24500);
  Object.assign(mat, { enableFog, enableGrade, steps, eye, col0, col1, col2, invP, near, far });

  const noise0 = (uv) => texture(fieldTex, uv).level(float(0));
  // Original canopyLight(): the wind-sheared cloud gap that modulates the sun.
  const canopyLight = (p) => {
    const x = p.xz.sub(SUN_DIR.xz.mul(p.y.div(SUN_DIR.y))).mul(vec2(0.00026, 0.00021)).add(vec2(float(0.423).sub(skyTime.mul(0.00042)), 0.143));
    const a = noise0(x);
    return ease(0.349, 0.605, a.x.mul(0.82).add(a.y.mul(0.18)));
  };

  // Original Grade() curve and colour treatment.
  const grade = Fn(([rgbIn, uv]) => {
    const c = rgbIn.toVar();
    const summit = ease(271, 551, eye.y);
    const skyHigh = ease(500, 649, eye.y);
    const nearWater = ease(158, 14, eye.y).mul(ease(839, 994, eye.z)).mul(ease(1690, 1480, eye.z)).mul(ease(245, 81, abs(eye.x)));
    c.mulAssign(mix(vec3(1.004, 1.021, 1.052), vec3(1.049, 0.996, 0.938), skyHigh));
    c.mulAssign(mix(vec3(1, 1, 1), vec3(0.944, 1.073, 1.16), nearWater));
    const d = uv.sub(0.5);
    c.mulAssign(float(1).sub(dot(d, d).mul(0.69)));
    // curve()
    const x = max(c.mul(0.927).sub(0.0086), vec3(0));
    c.assign(clamp(x.mul(x.mul(2.07).add(0.037)).div(x.mul(x.mul(2.059).add(0.624)).add(0.159)), 0, 1));
    c.assign(mix(vec3(dot(c, vec3(0.22, 0.68, 0.1))), c, 1.032));
    c.assign(pow(clamp(c, 0, 1), vec3(0.486, 0.478, 0.462)));
    const deep = vec3(0.009, 0.031, 0.057);
    const lowG = float(1).sub(clamp(c.g.mul(1.26), 0, 1));
    c.assign(c.mul(vec3(1.012, 1.003, 0.993)).add(deep.mul(lowG.mul(lowG))));
    const value = dot(c, vec3(0.246, 0.66, 0.094));
    c.addAssign(c.sub(0.46).mul(0.042).mul(ease(0.025, 0.26, value)).mul(ease(1, 0.79, value)));
    c.assign(mix(c, vec3(value), ease(0.79, 0.986, value).mul(0.098)));
    c.addAssign(vec3(0.018, 0.006, -0.013).mul(ease(0.46, 0.88, c.r)));
    return clamp(c, 0, 1);
  });

  mat.colorNode = Fn(() => {
    const uv = screenUV;
    const color = texture(sceneTex, uv).rgb.toVar();
    const raw = texture(depthTex, uv).x;
    // World ray through this pixel, from the main camera's real matrices
    // (the flight camera mirrors its basis and negates projection X).
    const ndc = vec2(uv.x.mul(2).sub(1), float(1).sub(uv.y.mul(2)));
    const viewRay = vec3(ndc.x.mul(invP.x), ndc.y.mul(invP.y), -1);
    const ray = col0.mul(viewRay.x).add(col1.mul(viewRay.y)).add(col2.mul(viewRay.z));
    const dir = normalize(ray);
    const viewZ = perspectiveDepthToViewZ(raw, near, far).negate();
    const dist = viewZ.mul(ray.length()).toVar();
    const isSky = raw.greaterThan(0.9999997);
    If(isSky, () => { dist.assign(far); });
    const p = eye.add(dir.mul(dist));
    const cosSun = clamp(dot(dir, SUN_DIR), 0, 1);

    If(enableFog.greaterThan(0.5), () => {
      If(isSky.not(), () => {
        const air = skyBase(dir);
        const ground = exp(max(float(0), p.y.add(eye.y)).mul(-0.0012));
        // Vapor bank: 2D Grain field in place of the original 3D noise.
        const bank = noise0(p.xz.add(vec2(skyTime.mul(1.88), 0)).mul(0.00037).add(p.y.mul(0.0015))).r;
        const mist = ease(190, 2, p.y).mul(ease(260, 1150, dist));
        const localFog = ease(820, 986, eye.z).mul(ease(1700, 1518, eye.z)).mul(ease(281, 71, abs(eye.x))).mul(ease(190, 23, eye.y));
        const depth = dist.mul(float(0.000112).add(ground.mul(0.000336)).add(localFog.mul(0.00139))).add(mist.mul(bank.mul(0.29).add(0.046))).toVar();
        const ridge = ease(460, 1790, dist).mul(ease(1140, 370, p.y));
        const sheet = ease(0.31, 0.66, bank).mul(ease(57, 210, dist)).mul(exp(abs(p.y.sub(64)).mul(-0.0089)));
        depth.addAssign(sheet.mul(localFog.mul(0.19).add(0.166)).add(ridge.mul(0.091)));
        const extinction = exp(vec3(1, 0.905, 0.833).mul(depth).negate());
        const horizon = mix(vec3(0.112, 0.287, 0.464), vec3(0.64, 0.471, 0.312), pow(cosSun, 4.93)).toVar();
        horizon.assign(mix(horizon, air, ease(1600, 10350, dist).mul(0.8)));
        horizon.assign(mix(horizon, vec3(0.109, 0.278, 0.361).add(vec3(0.091, 0.128, 0.14).mul(cosSun)), localFog.mul(0.857)));
        color.assign(mix(horizon, color, extinction));
      });

      // Sun scattering along the view ray, through the canopy-light field.
      const woodland = ease(435, 637, eye.z).mul(ease(966, 854, eye.z)).mul(ease(126, 26, abs(eye.x))).mul(ease(66, 15, eye.y));
      const chasm = ease(787, 967, eye.z).mul(ease(1660, 1428, eye.z)).mul(ease(126, 36, abs(eye.x))).mul(ease(161, 21, eye.y));
      const valley = ease(270, 44, eye.y).mul(ease(2100, 490, vec2(eye.x, eye.z.sub(620)).length()));
      const thick = clamp(woodland.add(chasm), 0, 1);
      const shaftLen = min(dist, mix(float(1340), float(219), thick));
      const sight = float(0).toVar();
      const veils = float(0).toVar();
      const gleam = float(0).toVar();
      const axis = normalize(mix(normalize(vec3(0.74, 0.92, 0.437)), normalize(vec3(-0.582, 1, 0.358)), chasm));
      // The original dithers the march start and resolves it with TAA. With
      // no shadow-map term (shade = 1) the integrand is smooth, so a fixed
      // offset avoids visible dither without banding.
      const seed = float(0.5);
      const inv = float(1).div(max(steps, 1));
      Loop({ start: int(0), end: int(steps), type: "int", condition: "<" }, ({ i }) => {
        const u = float(i).add(seed).mul(inv);
        const weights = u.mul(1.06).add(0.47);
        const travel = u.mul(u.mul(0.53).add(0.47)).mul(shaftLen);
        const pt = eye.add(dir.mul(travel));
        const nearGround = exp(max(float(0), pt.y.sub(15)).mul(-0.00316));
        const open = canopyLight(pt);
        sight.addAssign(open.mul(0.81).add(0.19).mul(nearGround).mul(weights));
        const mist = ease(131, 5, pt.y).mul(ease(7, 45, travel));
        veils.addAssign(weights.mul(mist).mul(open.mul(0.89).add(0.072)));
        If(thick.greaterThan(0.005), () => {
          const ceiling = mix(float(24), float(92), chasm);
          const source = pt.xz.add(axis.xz.mul(ceiling.sub(pt.y)).div(axis.y));
          const uv0 = source.mul(mix(float(0.0082), float(0.0034), chasm)).add(vec2(0.321, 0.681));
          const gap = noise0(uv0.sub(vec2(skyTime.mul(0.00074), skyTime.mul(0.00042))));
          const shafts = ease(0.508, 0.649, gap.g.mul(0.44).add(gap.r.mul(0.51)).add(gap.b.mul(0.05)));
          const beam = ease(ceiling, ceiling.mul(0.72), pt.y).mul(ease(2, 14, travel));
          gleam.addAssign(beam.mul(shafts).mul(1.25).mul(exp(travel.mul(-0.014))).mul(weights));
        });
      });
      const low = float(1).sub(exp(shaftLen.mul(-0.00156)));
      const sunlit = sight.mul(inv);
      const scattering = pow(cosSun, 8.5).mul(0.96).add(0.12).mul(low);
      const sc = vec3(1.39, 0.766, 0.259).mul(sunlit).mul(scattering).toVar();
      sc.addAssign(veils.mul(inv).mul(low).mul(vec3(0.42, 0.293, 0.149).mul(valley).add(vec3(0.068, 0.21, 0.25).mul(chasm))));
      sc.addAssign(vec3(1.55, 0.685, 0.128).mul(woodland).add(vec3(0.451, 0.736, 0.927).mul(chasm))
        .mul(sunlit).mul(pow(cosSun, 6).mul(0.73).add(0.24)).mul(float(1).sub(exp(shaftLen.mul(-0.005)))));
      const shaft = gleam.mul(inv).mul(min(3.17, shaftLen.mul(0.014)));
      const pool = vec3(2.91, 1.29, 0.198).mul(woodland).add(vec3(0.612, 1.317, 1.48).mul(chasm));
      sc.addAssign(pool.mul(shaft).mul(pow(cosSun, 5).mul(0.43).add(0.787)));
      sc.addAssign(vec3(0.066, 0.029, 0.005).mul(woodland).mul(ease(3, 58, dist)).mul(ease(59, 19, p.y)));
      If(steps.greaterThan(0.5), () => { color.addAssign(sc); });
      const above = ease(365, 571, eye.y);
      color.mulAssign(mix(vec3(1, 1, 1), vec3(1.132, 1, 0.863), above));
    });

    const out = color.toVar();
    If(enableGrade.greaterThan(0.5), () => {
      // Summit sun beam, then the grade (curve, tints, vignette, gamma).
      const summit = ease(271, 551, eye.y);
      out.addAssign(vec3(0.098, 0.047, 0.013).mul(pow(cosSun, 6)).mul(summit));
      // The grade already applies the display gamma; undo the renderer's
      // sRGB output encode so it is not applied a second time.
      out.assign(sRGBTransferEOTF(grade(out, uv)));
    });
    return vec4(out, 1);
  })();

  return mat;
}
