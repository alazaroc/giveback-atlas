import { describe, expect, it } from "vitest";
import { environmentOf, profileRobots } from "@/lib/site";

describe("environmentOf", () => {
  it("tells local, preview and production apart", () => {
    expect(environmentOf(undefined)).toBe("local");
    expect(environmentOf("http://localhost:3000")).toBe("local");
    expect(environmentOf("https://preview-hq5u--giveback-yearbook.amplify.app")).toBe("preview");
    expect(environmentOf("https://giveback-yearbook.amplify.app")).toBe("production");
  });
});

describe("profileRobots", () => {
  it("indexes only opted-in, non-demo profiles in production", () => {
    expect(profileRobots({ allowIndexing: true }, false, "production")).toBeUndefined();
    expect(profileRobots({ allowIndexing: false }, false, "production")).toEqual({ index: false, follow: true });
    expect(profileRobots({ allowIndexing: true }, true, "production")).toEqual({ index: false, follow: true });
    expect(profileRobots({ allowIndexing: true }, false, "preview")).toEqual({ index: false, follow: true });
  });
});
