// Small view helpers shared by the render loop (no three.js state).

type Vec = { x: number; y: number; z: number };

/**
 * True when no part of the view can see the water plane at y = 0, so the
 * planar reflection pass can be skipped. Ported from the original
 * Painter.cs `looksUp` test (which used the fixed 16:9 aspect 1.779).
 * `tan` is tan(vertical fov / 2).
 */
export function looksUp(forward: Vec, right: Vec, up: Vec, tan: number, aspect: number): boolean {
  return forward.y > tan * (Math.abs(right.y) * aspect + Math.abs(up.y)) + 0.01;
}

/**
 * Buckets items into square cells on the ground plane so each bucket can be
 * merged into one mesh that frustum culling can still skip.
 */
export function groupByCell<T>(items: readonly T[], at: (item: T) => { x: number; z: number }, cell: number): T[][] {
  const cells = new Map<string, T[]>();
  for (const item of items) {
    const p = at(item);
    const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
    let list = cells.get(key);
    if (!list) { list = []; cells.set(key, list); }
    list.push(item);
  }
  return [...cells.values()];
}
