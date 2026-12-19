import { clamp, dot, exp, float, fract, max, mix, normalize, pow, texture, uniform, vec2, vec3 } from "three/tsl";

// Normalized direction matching the original scene sun (301, 318, 912).
export const SUN_DIR = vec3(0.29752889, 0.31433285, 0.9014829);

// Original Common.hlsl ease(): smoothstep that also accepts a > b.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function ease(a: number | any, b: number | any, x: any) {
  // Bounds may be numbers or nodes; numbers fold into one constant.
  const span = typeof a === "number" && typeof b === "number" ? float(b - a) : float(b).sub(a);
  const f = clamp(float(x).sub(a).div(span), 0.0, 1.0);
  return f.mul(f).mul(float(3).sub(f.mul(2)));
}

// Original Common.hlsl igrain(): interleaved-gradient dither from pixel coordinates.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function igrain(pixel: any) {
  return fract(fract(pixel.x.mul(0.06711056).add(pixel.y.mul(0.00583715))).mul(52.982189));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function skyBase(rdInput: any) {
  const rd = normalize(rdInput);
  const mu = clamp(dot(rd, SUN_DIR), 0.0, 1.0);
  const y = clamp(rd.y, 0.0, 1.0);

  const blue = mix(
    vec3(0.172, 0.448, 0.661),
    vec3(0.015, 0.068, 0.186),
    pow(y, float(0.762)),
  );
  const horizon = mix(
    vec3(0.873, 1.085, 1.22),
    vec3(2.34, 1.167, 0.443),
    pow(mu, float(4.2)),
  );

  // A plain expression (no .addAssign) so it also works outside a TSL Fn();
  // the sky dome builds it outside one and the sun glow was being dropped.
  const col = mix(horizon, blue, float(1).sub(exp(max(y, 0.0).mul(-7.91))));
  return col.add(
    vec3(1.0, 0.454, 0.163).mul(
      pow(mu, float(9))
        .mul(0.52)
        .add(pow(mu, float(88)).mul(1.95))
        .add(pow(mu, float(670)).mul(3.13)),
    ),
  );
}


/** Seconds; drives the drifting sky layers (original TIME). Set each frame. */
export const skyTime = uniform(0);

// Original Common.hlsl sky(): long cirrus above broken, backlit rolls of
// altocumulus. Shape and self-occlusion use the same displaced field
// (the Grain texture) in sun space.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function sky(rdInput: any, fieldTex: any) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rd: any = normalize(rdInput);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const noise0 = (uv: any) => texture(fieldTex, uv).level(float(0));
  const col = skyBase(rd);
  const mu = clamp(dot(rd, SUN_DIR), 0.0, 1.0);
  const h = rd.xz.div(max(rd.y, 0.004).add(0.134));
  const uv = vec2(h.x.mul(0.839).sub(h.y.mul(0.544)), h.x.mul(0.544).add(h.y.mul(0.839)));
  const wind = noise0(uv.mul(0.057).add(vec2(0.624, 0.43)).sub(skyTime.mul(0.00074)));
  const thread = uv.mul(vec2(0.054, 0.215)).add(wind.r.mul(0.069)).add(vec2(skyTime.mul(-0.00237), 0.58));
  const ice = noise0(thread);
  const w = ease(0.416, 0.694, wind.g.mul(0.28).add(ice.r.mul(0.55)).add(ice.g.mul(0.17))).mul(ease(0.038, 0.245, rd.y));
  const cirrus = mix(col, vec3(1.23, 1.32, 1.37).add(vec3(1.88, 0.916, 0.301).mul(pow(mu, 6))), w.mul(0.58));
  const st = h.mul(vec2(0.178, 0.105)).add(vec2(0.693, 0.312)).sub(vec2(skyTime.mul(0.0013), skyTime.mul(0.00029)));
  const curl = noise0(st.mul(2.87).add(wind.r.mul(0.32)));
  const warp = curl.xy.sub(0.5).mul(0.045).add(ice.r.sub(0.5).mul(0.043));
  const body = noise0(st.add(warp));
  const lit = noise0(st.add(warp).add(SUN_DIR.xz.sub(rd.xz).mul(0.026)).add(vec2(-0.001, 0.003)));
  const f = body.x.mul(0.63).add(body.y.mul(0.18)).add(curl.g.mul(0.097)).add(wind.x.mul(0.093));
  const shade = f.sub(lit.x.mul(0.68)).sub(lit.y.mul(0.21)).sub(curl.x.mul(0.11));
  const density = ease(0.472, 0.57, f.add(rd.y.mul(0.054))).mul(ease(0.04, 0.173, rd.y)).mul(float(1).sub(pow(mu, 126).mul(0.91)));
  const base = mix(vec3(0.12, 0.226, 0.337), vec3(0.54, 0.631, 0.734), clamp(float(1.28).sub(f), 0.0, 1.0));
  const sunlit = clamp(float(0.37).add(shade.mul(4.75)).sub(f.sub(0.578).mul(3.21)), 0.0, 1.0);
  const gold = mix(vec3(1.4, 1.53, 1.68), vec3(4.58, 2.25, 0.831), pow(mu, 6));
  const cloud = base.mul(curl.g.mul(0.24).add(0.84)).add(gold.mul(sunlit.mul(sunlit).mul(0.87).add(0.042)))
    .add(vec3(0.87, 0.461, 0.188).mul(pow(mu, 9)).mul(sunlit.mul(0.89).add(0.79)));
  return mix(cirrus, cloud, density.mul(0.943)).add(vec3(34, 24, 12).mul(ease(0.99968, 0.99983, mu)));
}
