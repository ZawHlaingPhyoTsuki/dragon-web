import type { LandMeshData } from "./land.ts";
import type { LandWorkerMessage } from "./land.worker.ts";

export function loadLandInWorker(
  onProgress?: (stage: string) => void,
): Promise<LandMeshData> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./land.worker.ts", import.meta.url), {
      type: "module",
    });

    worker.onmessage = (ev: MessageEvent<LandWorkerMessage>) => {
      const msg = ev.data;
      if (msg.type === "progress") {
        onProgress?.(msg.stage);
      } else if (msg.type === "ready") {
        worker.terminate();
        resolve(msg.mesh);
      } else {
        worker.terminate();
        reject(new Error(msg.message));
      }
    };

    worker.onerror = (ev) => {
      worker.terminate();
      reject(new Error(ev.message || "Terrain worker failed."));
    };

    worker.postMessage("start");
  });
}
