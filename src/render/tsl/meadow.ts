// @ts-nocheck
import { MeshBasicNodeMaterial, DoubleSide } from "three/webgpu";
import {
  abs, attribute, clamp, cos, dot, float, Fn, If, Discard,
  mix, normalize, positionLocal, sin, texture, uniform, vec2, vec3, vec4,
  instancedBufferAttribute, positionWorld, cameraPosition, max, sign, exp, pow,
} from "three/tsl";
import { SUN_DIR } from "./common.ts";

export function createMeadowMaterial(grassTex: any, rootAttr: any, tintAttr: any, seedAttr: any) {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide });
  const time = uniform(0);
  const beast = uniform(vec3(0, -999, 0));
  const ahead = uniform(vec3(0, 0, 1));
  const windAmt = uniform(0);
  (mat as any).timeUniform = time;
  (mat as any).beastUniform = beast;
  (mat as any).aheadUniform = ahead;
  (mat as any).windUniform = windAmt;

  const iRoot = instancedBufferAttribute(rootAttr);
  const iTint = instancedBufferAttribute(tintAttr);
  const iSeed = instancedBufferAttribute(seedAttr);

  const vData = { uv: null as any, col: null as any, sun: null as any };

  mat.positionNode = Fn(() => {
    const local = positionLocal.xyz; // x,y used as corner; z unused
    // corner from quad vertex id encoded in geometry: local.x in [-.5,.5], local.y in [0,1]
    const v = vec2(local.x.add(0.5), local.y);
    const root = iRoot.xyz;
    const seed = iSeed.xyz;
    const dist = root.distance(cameraPosition);
    const far = clamp(float(222.0).sub(dist.add(seed.x.mul(31.0))).div(130.0), float(0), float(1));
    const q = v.y;
    const height = iRoot.w;
    const width = float(1.36).add(seed.x.mul(0.56)).mul(float(0.93).add(clamp(dist.sub(26.0).div(77.0), float(0), float(1)).mul(0.31)));
    const angle = iTint.w.add(local.z.mul(2.093)); // local.z carries tier index
    const side = normalize(vec2(sin(angle), cos(angle)));
    const phase = root.x.mul(0.36).add(root.z.mul(0.141)).sub(time.mul(2.49));
    const ripple = sin(phase.add(sin(root.x.mul(0.154).add(time.mul(0.832))).mul(0.87))).mul(0.18).add(cos(phase.mul(2.41).add(root.z.mul(0.308))).mul(0.097));
    const gust = float(0.5).add(sin(phase.mul(0.454).add(sin(root.z.mul(0.19).add(time.mul(0.394))).mul(0.73)).add(seed.z.mul(0.246))).mul(0.5));
    const crestOfWind = gust.mul(gust).mul(gust);
    const sway = float(0.209).add(ripple).add(seed.z.mul(0.126)).add(crestOfWind.mul(0.244)).add(sin(time.mul(4.32).add(angle).add(root.x)).mul(0.064));

    // dragon wind effect
    const delta = root.xz.sub(beast.xz);
    const heading = normalize(ahead.xz.add(vec2(0.00001, 0.00001)));
    const crossDir = vec2(heading.y, heading.x.negate());
    const trail = dot(delta, heading);
    const off = dot(delta, crossDir);
    const reach = float(15.8).add(max(float(0), trail.negate()).mul(0.174));
    const altitude = clamp(float(15.0).sub(beast.y.sub(root.y)).div(12.0), float(0), float(1)).mul(windAmt);
    const wake = clamp(float(12.0).sub(trail).div(13.7), float(0), float(1)).mul(clamp(trail.add(51.0).div(43.0), float(0), float(1))).mul(clamp(reach.sub(abs(off)).div(reach.mul(0.71)), float(0), float(1))).mul(altitude);
    const front = trail.add(off.mul(off).mul(0.054)).sub(5.4).add(sin(off.mul(1.46)).mul(0.56));
    const surge = exp(front.mul(0.267).mul(front.mul(0.267)).negate()).mul(altitude).mul(clamp(float(19.0).sub(abs(off)).div(11.0), float(0), float(1)));
    const pressure = float(0.5).add(cos(abs(off).mul(1.13).add(trail.mul(0.61)).add(sin(off.mul(0.64)).mul(0.41))).mul(0.5)).mul(wake);
    const arc = abs(off).sub(7.23).add(trail.mul(0.704)).add(sin(root.x.mul(1.11).add(root.z)).mul(0.13));
    const bow = altitude.mul(clamp(float(5.27).sub(trail).div(7.27), float(0), float(1))).mul(clamp(trail.add(35.0).div(26.0), float(0), float(1)));
    const roll = exp(arc.mul(0.519).mul(arc.mul(0.519)).negate()).mul(bow);
    const furrow = exp(arc.add(2.37).mul(0.493).mul(arc.add(2.37).mul(0.493)).negate()).mul(bow);

    const pos = root.xz.add(side.mul(v.x.sub(0.5)).mul(width).mul(clamp(far.mul(0.31), float(0), float(1)).add(0.0))).toVar();
    pos.addAssign(height.mul(q).mul(far).mul(crossDir.mul(sign(off)).mul(roll.mul(0.384).add(furrow.mul(0.716)))));
    const push = crossDir.mul(sign(off)).mul(float(0.63).add(abs(sin(trail.mul(0.38).add(abs(off).mul(0.39)))).mul(0.86))).sub(heading.mul(0.49));
    pos.addAssign(q.mul(height).mul(far).mul(heading.mul(0.56).add(crossDir.mul(sign(off)).mul(0.26))).mul(surge).add(crossDir.mul(sign(off)).mul(pressure).mul(q).mul(height).mul(far).mul(0.42)));
    pos.addAssign(height.mul(q).mul(far).mul(vec2(sway, ripple.mul(0.105)).add(push.mul(wake))));

    const crest = clamp(abs(off).div(reach).sub(0.88).div(0.32), float(0), float(1)).mul(clamp(float(1.2).sub(abs(off).div(reach)).div(0.2), float(0), float(1))).mul(altitude).mul(clamp(float(5.0).sub(trail).div(11.0), float(0), float(1))).mul(clamp(trail.add(51.0).div(39.0), float(0), float(1)));
    const yy = root.y.add(q.mul(height).mul(far).mul(max(float(0.21), float(1).sub(sway.mul(0.16)).sub(wake.mul(0.327)).sub(pressure.mul(0.262)).sub(surge.mul(0.25)).add(crest.mul(0.189)).add(roll.mul(0.44)).sub(furrow.mul(0.24)))));

    // stash for color node via varyings? easier recompute minimal in color node
    // (no custom varying helper used in this codebase style) so we encode into color via material nodes.
    // We'll compute color in colorNode using same inputs (cheap enough).

    return vec3(pos.x, yy, pos.y);
  })();

  mat.colorNode = Fn(() => {
    const local = positionLocal.xyz;
    const v = vec2(local.x.add(0.5), local.y);
    const uv = vec2(v.x, float(1).sub(v.y));
    const dist = positionWorld.distance(cameraPosition);
    const far = clamp(dist.sub(35.0).div(107.0), float(0), float(1));
    const sample = texture(grassTex, uv);
    const cut = mix(float(0.34), float(0.236), far);
    If(sample.a.lessThan(cut), () => { Discard(); });

    const q = v.y;
    const col = iTint.rgb.mul(iTint.rgb).mul(float(0.79).add(sample.r.mul(0.41)));
    // simple lighting (skip full sunShadow for grass to save perf)
    const ndl = clamp(dot(vec3(0,1,0), SUN_DIR), float(0), float(1));
    const lighting = vec3(0.454, 0.483, 0.52).mul(float(0.74).add(q.mul(0.26))).add(vec3(1.516, 1.13, 0.693).mul(float(0.5).add(q.mul(0.57)).mul(ndl)));
    const out = col.mul(lighting).mul(mix(float(0.219), float(1.02), clamp(q.add(0.111).div(1.03), float(0), float(1))));
    return out.add(vec3(far.mul(0.12).mul(q)));
  })();

  return mat;
}
