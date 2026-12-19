import { DataTexture, RepeatWrapping, ClampToEdgeWrapping, MeshBasicNodeMaterial } from "three/webgpu";
import {
  abs,
  clamp,
  cos,
  dot,
  float,
  fract,
  max,
  mix,
  normalize,
  normalWorld,
  positionWorld,
  sin,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vertexColor,
  Discard,
  Fn,
  If,
} from "three/tsl";
import { mirrorMode } from "../shadows.ts";
import { SUN_DIR } from "./common.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any;

function sqr3(v: N) {
  return v.mul(v);
}

function field(fieldTex: DataTexture, uv: N) {
  return texture(fieldTex, uv);
}

function veinRock(slateTex: DataTexture, pos: N, n: N) {
  const m = sqr3(sqr3(abs(n))).toVar();
  m.assign(m.div(max(dot(m, vec3(1, 1, 1)), 0.0001)));

  const x = texture(slateTex, pos.zy);
  const y = texture(slateTex, pos.xz.add(vec2(0.47, 0.08)));
  const z = texture(slateTex, pos.xy.sub(vec2(0.38, 0.14)));

  const ax = vec3(float(0), x.g.sub(0.5), x.r.sub(0.5));
  const ay = vec3(y.r.sub(0.5), float(0), y.g.sub(0.5));
  const az = vec3(z.r.sub(0.5), z.g.sub(0.5), float(0));
  const perturb = ax.mul(m.x).add(ay.mul(m.y)).add(az.mul(m.z));
  const uv = x.ba.mul(m.x).add(y.ba.mul(m.y)).add(z.ba.mul(m.z));
  return { uv, perturb };
}

export function stoneShade(slateTex: DataTexture, fieldTex: DataTexture, p: N, nIn: N) {
  const n = nIn.toVar();
  const coordinates = vec2(
    dot(p.xz, vec2(0.86, 0.54)),
    p.y.mul(0.88).add(p.x.mul(0.27)).sub(p.z.mul(0.225)),
  ).toVar();
  coordinates.addAssign(field(fieldTex, p.xz.mul(0.0021).add(p.y.mul(0.0011))).rg.sub(0.5).mul(19));

  const bed = field(fieldTex, coordinates.mul(0.0027));
  const detail = field(fieldTex, coordinates.mul(vec2(0.021, 0.038)).add(bed.x.mul(0.068)));
  const chips = field(fieldTex, p.xy.add(p.z.mul(vec2(0.2, 0.4))).mul(0.123));
  const vein = abs(detail.r.sub(0.47).add(bed.g.mul(0.16)).sub(0.08));
  const tectonic = abs(fract(coordinates.y.mul(0.158).add(bed.r.mul(4)).add(detail.g.mul(0.258))).sub(0.48));
  const relief = bed.g
    .mul(0.33)
    .add(detail.r.mul(0.42))
    .add(detail.g.mul(0.13))
    .add(chips.g.mul(0.12))
    .sub(smoothstep(0.062, 0.008, vein).mul(0.047))
    .sub(smoothstep(0.081, 0.003, tectonic).mul(0.06))
    .toVar();

  const mineral = mix(
    vec3(0.102, 0.127, 0.127),
    vec3(0.26, 0.245, 0.21),
    clamp(bed.r.mul(1.92).sub(0.46), 0, 1),
  ).toVar();

  const pos = vec3(p.x, p.y.add(p.x.mul(0.157)).sub(p.z.mul(0.083)), p.z);
  const slope = smoothstep(0.93, 0.42, n.y);
  const strata = veinRock(slateTex, pos.mul(vec3(0.029, 0.058, 0.029)), n);
  const granule = veinRock(slateTex, pos.mul(0.1661), n);
  const ao = clamp(float(0.33).add(strata.uv.x.mul(0.954)).add(granule.uv.x.mul(0.403)), 0, 1);
  const pressure = clamp(float(0.5).add(strata.uv.x.sub(0.5).mul(0.89)).add(granule.uv.x.sub(0.5).mul(0.681)), 0, 1);
  const shelf = fract(coordinates.y.mul(0.246).add(bed.r.mul(2.6)).add(detail.g.mul(0.56)));
  const seam = smoothstep(0.014, 0.131, shelf).mul(smoothstep(0.996, 0.773, shelf));
  const glaze = smoothstep(0.05, 0.011, abs(detail.r.sub(0.372))).mul(smoothstep(0.42, 0.618, bed.g));
  const mineralLine = smoothstep(0.123, 0.022, abs(shelf.sub(0.178))).mul(float(1).sub(seam));

  n.assign(
    normalize(
      n
        .add(strata.perturb.add(granule.perturb.mul(0.757)).mul(float(0.121).add(slope.mul(0.831))))
        .add(vec3(0.128, seam.sub(0.64), 0.097).mul(slope.mul(0.272))),
    ),
  );

  mineral.mulAssign(float(0.638).add(seam.mul(0.391)));
  mineral.addAssign(vec3(0.163, 0.129, 0.081).mul(glaze.add(mineralLine.mul(0.212))));
  const stain = smoothstep(0.51, 0.73, strata.uv.y.add(granule.uv.y.sub(0.5).mul(0.56)));
  mineral.assign(mix(mineral, vec3(0.33, 0.241, 0.142), stain.mul(0.71)));
  relief.assign(relief.mul(0.43).add(pressure.mul(0.57)));
  const contrast = max(
    0.064,
    float(0.98)
      .add(relief.sub(0.5).mul(1.84))
      .add(pressure.sub(0.5).mul(1.01))
      .sub(smoothstep(0.071, 0.012, vein).mul(0.12)),
  );
  return { color: mineral.mul(contrast).mul(ao), normal: n, relief };
}

function terrainColor(
  slateTex: DataTexture,
  fieldTex: DataTexture,
  roadsTex: DataTexture,
  p: N,
  nIn: N,
  time: N,
) {
  const n = nIn.toVar();
  const belt = field(fieldTex, p.xz.mul(0.00057).add(vec2(0.54, 0.4)));
  const tufts = field(fieldTex, p.xz.mul(0.0091));
  const grain = field(fieldTex, p.xz.mul(0.069));
  const height = p.y.add(belt.x.sub(0.5).mul(70));
  const moss = mix(vec3(0.032, 0.083, 0.061), vec3(0.126, 0.186, 0.083), tufts.x);
  const gold = mix(
    vec3(0.285, 0.115, 0.019),
    vec3(0.82, 0.52, 0.112),
    clamp(belt.g.add(tufts.r.mul(0.66)).add(grain.r.mul(0.12)).sub(0.4), 0, 1),
  );
  const openField = smoothstep(197, 81, abs(p.x)).mul(smoothstep(995, 829, p.z)).mul(smoothstep(65, 220, p.z));
  const autumn = max(openField, smoothstep(0.32, 0.56, belt.b.add(tufts.r.mul(0.35)).sub(0.12)).mul(smoothstep(510, 28, height)));
  const cover = mix(moss, gold, autumn).toVar();
  cover.mulAssign(float(0.53).add(tufts.g.mul(0.58)).add(grain.r.mul(0.3)).add(belt.a.sub(0.5).mul(0.38)));

  const gust = dot(p.xz, vec2(0.36, 0.141)).add(sin(p.x.mul(0.154).add(time.mul(0.832))).mul(0.87)).sub(time.mul(2.49));
  const rows = sin(gust.add(grain.b.sub(0.5).mul(2))).mul(0.55).add(cos(gust.mul(2.41).add(p.z.mul(0.308)).add(tufts.g)).mul(0.45));

  const roadsUv = p.xz.add(vec2(256, 32)).add(grain.xy.sub(0.5).mul(0.74)).add(tufts.zw.sub(0.5).mul(1.9)).div(vec2(512, 1024));
  const village = texture(roadsTex, roadsUv).mul(smoothstep(252, 218, abs(p.x))).mul(smoothstep(-16, 18, p.z)).mul(smoothstep(971, 894, p.z));
  const ruts = village.r;
  const close = field(fieldTex, p.xz.mul(0.172).add(tufts.r.mul(0.01)));
  const chaff = field(fieldTex, p.xz.mul(vec2(0.371, 0.712)).add(close.r.mul(0.009)));
  const flowers = smoothstep(0.45, 0.728, belt.y.mul(0.71).add(grain.x.mul(0.21)).add(tufts.r.mul(0.19)));
  cover.mulAssign(float(1).add(rows.mul(autumn).mul(0.128)).add(close.g.sub(0.5).mul(0.37)).add(grain.b.sub(0.5).mul(0.39)).add(chaff.y.sub(0.5).mul(0.44)));
  cover.mulAssign(mix(vec3(0.81, 0.86, 0.67), vec3(1.27, 1.17, 1.12), flowers.mul(0.76).add(0.18)));
  cover.assign(mix(cover, cover.mul(vec3(0.52, 0.74, 0.75)), village.a));
  cover.assign(mix(cover, vec3(0.17, 0.18, 0.056).mul(float(0.46).add(grain.g)), clamp(village.b.mul(1.15), 0, 1)));
  const dirt = mix(vec3(0.235, 0.097, 0.04), vec3(0.49, 0.29, 0.137), float(0.13).add(tufts.g.mul(0.24)).add(close.r.mul(0.41)));
  cover.assign(mix(cover, dirt.mul(float(0.51).add(grain.g)), smoothstep(0.09, 0.99, ruts.add(close.g.sub(0.5).mul(0.24))).mul(float(0.81).add(tufts.x.sub(0.5).mul(0.48)))));
  cover.mulAssign(float(1).sub(village.g.mul(0.8)));
  cover.mulAssign(float(0.9).add(sin(gust.mul(2.15).add(tufts.g.mul(7))).mul(0.1)).add(clamp(chaff.a.mul(1.6), 0, 1).sub(0.76).mul(0.22)));

  const st = stoneShade(slateTex, fieldTex, p, n);
  const rock = st.color;
  n.assign(st.normal);
  const rugged = float(1).sub(n.y).add(float(0.55).sub(belt.g).mul(0.31)).add(float(0.6).sub(tufts.g).mul(0.33)).add(float(0.54).sub(grain.r).mul(0.2));
  const land = mix(cover, rock, smoothstep(0.155, 0.61, rugged)).toVar();

  const screeUV = vec2(p.x.mul(0.0043).add(p.z.mul(0.00137)), p.y.mul(0.00118));
  const scree = field(fieldTex, screeUV.add(belt.r.mul(0.063)).add(tufts.z.mul(0.017)));
  const gullies = clamp(scree.r.sub(0.489).mul(4.41).add(scree.g.sub(0.41).mul(0.64)), 0, 1);
  const snow = smoothstep(644, 984, p.y.add(belt.x.sub(0.5).mul(313)).add(tufts.r.sub(0.5).mul(157)).add(gullies.mul(124)))
    .mul(smoothstep(0.082, 0.701, n.y.add(belt.y.sub(0.5).mul(0.516)).add(gullies.sub(0.386).mul(0.37))));
  const upland = smoothstep(287, 760, p.y);
  land.assign(mix(land, land.mul(vec3(0.662, 0.699, 0.791)).mul(float(0.479).add(scree.y.mul(0.71)).add(gullies.mul(0.46))), upland));
  land.assign(mix(land, vec3(0.719, 0.856, 1.023).mul(float(0.55).add(belt.g.mul(0.57)).add(scree.x.mul(0.211))), snow));

  const edge = p.y.add(tufts.g.mul(1.56)).add(grain.x.mul(0.72));
  land.assign(mix(land, rock.mul(float(0.5).add(edge.mul(0.12))), smoothstep(5.36, 1.68, edge)));
  return { color: land, normal: n };
}

export function createTerrainMaterial(
  fieldTex: DataTexture,
  slateTex: DataTexture,
  roadsTex: DataTexture,
  sunShadowNode?: any,
): MeshBasicNodeMaterial {
  fieldTex.wrapS = fieldTex.wrapT = RepeatWrapping;
  slateTex.wrapS = slateTex.wrapT = RepeatWrapping;
  roadsTex.wrapS = roadsTex.wrapT = ClampToEdgeWrapping;

  const mat = new MeshBasicNodeMaterial();
  const time = uniform(0);
  // Build the layers inside Fn(): their .assign()/.mulAssign() steps (roads,
  // ruts, rows, rock normals, upland, snow) are dropped outside a TSL stack.
  mat.colorNode = Fn(() => {
    If(mirrorMode.greaterThan(0.5).and(positionWorld.y.lessThan(-0.16)), () => { Discard(); });
    const t = terrainColor(slateTex, fieldTex, roadsTex, positionWorld, normalize(normalWorld), time);
    const n = t.normal;
    const sun = normalize(SUN_DIR);
    const ndl = clamp(dot(n, sun), 0.0, 1.0);
    const ambient = mix(vec3(0.18, 0.22, 0.28), vec3(0.34, 0.46, 0.62), clamp(n.y.mul(0.5).add(0.5), 0.0, 1.0));
    const ao = vertexColor().r;
    const shadow = sunShadowNode ? sunShadowNode(positionWorld, n) : float(1);
    return t.color.mul(ambient.add(vec3(1.35, 1.1, 0.82).mul(ndl).mul(shadow))).mul(ao);
  })();

  (mat.userData as Record<string, unknown>).time = time;
  return mat;
}
