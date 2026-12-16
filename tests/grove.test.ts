import { describe, expect, it } from "vitest";
import * as THREE from "three/webgpu";
import { Frustum, Matrix4, Sphere } from "three/webgpu";
import { GROVE_FAR_MIN, GROVE_NEAR_MAX, GROVE_FADE_FAR_END, GROVE_FADE_FAR_START, GROVE_FADE_NEAR_END, GROVE_FADE_NEAR_START } from "../src/world/grove.ts";

describe("grove culling / handover", () => {
  it("keeps a near/far overlap with dithered fade ranges", () => {
    // Far trees start appearing before near trees fully fade out.
    expect(GROVE_FAR_MIN).toBeLessThan(GROVE_FADE_NEAR_START);
    expect(GROVE_FADE_FAR_END).toBeLessThan(GROVE_NEAR_MAX);
    // Fade ranges overlap so there is no hard pop gap.
    expect(GROVE_FADE_FAR_START).toBeLessThan(GROVE_FADE_NEAR_END);
    expect(GROVE_FADE_NEAR_START).toBeLessThan(GROVE_FADE_FAR_END);
  });

  it("frustum culling keeps trees behind when camera turns around", () => {
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
    cam.position.set(0, 10, 0);
    cam.lookAt(0, 10, -1); // looking forward (-Z)
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();

    const proj = new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const frustum = new Frustum().setFromProjectionMatrix(proj);

    const behind = new Sphere(new THREE.Vector3(0, 10, 30), 5); // behind camera
    const front = new Sphere(new THREE.Vector3(0, 10, -30), 5);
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
});
