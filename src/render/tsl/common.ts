import { clamp, dot, exp, float, fract, max, mix, normalize, pow, vec3 } from "three/tsl";

// Normalized direction matching the original scene sun (301, 318, 912).
export const SUN_DIR = vec3(0.29752889, 0.31433285, 0.9014829);

// Original Common.hlsl ease(): smoothstep that also accepts a > b.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function ease(a: number, b: number, x: any) {
  const f = clamp(float(x).sub(a).div(b - a), 0.0, 1.0);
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

