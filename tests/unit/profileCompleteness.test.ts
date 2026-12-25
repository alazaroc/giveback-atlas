import { describe, expect, it } from "vitest";
import { parseCommunities, profileCompleteness } from "@/lib/domain/profileCompleteness";
import { LIMITS } from "@/lib/domain/types";

const empty = { displayName: "", country: null, avatarVersion: 0, bio: "", badges: [] as string[] };

describe("profileCompleteness", () => {
  it("is 0% and lists everything when nothing is filled in", () => {
    const result = profileCompleteness(empty, 0);
    expect(result.percent).toBe(0);
    expect(result.missing).toHaveLength(6);
  });

  it("is 100% with nothing missing when everything is there", () => {
    const result = profileCompleteness(
      { displayName: "Noa", country: "ES", avatarVersion: 2, bio: "I write", badges: ["AWS Community Builders"] },
      3,
    );
    expect(result.percent).toBe(100);
    expect(result.missing).toEqual([]);
  });

  it("counts each item once and treats whitespace as empty", () => {
    const result = profileCompleteness({ ...empty, displayName: "  ", bio: " ", country: "ES" }, 1);
    expect(result.percent).toBe(33);
    expect(result.missing.map((m) => m.key)).toEqual(["name", "photo", "bio", "communities"]);
  });

  it("marks only name and country as required", () => {
    const required = profileCompleteness(empty, 0)
      .items.filter((i) => i.required)
      .map((i) => i.key);
    expect(required).toEqual(["name", "country"]);
  });
});

describe("parseCommunities", () => {
  it("trims, drops blanks and caps the list", () => {
    expect(parseCommunities(" A ,, B ,")).toEqual(["A", "B"]);
    const many = Array.from({ length: LIMITS.badges + 3 }, (_, i) => `c${i}`).join(",");
    expect(parseCommunities(many)).toHaveLength(LIMITS.badges);
  });
});
