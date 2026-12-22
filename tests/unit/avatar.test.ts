import { describe, expect, it } from "vitest";
import { avatarKey, avatarSrc, avatarType } from "@/lib/avatar/avatar";

const webp = (...extra: number[]) => new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, ...extra]);

describe("avatar", () => {
  it("accepts only WebP bytes", () => {
    expect(avatarType(webp(1, 2))).toBe("image/webp");
    // iPhone browsers can't write WebP, so the browser sends JPEG there.
    expect(avatarType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]))).toBe("image/jpeg");
    expect(avatarType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(avatarType(new Uint8Array([1, 2, 3]))).toBeNull();
  });
  it("keys one object per user and versions the public URL", () => {
    expect(avatarKey("u1")).toBe("avatars/u1.webp");
    expect(avatarSrc("noa", 0)).toBeNull();
    expect(avatarSrc("noa", 3)).toBe("/api/avatar/noa?v=3");
  });
});
