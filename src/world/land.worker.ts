/**
 * Web Worker that generates Land heightfield, ambient occlusion, and tiled mesh buffers off the main thread.
 */

import { Land, type LandMeshData } from "./land.ts";

export type LandWorkerMessage =
  | { type: "progress"; stage: string }
  | { type: "ready"; mesh: LandMeshData }
  | { type: "error"; message: string };

interface WorkerScope {
  postMessage(message: LandWorkerMessage, transfer?: Transferable[]): void;
  onmessage: ((ev: MessageEvent) => void) | null;
}

const ctx = globalThis as unknown as WorkerScope;

ctx.onmessage = () => {
  try {
    const land = new Land(undefined, (stage) => {
      ctx.postMessage({ type: "progress", stage });
    });
    ctx.postMessage({ type: "progress", stage: "Building terrain tiles..." });
    const mesh = land.buildMeshData();

    ctx.postMessage(
      { type: "ready", mesh },
      [
        mesh.xs.buffer,
        mesh.zs.buffer,
        mesh.heights.buffer,
        mesh.ambient.buffer,
        mesh.positions.buffer,
        mesh.normals.buffer,
        mesh.colors.buffer,
        mesh.indices.buffer,
      ],
    );
  } catch (err) {
    ctx.postMessage({
      type: "error",
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
