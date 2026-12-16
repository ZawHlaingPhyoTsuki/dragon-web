import * as THREE from "three/webgpu";
import { M } from "../core/geometry.ts";

/**
 * Temporary Phase 1 inspection camera: WASD movement + mouse-drag look.
 */
export class FlyCamera {
  readonly camera: THREE.PerspectiveCamera;
  private readonly dom: HTMLElement;
  private readonly keys = new Set<string>();
  private dragging = false;
  private lastX = 0;
  private lastY = 0;

  yaw = 0;
  pitch = 0;
  baseSpeed = 95;

  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);

  constructor(camera: THREE.PerspectiveCamera, dom: HTMLElement) {
    this.camera = camera;
    this.dom = dom;
    this.camera.rotation.order = "YXZ";
    this.syncAnglesFromCamera();
    this.attach();
  }

  lookAt(x: number, y: number, z: number): void {
    this.camera.lookAt(x, y, z);
    this.syncAnglesFromCamera();
  }

  private syncAnglesFromCamera(): void {
    const euler = new THREE.Euler().setFromQuaternion(
      this.camera.quaternion,
      "YXZ",
    );
    this.yaw = euler.y;
    this.pitch = M.limit(euler.x, -1.53, 1.53);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.dragging = false;
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.button !== 2) return;
    this.dragging = true;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.dom.setPointerCapture(e.pointerId);
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    const sensitivity = 0.0032;
    this.yaw -= dx * sensitivity;
    this.pitch = M.limit(this.pitch - dy * sensitivity, -1.53, 1.53);
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.dom.hasPointerCapture(e.pointerId)) {
      this.dom.releasePointerCapture(e.pointerId);
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    const factor = e.deltaY > 0 ? 0.85 : 1.18;
    this.baseSpeed = M.limit(this.baseSpeed * factor, 12, 900);
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private attach(): void {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    this.dom.addEventListener("pointerdown", this.onPointerDown);
    this.dom.addEventListener("pointermove", this.onPointerMove);
    this.dom.addEventListener("pointerup", this.onPointerUp);
    this.dom.addEventListener("pointercancel", this.onPointerUp);
    this.dom.addEventListener("wheel", this.onWheel, { passive: true });
    this.dom.addEventListener("contextmenu", this.onContextMenu);
  }

  update(dt: number): void {
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");

    const boost =
      this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") ? 3.5 : 1;
    const step = this.baseSpeed * boost * dt;

    this.camera.getWorldDirection(this.forward);
    this.right.crossVectors(this.forward, this.worldUp).normalize();

    const moveF =
      (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0) -
      (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0);
    const moveR =
      (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) -
      (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    const moveU =
      (this.keys.has("Space") || this.keys.has("KeyE") ? 1 : 0) -
      (this.keys.has("ControlLeft") || this.keys.has("KeyQ") ? 1 : 0);

    if (moveF !== 0) {
      this.camera.position.addScaledVector(this.forward, moveF * step);
    }
    if (moveR !== 0) {
      this.camera.position.addScaledVector(this.right, moveR * step);
    }
    if (moveU !== 0) {
      this.camera.position.y += moveU * step;
    }
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    this.dom.removeEventListener("pointerdown", this.onPointerDown);
    this.dom.removeEventListener("pointermove", this.onPointerMove);
    this.dom.removeEventListener("pointerup", this.onPointerUp);
    this.dom.removeEventListener("pointercancel", this.onPointerUp);
    this.dom.removeEventListener("wheel", this.onWheel);
    this.dom.removeEventListener("contextmenu", this.onContextMenu);
  }
}
