import { WebGPURenderer } from "three/webgpu";

export type BackendKind = "WebGPU" | "WebGL2";

export interface RendererHandle {
  renderer: WebGPURenderer;
  backend: BackendKind;
  forcedWebGL: boolean;
}

interface BackendFlags {
  isWebGPUBackend?: boolean;
  isWebGLBackend?: boolean;
}

export function shouldForceWebGL(search: string): boolean {
  return new URLSearchParams(search).has("webgl");
}

export async function createRenderer(
  container: HTMLElement,
  search: string = window.location.search,
): Promise<RendererHandle> {
  const forcedWebGL = shouldForceWebGL(search);

  const renderer = new WebGPURenderer({
    antialias: true,
    forceWebGL: forcedWebGL,
  });

  const width = container.clientWidth || window.innerWidth;
  const height = container.clientHeight || window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);

  await renderer.init();

  const flags = renderer.backend as unknown as BackendFlags;
  const backend: BackendKind =
    flags.isWebGPUBackend === true ? "WebGPU" : "WebGL2";

  container.appendChild(renderer.domElement);

  return { renderer, backend, forcedWebGL };
}
