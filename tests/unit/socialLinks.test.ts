import { describe, expect, it } from "vitest";
import { parseGithub, parseLinkedin, socialUrl } from "@/lib/domain/socialLinks";

describe("parseGithub", () => {
  it("accepts a login, an @login or the profile address", () => {
    for (const input of ["alazaroc", "@alazaroc", "github.com/alazaroc", "https://www.github.com/alazaroc/", " alazaroc "]) {
      expect(parseGithub(input)).toEqual({ handle: "alazaroc" });
    }
  });
  it("treats empty as no link", () => expect(parseGithub("  ")).toEqual({ handle: null }));
  it("rejects repositories, other sites and invalid names", () => {
    for (const input of ["github.com/alazaroc/repo", "gitlab.com/alazaroc", "bad--name", "-start", "a".repeat(40), "a b"]) {
      expect(parseGithub(input)).toHaveProperty("error");
    }
  });
});

describe("parseLinkedin", () => {
  it("accepts the personal address or the handle", () => {
    for (const input of [
      "https://www.linkedin.com/in/alejandro-lazaro-chueca/",
      "linkedin.com/in/alejandro-lazaro-chueca",
      "es.linkedin.com/in/alejandro-lazaro-chueca",
      "alejandro-lazaro-chueca",
    ]) {
      expect(parseLinkedin(input)).toEqual({ handle: "alejandro-lazaro-chueca" });
    }
  });
  it("keeps percent-encoded accents", () => expect(parseLinkedin("linkedin.com/in/jos%C3%A9-p")).toEqual({ handle: "jos%C3%A9-p" }));
  it("rejects company pages, posts and other sites", () => {
    for (const input of ["linkedin.com/company/aws", "linkedin.com/in/a/details", "example.com/in/name", "x", "name with spaces"]) {
      expect(parseLinkedin(input)).toHaveProperty("error");
    }
  });
});

describe("socialUrl", () => {
  it("always builds the address itself", () => {
    expect(socialUrl("github", "alazaroc")).toBe("https://github.com/alazaroc");
    expect(socialUrl("linkedin", "alejandro-lazaro-chueca")).toBe("https://www.linkedin.com/in/alejandro-lazaro-chueca");
  });
});
