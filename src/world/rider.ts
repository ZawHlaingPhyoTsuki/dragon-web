import { BufferAttribute, BufferGeometry, Mesh } from "three/webgpu";
import { V } from "../core/geometry.ts";

/**
 * Baked rider mesh (public/data/rider.bin), drawn with the dragon's crown material.
 * Vertices are already in the dragon's body frame (metres, +Y up, +Z forward), seated on
 * the saddle, so the mesh only needs the dragon's pose as its matrix.
 *
 * Format, little endian:
 *   "RDR1", u32 vertexCount, u32 indexCount,
 *   f32 min[3], f32 max[3], f32 leftHand[3], f32 rightHand[3],
 *   u16 position[3n] (quantised between min and max), i8 normal[3n], u8 color[3n],
 *   u8 material[n], zero padding to 4 bytes,
 *   indices: u16 when vertexCount <= 65535, else u32.
 */
export interface RiderData {
  vertexCount: number;
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  materials: Float32Array;
  index: Uint16Array | Uint32Array;
  handLeft: V;
  handRight: V;
}

const MAGIC = "RDR1";
const HEADER = 4 + 4 + 4 + 4 * 3 * 4;

export function parseRider(buffer: ArrayBuffer): RiderData {
  if (buffer.byteLength < HEADER) throw new Error("rider.bin: file too short");
  const view = new DataView(buffer);
  const magic = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  if (magic !== MAGIC) throw new Error(`rider.bin: bad magic "${magic}"`);
  const n = view.getUint32(4, true);
  const ni = view.getUint32(8, true);
  if (n === 0 || ni === 0 || ni % 3 !== 0) throw new Error("rider.bin: empty mesh or broken index count");
  const f = (o: number) => view.getFloat32(o, true);
  const lo = [f(12), f(16), f(20)];
  const hi = [f(24), f(28), f(32)];
  const handLeft = new V(f(36), f(40), f(44));
  const handRight = new V(f(48), f(52), f(56));

  let o = HEADER;
  const posBytes = n * 6, nrmBytes = n * 3, colBytes = n * 3, matBytes = n;
  let indexStart = o + posBytes + nrmBytes + colBytes + matBytes;
  indexStart += (4 - (indexStart % 4)) % 4;
  const wide = n > 65535;
  const expected = indexStart + ni * (wide ? 4 : 2);
  if (buffer.byteLength !== expected) {
    throw new Error(`rider.bin: size ${buffer.byteLength} does not match header (${expected})`);
  }

  const positions = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) {
    const axis = i % 3;
    positions[i] = lo[axis] + (view.getUint16(o + i * 2, true) / 65535) * (hi[axis] - lo[axis]);
  }
  o += posBytes;
  const normals = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = view.getInt8(o + i * 3), y = view.getInt8(o + i * 3 + 1), z = view.getInt8(o + i * 3 + 2);
    const len = Math.hypot(x, y, z) || 1;
    normals[i * 3] = x / len; normals[i * 3 + 1] = y / len; normals[i * 3 + 2] = z / len;
  }
  o += nrmBytes;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) colors[i] = view.getUint8(o + i) / 255;
  o += colBytes;
  const materials = new Float32Array(n);
  for (let i = 0; i < n; i++) materials[i] = view.getUint8(o + i);

  const index = wide
    ? new Uint32Array(buffer.slice(indexStart, indexStart + ni * 4))
    : new Uint16Array(buffer.slice(indexStart, indexStart + ni * 2));
  for (let i = 0; i < ni; i++) {
    if (index[i] >= n) throw new Error(`rider.bin: index ${index[i]} out of range`);
  }
  return { vertexCount: n, positions, normals, colors, materials, index, handLeft, handRight };
}

/** Geometry with the attributes the crown material reads (see wyrm.ts). */
export function riderGeometry(data: RiderData): BufferGeometry {
  const n = data.vertexCount;
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(data.positions, 3));
  g.setAttribute("normal", new BufferAttribute(data.normals, 3));
  g.setAttribute("color", new BufferAttribute(data.colors, 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(n * 2), 2));
  // The file stores 25 (cloth, hair) and 26 (skin); the crown material lights the rider as 31 and 32.
  const mats = new Float32Array(n);
  for (let i = 0; i < n; i++) mats[i] = data.materials[i] === 25 ? 31 : 32;
  g.setAttribute("dmat", new BufferAttribute(mats, 1));
  // daux packs (aux.xy, ao, par); the rider has full occlusion (ao = 1) and no extras.
  const aux = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) aux[i * 4 + 2] = 1;
  g.setAttribute("daux", new BufferAttribute(aux, 4));
  // Body-local position: the mesh is already in the dragon's frame.
  g.setAttribute("dlocal", new BufferAttribute(data.positions, 3));
  g.setIndex(new BufferAttribute(data.index, 1));
  g.computeBoundingSphere();
  return g;
}

export function riderMesh(data: RiderData, material: any): Mesh {
  const mesh = new Mesh(riderGeometry(data), material);
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  return mesh;
}

export async function loadRider(url: string): Promise<RiderData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`rider.bin: HTTP ${res.status}`);
  return parseRider(await res.arrayBuffer());
}
