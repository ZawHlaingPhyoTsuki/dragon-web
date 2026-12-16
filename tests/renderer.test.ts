import { describe, expect, it } from "vitest";
import { shouldForceWebGL } from "../src/render/Renderer.ts";

describe("shouldForceWebGL", () => {
  it("detects ?webgl query flag and ignores unrelated flags", () => {
    expect(shouldForceWebGL("")).toBe(false);
    expect(shouldForceWebGL("?foo=1")).toBe(false);
    expect(shouldForceWebGL("?webgl")).toBe(true);
    expect(shouldForceWebGL("?foo=1&webgl")).toBe(true);
    expect(shouldForceWebGL("?webgl=1")).toBe(true);
  });
});
