// @ts-nocheck
import { MeshBasicNodeMaterial, DoubleSide } from "three/webgpu";
import {
  abs, attribute, clamp, cos, sin, dot, float, Fn, If, Discard,
  mix, normalize, positionLocal, uniform, vec2, vec3, vec4,
  instancedBufferAttribute, positionWorld, cameraPosition, fract, sign, max, texture,
} from "three/tsl";
import { SUN_DIR } from "./common.ts";

export function createDriftMaterial(leafTex: any, pAttr: any, cAttr: any, vAttr: any) {
  const mat = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: false });
  const time = uniform(0);
  const beast = uniform(vec3(0, -999, 0));
  const ahead = uniform(vec3(0, 0, 1));
  const windAmt = uniform(0);
  (mat as any).timeUniform = time;
  (mat as any).beastUniform = beast;
  (mat as any).aheadUniform = ahead;
  (mat as any).windUniform = windAmt;

  const iP = instancedBufferAttribute(pAttr);
  const iC = instancedBufferAttribute(cAttr);
  const iV = instancedBufferAttribute(vAttr);

  mat.positionNode = Fn(() => {
    const local = positionLocal.xy;
    const kind = iV.w;
    const p = iP.xyz.toVar();
    const seed = iV.x;
    const rate = iV.y;
    const age = fract(seed.add(time.mul(float(0.048).add(rate.mul(0.067))))).toVar();

    // crystals: tile around camera
    If(kind.greaterThan(2.5), () => {
      const t = fract(iP.xyz.sub(cameraPosition.div(78.0)).sub(vec3(time.mul(-0.017), time.mul(0.0033), time.mul(0.002))));
      p.assign(cameraPosition.add(t.sub(0.5).mul(78.0)));
    });

    // distance fade for non-crystals
    const d = p.distance(cameraPosition).toVar();
    If(kind.lessThan(2.5).and(d.greaterThan(117.0)), () => {
      p.assign(vec3(99999, 99999, 99999));
    });

    const angle = iC.w.add(time.mul(float(1.79).add(rate.mul(2.91)))).toVar();
    const tilt = sin(time.mul(2.31).add(angle.mul(0.42))).mul(0.98).toVar();
    const len = iP.w.toVar();

    If(kind.lessThan(0.5), () => {
      p.y.addAssign(float(1.0).sub(age).mul(iV.z));
      p.x.addAssign(age.mul(12.0).sub(6.0).add(sin(angle.mul(0.62)).mul(1.3)));
      p.z.addAssign(cos(time.mul(0.82).add(seed.mul(42.0))).mul(1.6));
      len.mulAssign(clamp(age.div(0.088), float(0), float(1)).mul(clamp(float(1.0).sub(age).div(0.138), float(0), float(1))));
    });
    If(kind.greaterThan(0.5).and(kind.lessThan(1.5)), () => {
      p.x.addAssign(age.mul(6.0).sub(3.0));
      p.y.addAssign(sin(angle.mul(0.82)).mul(0.56));
      len.mulAssign(clamp(age.div(0.126), float(0), float(1)).mul(clamp(float(1.0).sub(age).div(0.17), float(0), float(1))).mul(0.42));
    });

    // dragon disturbance
    const delta = p.sub(beast);
    const along = dot(delta, ahead);
    const side = normalize(vec3(ahead.z.negate(), 0.0, ahead.x));
    const r = dot(side, delta);
    const zone = clamp(float(12.0).sub(along).div(15.0), float(0), float(1))
      .mul(clamp(along.add(44.0).div(34.0), float(0), float(1)))
      .mul(clamp(float(16.0).sub(abs(r)).div(7.0), float(0), float(1)))
      .mul(clamp(float(14.0).sub(abs(delta.y)).div(9.0), float(0), float(1)))
      .mul(windAmt);
    const turn = along.mul(0.242).add(seed.mul(5.0));
    const sideSign = sign(r);
    If(kind.lessThan(2.5), () => {
      p.addAssign(side.mul(sin(turn).mul(float(0.82).add(rate.mul(2.5)))).add(side.mul(sideSign).mul(2.63)).add(vec3(0.0, float(3.52).add(cos(turn).mul(rate).mul(3.11)), 0.0)).mul(zone));
      p.addAssign(ahead.mul(zone).mul(1.63));
      angle.addAssign(zone.mul(turn).mul(1.27));
      tilt.addAssign(zone.mul(1.48));
    });

    const sA = sin(angle); const cA = cos(angle);
    const span = vec3(cA, sA, float(0)).toVar();
    const rise = vec3(sA.negate().mul(cos(tilt)), cA.mul(cos(tilt)), sin(tilt)).toVar();
    If(kind.greaterThan(1.5).and(kind.lessThan(2.5)), () => {
      angle.assign(mix(seed.mul(30.0), angle, zone));
      tilt.assign(mix(float(1.482), tilt, zone));
      span.assign(mix(vec3(cA, 0.0, sA), span, zone));
      rise.assign(mix(vec3(sA.negate(), 0.0, cA), rise, zone));
    });
    If(kind.greaterThan(2.5), () => { span.assign(vec3(1,0,0)); rise.assign(vec3(0,1,0)); });

    len.mulAssign(clamp(float(105.0).sub(d).div(53.0), float(0), float(1)).mul(clamp(d.sub(1.62).div(3.4), float(0), float(1))));
    If(kind.greaterThan(2.5), () => { len.mulAssign(clamp(float(37.0).sub(d).div(13.0), float(0), float(1))); });

    p.addAssign(span.mul(local.x).add(rise.mul(local.y).mul(kind.greaterThan(0.5).and(kind.lessThan(1.5)).select(float(2.51), float(1.0)))).mul(len));
    return p;
  })();

  mat.colorNode = Fn(() => {
    const local = positionLocal.xy;
    const uv = local.mul(0.5).add(0.5);
    const kind = iV.w;
    const shape = texture(leafTex, uv);
    const col = iC.rgb.mul(iC.rgb).toVar();
    If(kind.greaterThan(0.5), () => {
      If(local.length().greaterThan(0.782), () => { Discard(); });
      col.mulAssign(kind.greaterThan(2.5).select(float(0.72), float(0.61)));
    }).Else(() => {
      If(shape.a.lessThan(0.364), () => { Discard(); });
      col.mulAssign(float(0.56).add(shape.r.mul(0.57)));
    });
    const light = vec3(0.683, 0.752, 0.849).add(vec3(2.44, 1.62, 0.648).mul(0.45));
    return col.mul(light);
  })();

  return mat;
}
