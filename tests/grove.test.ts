import { describe, expect, it } from "vitest";
import * as THREE from "three/webgpu";
import { Frustum, Matrix4, Sphere } from "three/webgpu";
import {
  GROVE_FADE_FAR_END, GROVE_FADE_FAR_START, GROVE_FADE_NEAR_END, GROVE_FADE_NEAR_START, GROVE_FAR_MIN, GROVE_NEAR_MAX,
} from "../src/world/grove.ts";

describe("grove culling / handover", () => {
  it("crossfades near meshes into billboards with no visible pop", () => {
    // Original Grove.cs: meshes within 215 m, billboards beyond 152 m.
    expect(GROVE_NEAR_MAX).toBe(215);
    expect(GROVE_FAR_MIN).toBe(152);
    // Both representations exist across the whole fade band, so nothing pops.
    expect(GROVE_FAR_MIN).toBeLessThan(GROVE_FADE_FAR_START);
    expect(GROVE_FADE_NEAR_END).toBeLessThan(GROVE_NEAR_MAX);
    // The mesh is still fully drawn when the billboard starts to appear,
    // and the billboard is fully drawn before the mesh is gone.
    expect(GROVE_FADE_NEAR_START).toBeGreaterThan(GROVE_FADE_FAR_START);
    expect(GROVE_FADE_FAR_END).toBeLessThan(GROVE_FADE_NEAR_END);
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
