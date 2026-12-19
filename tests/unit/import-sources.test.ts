import { describe, expect, it } from "vitest";
import { givingYear, periodOptions, resolveWritingSource } from "@/lib/import/sources";

const ok = (raw: string) => {
  const result = resolveWritingSource(raw);
  if (!result.ok) throw new Error(result.error);
  return result.source;
};

describe("resolveWritingSource", () => {
  it("maps a dev.to profile to the DEV importer with its username", () => {
    expect(ok("https://dev.to/noa")).toEqual({ type: "devto", input: "noa", label: "dev.to/noa" });
    expect(ok("dev.to/noa/some-article")).toMatchObject({ type: "devto", input: "noa" });
  });

  it("maps Medium profiles and publications to their feed", () => {
    expect(ok("medium.com/@noa")).toMatchObject({ type: "rss", input: "https://medium.com/feed/@noa" });
    expect(ok("https://noa.medium.com/")).toMatchObject({ type: "rss", input: "https://noa.medium.com/feed" });
  });

  it("keeps any other address as a blog or feed", () => {
    expect(ok("noa.dev")).toEqual({ type: "rss", input: "https://noa.dev", label: "noa.dev" });
    expect(ok("https://www.noa.dev/blog/#top")).toMatchObject({ input: "https://www.noa.dev/blog", label: "noa.dev/blog" });
  });

  it.each(["dev.to", "https://medium.com/", "medium.com/tag/aws", "substack.com", "https://www.youtube.com"])(
    "refuses the shared home page %s, which would import other people's work",
    (raw) => {
      const result = resolveWritingSource(raw);
      expect(result.ok).toBe(false);
    },
  );

  it("points GitHub and LinkedIn addresses to the right place", () => {
    expect(resolveWritingSource("github.com/noa")).toMatchObject({ ok: false, error: expect.stringMatching(/GitHub field/) });
    expect(resolveWritingSource("linkedin.com/in/noa")).toMatchObject({ ok: false, error: expect.stringMatching(/by hand/) });
  });

  it("asks for a full address when the text is not one", () => {
    expect(resolveWritingSource("noa")).toMatchObject({ ok: false });
  });
});

describe("givingYear", () => {
  it("is the current year from March", () => {
    expect(givingYear(new Date(2026, 2, 1))).toBe(2026);
    expect(givingYear(new Date(2026, 11, 31))).toBe(2026);
  });

  it("stays on the year that just ended in January and February", () => {
    expect(givingYear(new Date(2027, 0, 20))).toBe(2026);
    expect(givingYear(new Date(2027, 1, 28))).toBe(2026);
  });

  it("labels the default period by the year it covers", () => {
    expect(periodOptions(new Date(2026, 11, 18))[0]).toEqual({ value: 2026, label: "This year (2026)" });
    expect(periodOptions(new Date(2027, 0, 20))[0]).toEqual({ value: 2026, label: "Since 2026" });
  });
});

describe("AWS Builder Center", () => {
  it("explains that it has no feed instead of failing on the page", () => {
    expect(resolveWritingSource("https://builder.aws.com/community/@noa?tab=articles")).toMatchObject({
      ok: false,
      error: expect.stringMatching(/doesn't publish a feed/),
    });
  });
});
