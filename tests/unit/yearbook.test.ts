import { describe, expect, it } from "vitest";
import { DEMO_CONTRIBUTIONS, DEMO_PROFILE, DEMO_YEARBOOK } from "@/content/demo";
import { buildLinkedInDraft } from "@/lib/yearbook/linkedin";
import { IMAGE_FORMATS, cardVersion, layoutCard, type ImageFormat } from "@/lib/yearbook/layout";
import { storyPrompts } from "@/lib/yearbook/prompts";
import { catalogToMarkdown } from "@/lib/export/markdown";
import { reviewHints } from "@/lib/domain/hints";
import type { Contribution } from "@/lib/domain/types";

const profileUrl = "https://giveback.example/u/demo";
const contributions = DEMO_CONTRIBUTIONS.map((c) => ({
  ...c,
  urls: c.urls.map((u) => ({ ...u, url: `https://giveback.example${u.url}` })),
}));

describe("LinkedIn draft", () => {
  const draft = buildLinkedInDraft({ profile: DEMO_PROFILE, yearbook: DEMO_YEARBOOK, contributions, profileUrl });

  it("only contains links that exist in the catalog or the profile URL", () => {
    const allowed = new Set([profileUrl, ...contributions.flatMap((c) => c.urls.map((u) => u.url))]);
    const links = draft.match(/https?:\/\/\S+/g) ?? [];
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(allowed.has(link)).toBe(true);
  });

  it("starts with the favorite and never uses scoring words", () => {
    expect(draft.indexOf("Monthly developer meetup")).toBeLessThan(draft.indexOf("queue-kit"));
    expect(draft.toLowerCase().replace("not a score or a ranking", "")).not.toMatch(/\b(rank|ranking|score|top \d+|percentile|impact)\b/);
  });

  it("includes counts only for categories the owner enabled, for that year", () => {
    const hidden = buildLinkedInDraft({
      profile: DEMO_PROFILE,
      yearbook: { ...DEMO_YEARBOOK, countVisibility: {} },
      contributions,
      profileUrl,
    });
    expect(hidden).not.toMatch(/In numbers/);
    const expected = contributions.filter((c) => c.category === "community_events" && c.firstPublishedAt?.startsWith("2026")).length;
    expect(draft).toContain(`${expected} community & events`);
  });

  it("skips hidden or draft items even if they were featured", () => {
    const changed: Contribution[] = contributions.map((c) => (c.id === "queue-kit" ? { ...c, visibility: "hidden" } : c));
    expect(buildLinkedInDraft({ profile: DEMO_PROFILE, yearbook: DEMO_YEARBOOK, contributions: changed, profileUrl })).not.toContain(
      "queue-kit",
    );
  });
});

describe("image version (?rev=)", () => {
  const input = { profile: DEMO_PROFILE, yearbook: DEMO_YEARBOOK, contributions, profileUrl };

  it("is stable for the same content", () => {
    expect(cardVersion(input)).toBe(cardVersion({ ...input, contributions: [...contributions] }));
  });

  it("changes when a highlighted title or the name changes", () => {
    const favoriteId = DEMO_YEARBOOK.favoriteId!;
    const renamed = contributions.map((c) => (c.id === favoriteId ? { ...c, title: `${c.title} (updated)` } : c));
    expect(cardVersion({ ...input, contributions: renamed })).not.toBe(cardVersion(input));
    expect(cardVersion({ ...input, profile: { displayName: "Someone else" } })).not.toBe(cardVersion(input));
  });

  it("ignores edits the image doesn't show", () => {
    const edited = contributions.map((c) => ({ ...c, description: "changed" }));
    expect(cardVersion({ ...input, contributions: edited })).toBe(cardVersion(input));
  });
});

describe("image layout", () => {
  it.each(Object.keys(IMAGE_FORMATS) as ImageFormat[])("is deterministic and fits the %s format", (format) => {
    const input = { profile: DEMO_PROFILE, yearbook: DEMO_YEARBOOK, contributions, profileUrl };
    const a = layoutCard(input, format);
    expect(layoutCard(input, format)).toEqual(a);
    expect(a.items.length + (a.favorite ? 1 : 0)).toBeLessThanOrEqual(IMAGE_FORMATS[format].maxItems);
    for (const item of a.items) expect(item.title.length).toBeLessThanOrEqual(IMAGE_FORMATS[format].titleChars);
    expect(a.footerUrl).toBe("giveback.example/u/demo");
  });

  it("shows each highlight once, even when an old yearbook saved the favorite among the highlights", () => {
    const [first, second] = contributions.filter((c) => c.editorialStatus === "approved").map((c) => c.id);
    const layout = layoutCard(
      { profile: DEMO_PROFILE, profileUrl, contributions, yearbook: { ...DEMO_YEARBOOK, favoriteId: first, featuredIds: [first, second] } },
      "square",
    );
    const titles = [layout.favorite!.title, ...layout.items.map((i) => i.title)];
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("truncates very long titles and works with an empty yearbook", () => {
    const long = contributions.map((c) => ({ ...c, title: "Long ".repeat(60) }));
    const layout = layoutCard({ profile: DEMO_PROFILE, yearbook: DEMO_YEARBOOK, contributions: long, profileUrl }, "landscape");
    expect(layout.items.every((i) => i.title.endsWith("…"))).toBe(true);
    const empty = layoutCard(
      {
        profile: DEMO_PROFILE,
        yearbook: { ...DEMO_YEARBOOK, favoriteId: null, featuredIds: [], countVisibility: {}, headline: "" },
        contributions,
        profileUrl,
      },
      "square",
    );
    // No picks: the image falls back to the year's latest contributions instead of looking empty.
    expect(empty).toMatchObject({ counts: [], headline: `What I shared in ${DEMO_YEARBOOK.year}` });
    expect(empty.favorite).not.toBeNull();
    expect(empty.items.length).toBeGreaterThan(0);
    // The leading highlight is never repeated in the list below it.
    expect(empty.items.map((i) => i.title)).not.toContain(empty.favorite!.title);
    const nothing = layoutCard(
      { ...{ profile: DEMO_PROFILE, profileUrl }, yearbook: { ...DEMO_YEARBOOK, favoriteId: null, featuredIds: [] }, contributions: [] },
      "square",
    );
    expect(nothing.items).toEqual([]);
  });
});

describe("markdown export", () => {
  it("exports only public items and escapes markdown in titles", () => {
    const md = catalogToMarkdown(DEMO_PROFILE, [
      ...contributions.slice(0, 2),
      { ...contributions[2], title: "Secret *draft*", editorialStatus: "draft" },
      { ...contributions[3], title: "Uses [brackets]" },
    ]);
    expect(md).not.toContain("Secret");
    expect(md).toContain("Uses \\[brackets\\]");
    expect(md).toContain("## 2026");
  });
});

describe("review hints", () => {
  it("flags certification, attendance and cancelled items without blocking them", () => {
    expect(
      reviewHints({ title: "How I renewed AWS Certified Security Specialty", description: "", category: "articles_resources" })[0].code,
    ).toBe("certification");
    expect(reviewHints({ title: "I attended a conference", description: "", category: "community_events" })[0].code).toBe("attendance");
    expect(reviewHints({ title: "Talk that was cancelled", description: "", category: "talks_workshops" })[0].code).toBe("cancelled");
    expect(reviewHints({ title: "Idempotency guide", description: "", category: "articles_resources" })).toEqual([]);
  });
});

describe("timeline", () => {
  it("places public items by month, keeps year-only items apart and never shows drafts", async () => {
    const { buildTimeline } = await import("@/components/Timeline");
    const base = { ...contributions[0], lastUpdatedAt: null };
    const rows = buildTimeline([
      { ...base, id: "a", firstPublishedAt: "2026-03-14" },
      { ...base, id: "b", firstPublishedAt: "2026-03" },
      { ...base, id: "c", firstPublishedAt: "2026" },
      { ...base, id: "d", firstPublishedAt: "2025-12-01" },
      { ...base, id: "e", firstPublishedAt: "2026-05-01", editorialStatus: "draft" },
    ]);
    expect(rows.map((r) => r.year)).toEqual([2026, 2025]);
    expect(rows[0].months[2].map((c) => c.id)).toEqual(["a", "b"]);
    expect(rows[0].yearOnly.map((c) => c.id)).toEqual(["c"]);
    expect(rows[0].months[4]).toEqual([]);
  });
});

describe("timeline: maintained projects", () => {
  it("does not put a repository in the month of its last push; it is 'kept going' in that year", async () => {
    const { buildTimeline } = await import("@/components/Timeline");
    const base = { ...contributions[0], sourcePlatform: "github" as const };
    const rows = buildTimeline([
      { ...base, id: "old", firstPublishedAt: "2022-03-16", lastUpdatedAt: "2026-12-10" },
      { ...base, id: "new", firstPublishedAt: "2026-05-02", lastUpdatedAt: "2026-12-10" },
    ]);
    expect(rows.map((r) => r.year)).toEqual([2026]);
    expect(rows[0].months[11]).toEqual([]);
    expect(rows[0].months[4].map((c) => c.id)).toEqual(["new"]);
    expect(rows[0].kept.map((c) => c.id)).toEqual(["old"]);
  });
});

describe("story prompts", () => {
  const approved = contributions.filter((c) => c.editorialStatus === "approved");

  it("asks about the owner's own favorite and items, never with numbers", () => {
    const favorite = approved[0];
    const prompts = storyPrompts(approved, favorite.id);
    expect(prompts).toHaveLength(3);
    expect(prompts[0]).toContain(favorite.title);
    for (const p of prompts) expect(p).not.toMatch(/\d/);
  });

  it("falls back to general questions for an empty year", () => {
    expect(storyPrompts([], null)).toHaveLength(3);
  });
});

describe("posts without a published profile", () => {
  it("never invents a profile link", () => {
    const draft = buildLinkedInDraft({ profile: DEMO_PROFILE, yearbook: DEMO_YEARBOOK, contributions: [], profileUrl: null });
    expect(draft).not.toContain("/u/");
    expect(draft).not.toContain("Everything with its original link");
  });
});
