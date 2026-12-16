import { DoubleSide, Mesh, MeshBasicNodeMaterial, PlaneGeometry } from "three/webgpu";
import { cameraPosition, color, dot, float, max, mix, normalize, positionWorld, pow, screenUV, sin, sub, texture, uniform, vec2, vec3 } from "three/tsl";

export function createRiverPlane(reflectionTex: any) {
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    opacity: 0.92,
    side: DoubleSide,
    depthWrite: false,
  });

  const time = uniform(0);
  const viewDir = normalize(sub(cameraPosition, positionWorld));
  const fres = pow(float(1).sub(max(dot(vec3(0, 1, 0), viewDir), 0.0)), float(3));

  // small UV distortion for reflection
  const distort = vec2(
    sin(positionWorld.x.mul(0.07).add(time.mul(0.7))).mul(0.002),
    sin(positionWorld.z.mul(0.05).add(time.mul(0.5))).mul(0.002),
  );
  const reflUv = screenUV.add(distort);
  const refl = texture(reflectionTex, reflUv).rgb;
  const water = mix(color(0x0b4a56), color(0x2f8a97), fres.mul(0.35));
  const withRefl = mix(water, refl, fres.mul(0.55).add(0.08));
  material.colorNode = withRefl;

  const mesh = new Mesh(new PlaneGeometry(28000, 30000), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0, 800);
  mesh.renderOrder = 1;
  return { mesh, timeUniform: time };
}
