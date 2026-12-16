import { describe, expect, it } from "vitest";
import * as THREE from "three/webgpu";
import { Frustum, Matrix4, Sphere } from "three/webgpu";
import { GROVE_FAR_MIN, GROVE_NEAR_MAX } from "../src/world/grove.ts";

describe("grove culling / handover", () => {
  it("has no visible distance pop-in limits for in-view trees", () => {
    // Near and far trees are both drawn in view; no close/far pop cutoff.
    expect(GROVE_FAR_MIN).toBe(0);
    expect(GROVE_NEAR_MAX).toBeGreaterThanOrEqual(99999);
  });

  it("frustum culling keeps trees behind when camera turns around", () => {
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 10000);
    cam.position.set(0, 10, 0);
    cam.lookAt(0, 10, -1); // looking forward (-Z)
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();

    const proj = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const frustum = new Frustum().setFromProjectionMatrix(proj);

    const behind = new Sphere(new THREE.Vector3(0, 10, 300), 20); // behind camera
    const front = new Sphere(new THREE.Vector3(0, 10, -300), 20);
    expect(frustum.intersectsSphere(front)).toBe(true);
    expect(frustum.intersectsSphere(behind)).toBe(false);

    // Turn camera around (look sideways/behind use case) — old direction-cone culling missed this.
    cam.lookAt(0, 10, 1);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    proj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(proj);
    expect(frustum.intersectsSphere(behind)).toBe(true);
  });

  it("block-style sphere test includes whole visible block with margin", () => {
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 10000);
    cam.position.set(0, 10, 0);
    cam.lookAt(0, 10, -1);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    const proj = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const frustum = new Frustum().setFromProjectionMatrix(proj);

    // A block whose center is off-screen but bounding sphere intersects frustum should be kept.
    const block = new Sphere(new THREE.Vector3(120, 10, -120), 140); // generous margin
    expect(frustum.intersectsSphere(block)).toBe(true);
  });
});
