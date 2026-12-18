import { describe, expect, it } from "vitest";
import { avatarKey, avatarSrc, isWebp } from "@/lib/avatar/avatar";

const webp = (...extra: number[]) => new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, ...extra]);

describe("avatar", () => {
  it("accepts only WebP bytes", () => {
    expect(isWebp(webp(1, 2))).toBe(true);
    expect(isWebp(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(false);
    expect(isWebp(new Uint8Array([1, 2, 3]))).toBe(false);
  });
  it("keys one object per user and versions the public URL", () => {
    expect(avatarKey("u1")).toBe("avatars/u1.webp");
    expect(avatarSrc("noa", 0)).toBeNull();
    expect(avatarSrc("noa", 3)).toBe("/api/avatar/noa?v=3");
  });
});
