// @ts-nocheck
// River and lake surface: a port of the original Surface.hlsl water (mat 1).
// Ripple, eddy, stream and scale layers from the Grain field bend the normal;
// the dragon leaves a double wake; the planar reflection (alpha marks
// reflected geometry, depth gives its range) is blended over the sky; foam
// gathers along banks, in currents and in rings below the waterfalls.
import { DoubleSide, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector3 } from "three/webgpu";
import {
  abs, cameraFar, cameraNear, cameraPosition, clamp, cos, dot, exp, float, Fn, If, length, max, mix, normalize,
  perspectiveDepthToViewZ, positionView, positionWorld, pow, reflect, screenUV, sign, sin, texture, uniform,
  vec2, vec3, vec4,
} from "three/tsl";
import { SUN_DIR, ease, sky, skyBase } from "./tsl/common.ts";

export interface RiverFall { x: number; z: number; width: number }

export function createRiverPlane(reflectionTex: any, reflectionDepth: any, fieldTex: any, falls: RiverFall[] = [], sunShadowNode?: any) {
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });

  const time = uniform(0);
  const beast = uniform(new Vector3(0, 9999, 0));
  const ahead = uniform(new Vector3(0, 0, 1));
  const wind = uniform(0);
  const ultra = uniform(0);
  const field = (uv) => texture(fieldTex, uv);
  const sq = (x) => x.mul(x);

  material.colorNode = Fn(() => {
    const p = positionWorld;
    const toEye = cameraPosition.sub(p);
    const dist = length(toEye);
    const view = toEye.div(dist);
    const flow = vec2(time.mul(0.0032), time.mul(0.0092));
    const w = field(p.xz.mul(0.05).add(flow));
    const river = ease(835, 983, p.z).mul(ease(1762, 1509, p.z)).mul(ease(273, 97, abs(p.x)));
    const eddy = field(p.xz.mul(0.0098).add(vec2(0.0034, 0.0121).mul(time)).add(w.r.mul(0.024)));
    const streams = field(p.xz.mul(vec2(0.154, 0.047)).add(vec2(0, time.mul(0.038))).add(eddy.xy.mul(0.059)));
    const scale = field(p.xz.mul(vec2(0.427, 0.516)).add(vec2(0.036, 0.117).mul(time)).add(w.y.mul(0.062)));
    const ripple = field(p.xz.mul(vec2(0.03, 0.115)).sub(vec2(0.00048, 0.0151).mul(time)).add(w.x.mul(0.032)));
    const nrm = vec2(ripple.y.sub(0.5), ripple.r.add(w.g).sub(1)).mul(0.163)
      .add(vec2(w.r.sub(0.5), eddy.g.sub(0.5)).mul(0.182))
      .add(streams.xy.sub(0.5).mul(vec2(0.124, 0.051)))
      .add(scale.gb.sub(0.5).mul(0.08)).toVar();

    // The dragon's double wake when it skims the water.
    const b = p.xz.sub(beast.xz);
    const head = normalize(ahead.xz.add(0.00001));
    const astern = dot(b, head).negate();
    const crossWing = dot(b, vec2(head.y, head.x.negate()));
    const side = abs(crossWing);
    const crest = side.sub(3.12).sub(astern.mul(0.61)).add(eddy.g.sub(0.47).mul(2));
    const force = ease(23, 6, beast.y).mul(ease(-3, 5, astern)).mul(ease(60, 14, astern)).mul(wind);
    const wake = exp(sq(crest.mul(0.546)).negate()).add(exp(sq(crest.add(3.796).mul(0.793)).negate()).mul(0.44)).mul(force);
    nrm.addAssign(vec2(head.y, head.x.negate()).mul(sign(crossWing)).mul(wake).mul(sin(crest.mul(2.86))).mul(0.126));
    const n = normalize(vec3(nrm.x, 1, nrm.y));

    const r = reflect(view.negate(), n);
    const fres0 = pow(float(1).sub(clamp(view.y, 0, 1)), 4.7).mul(0.71).add(0.045);
    const reflection = skyBase(r).mul(clamp(r.y, 0, 1).mul(0.25).add(0.673)).toVar();
    If(ultra.greaterThan(0.5), () => { reflection.assign(mix(reflection, sky(r, fieldTex), 0.423)); });

    // Planar reflection, bent by the surface; alpha marks reflected geometry.
    const uv = screenUV;
    const offset = vec2(w.b.sub(0.51), ripple.g.sub(0.51)).mul(0.0082).add(n.xz.mul(0.195)).mul(ease(230, 14, dist));
    const mirrorUV = clamp(uv.add(offset), 0.001, 0.999);
    const mirrored = texture(reflectionTex, mirrorUV);
    const range = perspectiveDepthToViewZ(texture(reflectionDepth, mirrorUV).x, cameraNear, cameraFar).negate();
    const bounce = mix(mirrored.rgb, vec3(0.398, 0.527, 0.586), float(1).sub(exp(range.mul(-0.00079))));
    reflection.assign(mix(reflection, bounce, mirrored.a.mul(ease(5610, 2166, range))));
    const fres = clamp(fres0.mul(0.864).add(0.092).add(river.mul(0.124)), 0, 1);
    const glare = pow(clamp(dot(r, SUN_DIR), 0, 1), 651).add(pow(clamp(dot(r, SUN_DIR), 0, 1), 76).mul(0.357));
    const sh = sunShadowNode ? sunShadowNode(p, n) : float(1);
    const facets = field(p.xz.mul(0.28).add(vec2(0.018, 0.052).mul(time)).add(vec2(w.y, ripple.r).mul(0.027)));
    // Banks: where the reflected scene meets the water at this pixel.
    const waterline = perspectiveDepthToViewZ(texture(reflectionDepth, uv).x, cameraNear, cameraFar).negate();
    const bank = abs(waterline.sub(positionView.z.negate()));
    const edge = ease(3.38, 0.24, bank.add(w.g.sub(0.5).mul(1.88)));
    const glint = ease(0.648, 0.847, facets.b.mul(0.51).add(ripple.g.mul(0.49))).mul(edge);
    const water = mix(vec3(0.007, 0.065, 0.091), vec3(0.046, 0.268, 0.221),
      clamp(w.r.add(ripple.g.sub(0.52).mul(1.09)).add(facets.g.sub(0.5).mul(0.31)), 0, 1)).mul(sh.mul(0.65).add(0.527)).toVar();
    water.assign(mix(water, mix(vec3(0.006, 0.054, 0.107), vec3(0.019, 0.396, 0.324),
      clamp(eddy.r.mul(0.46).add(0.24).add(w.g.sub(0.38).mul(0.99)), 0, 1)).mul(sh.mul(0.52).add(0.542)), river.mul(0.69)));
    const rim = ease(0.091, 0.016, abs(eddy.r.add(streams.g.mul(0.19)).sub(0.574)));
    const caustic = ease(0.046, 0.001, abs(w.r.add(ripple.g.mul(0.215)).sub(0.618))).mul(ease(0.323, 0.771, streams.g));
    water.mulAssign(facets.g.mul(0.44).add(0.809).add(streams.x.sub(0.54).mul(0.213)));
    water.addAssign(vec3(0.017, 0.166, 0.136).mul(river).mul(rim.mul(0.264).add(caustic)).mul(sh.mul(0.67).add(0.5)));
    const lace = ease(0.087, 0.016, abs(streams.g.add(scale.g.mul(0.267)).sub(0.623)));
    const white = ease(0.52, 0.724, streams.r.mul(0.48).add(scale.g.mul(0.23)).add(eddy.g.mul(0.29)));
    const froth = edge.mul(white.mul(0.438).add(lace.mul(0.37)).add(0.23)).add(glint.mul(0.446))
      .add(wake.mul(lace.mul(0.593).add(white.mul(0.649)).add(0.119))).toVar();
    // Foam rings and breakers below each waterfall, and currents in the gorge.
    If(p.z.greaterThan(870).and(p.z.lessThan(1660)).and(abs(p.x).lessThan(183)), () => {
      for (const fall of falls.slice(0, 8)) {
        const d = length(p.xz.sub(vec2(fall.x, fall.z)).mul(vec2(1, 0.86)));
        const mask = ease(fall.width * 0.56 + 11, fall.width * 0.26, d.add(w.r.sub(0.5).mul(10)));
        const crestF = sin(d.mul(2).sub(time.mul(3)).add(ripple.r.mul(8.1))).mul(0.19).add(0.43).add(ripple.g.mul(0.54));
        const breaker = ease(0.61, 0.92, cos(d.mul(0.99).sub(time.mul(2.91)).add(streams.x.mul(3.81)).add(w.r.mul(4))).mul(0.5).add(0.5));
        const ring = ease(fall.width * 0.51 + 17, fall.width * 0.377, d.add(w.g.mul(3)));
        froth.addAssign(mask.mul(crestF).add(ring.mul(lace.mul(0.52).add(white.mul(0.74)).add(breaker.mul(scale.g).mul(0.34)))));
      }
      froth.addAssign(ease(0.41, 0.61, w.g).mul(ease(34, 5, dist)).mul(rim.mul(0.84).add(white.mul(0.66)).add(lace.mul(0.88))).mul(0.18));
      froth.addAssign(rim.mul(ease(0.563, 0.674, streams.g)).mul(0.31));
    });
    const c = mix(water, reflection, fres).add(vec3(5.5, 3.8, 1.3).mul(sh).mul(glare)).toVar();
    const burst = ease(0.71, 0.88, facets.z.mul(0.61).add(ripple.g.mul(0.39)));
    c.addAssign(vec3(0.113, 0.201, 0.234).mul(burst).mul(sh.add(edge).add(froth).add(0.47)));
    const hue = clamp(froth.mul(facets.g.mul(0.488).add(0.791)), 0, 1);
    c.assign(mix(c, vec3(0.546, 0.789, 0.865).mul(sh.mul(0.51).add(0.774)), hue.mul(0.859)));
    const glintN = normalize(n.add(vec3(scale.x.sub(0.5).mul(0.31), 0, scale.y.sub(0.5).mul(0.26))));
    const sparkle = pow(clamp(dot(glintN, normalize(SUN_DIR.add(view))), 0, 1), 382);
    c.addAssign(vec3(3.97, 2.551, 1.38).mul(sh).mul(sparkle));
    return vec4(c, 1);
  })();

  const mesh = new Mesh(new PlaneGeometry(36000, 36000), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0, 0);
  return { mesh, timeUniform: time, beastUniform: beast, aheadUniform: ahead, windUniform: wind, ultraUniform: ultra };
}
