import { describe, expect, it } from "vitest";
import { validateContribution, type ContributionDraft } from "@/lib/domain/validate";
import { normalizeSlug, slugError } from "@/lib/domain/slug";
import { belongsToYear, groupByYearAndCategory, highlightIds, latestYearOf, publicYears, visibleCounts } from "@/lib/domain/publication";
import { CATEGORIES, type Contribution } from "@/lib/domain/types";
import { CATEGORY_LABELS } from "@/content/en";

const base: ContributionDraft = {
  category: "articles_resources",
  role: "author",
  title: "A practical guide",
  description: "",
  firstPublishedAt: "2026-03-01",
  lastUpdatedAt: null,
  urls: [{ url: "https://blog.example.com/guide", kind: "article", isCanonical: true }],
};

function contribution(overrides: Partial<Contribution>): Contribution {
  return {
    id: overrides.id ?? Math.random().toString(36).slice(2),
    category: "articles_resources",
    role: "author",
    title: "Item",
    description: "",
    firstPublishedAt: "2026-01-01",
    lastUpdatedAt: null,
    editorialStatus: "approved",
    visibility: "visible",
    provenance: "declared",
    verified: false,
    sourcePlatform: "manual",
    canonicalKey: `url:${Math.random()}`,
    urls: [{ url: "https://example.com/x", kind: "article", isCanonical: true }],
    ...overrides,
  };
}

describe("taxonomy", () => {
  it("has exactly the six categories of the brief and no mentoring or certification category", () => {
    expect(CATEGORIES).toEqual([
      "open_source_projects",
      "open_source_collaborations",
      "shared_apps",
      "articles_resources",
      "talks_workshops",
      "community_events",
    ]);
    const labels = Object.values(CATEGORY_LABELS).join(" ").toLowerCase();
    expect(labels).not.toMatch(/mentor|certif|course/);
  });
});

describe("validateContribution", () => {
  it("accepts a valid article", () => {
    expect(validateContribution(base)).toEqual({});
  });

  it("requires at least one link", () => {
    expect(validateContribution({ ...base, urls: [] }).urls).toMatch(/at least one link/);
  });

  it("rejects non-http links and links with credentials", () => {
    expect(
      validateContribution({ ...base, urls: [{ url: "javascript:alert(1)", kind: "article", isCanonical: true }] }).urls,
    ).toBeDefined();
    expect(
      validateContribution({ ...base, urls: [{ url: "https://u:p@example.com", kind: "article", isCanonical: true }] }).urls,
    ).toBeDefined();
  });

  it("requires the link kind that fits each category", () => {
    const talk = { ...base, category: "talks_workshops" as const, role: "speaker" as const };
    expect(validateContribution(talk).urls).toMatch(/event or recording or slides/);
    expect(validateContribution({ ...talk, urls: [{ url: "https://conf.example.com/t", kind: "event", isCanonical: true }] })).toEqual({});
  });

  it("never lets a shared tool expose a code repository", () => {
    const app = { ...base, category: "shared_apps" as const, role: "creator" as const };
    const withRepo = {
      ...app,
      urls: [
        { url: "https://app.example.com", kind: "app" as const, isCanonical: true },
        { url: "https://github.com/me/private-thing", kind: "other" as const, isCanonical: false },
      ],
    };
    expect(validateContribution(withRepo).urls).toMatch(/public app link only/);
    expect(validateContribution({ ...app, urls: [{ url: "https://app.example.com", kind: "app", isCanonical: true }] })).toEqual({});
  });

  it("rejects a role that does not fit the category", () => {
    expect(validateContribution({ ...base, role: "speaker" }).role).toBeDefined();
  });

  it("rejects an update date before the first published date and impossible dates", () => {
    expect(validateContribution({ ...base, lastUpdatedAt: "2026-01-01" }).dates).toBeDefined();
    expect(validateContribution({ ...base, firstPublishedAt: "2026-02-30" }).dates).toBeDefined();
  });

  it("rejects duplicated links and titles out of range", () => {
    const url = base.urls[0];
    expect(validateContribution({ ...base, urls: [url, { ...url, isCanonical: false }] }).urls).toMatch(/only once/);
    expect(validateContribution({ ...base, title: "ab" }).title).toBeDefined();
  });
});

describe("slug", () => {
  it("normalizes names into addresses", () => {
    expect(normalizeSlug("  Álex García!! ")).toBe("alex-garcia");
    expect(normalizeSlug("a".repeat(40))).toHaveLength(30);
  });

  it("rejects reserved, short and malformed slugs", () => {
    expect(slugError("dashboard")).toMatch(/reserved/);
    expect(slugError("ab")).toBeTruthy();
    expect(slugError("-abc")).toBeTruthy();
    expect(slugError("a--b")).toBeTruthy();
    expect(slugError("noa-ferrer")).toBeNull();
  });
});

describe("counts and grouping", () => {
  const items = [
    contribution({ id: "a", category: "articles_resources", firstPublishedAt: "2026-02-01" }),
    contribution({ id: "b", category: "articles_resources", firstPublishedAt: "2025-02-01" }),
    contribution({ id: "c", category: "articles_resources", editorialStatus: "draft" }),
    contribution({ id: "d", category: "articles_resources", visibility: "hidden" }),
    contribution({ id: "e", category: "community_events", firstPublishedAt: "2026-05-01" }),
  ];

  it("counts only approved, visible items, only for categories the owner chose, per year", () => {
    expect(visibleCounts(items, {}, 2026)).toEqual({});
    expect(visibleCounts(items, { articles_resources: true }, 2026)).toEqual({ articles_resources: 1 });
    expect(visibleCounts(items, { articles_resources: true })).toEqual({ articles_resources: 2 });
  });

  it("groups by year (newest first, undated last) and taxonomy order", () => {
    const groups = groupByYearAndCategory([...items, contribution({ id: "z", firstPublishedAt: null })]);
    expect(groups.map((g) => g.year)).toEqual([2026, 2025, null]);
    expect(groups[0].categories.map((c) => c.category)).toEqual(["articles_resources", "community_events"]);
  });
});

describe("yearbook years and default highlights", () => {
  const base = {
    category: "open_source_projects" as const,
    role: "creator" as const,
    description: "",
    editorialStatus: "approved" as const,
    visibility: "visible" as const,
    provenance: "discovered" as const,
    verified: false,
    canonicalKey: "",
    urls: [],
  };
  const repo = {
    ...base,
    id: "r",
    title: "old repo",
    firstPublishedAt: "2022-01-01",
    lastUpdatedAt: "2026-04-01",
    sourcePlatform: "github" as const,
  };
  const post = {
    ...base,
    id: "p",
    title: "old post",
    firstPublishedAt: "2023-01-01",
    lastUpdatedAt: "2026-04-01",
    sourcePlatform: "rss" as const,
  };
  const fresh = (id: string, date: string) => ({
    ...base,
    id,
    title: id,
    firstPublishedAt: date,
    lastUpdatedAt: null,
    sourcePlatform: "manual" as const,
  });

  it("puts a maintained repository in its latest year, but an edited post in the year it came out", () => {
    expect(latestYearOf(repo)).toBe(2026);
    expect(belongsToYear(repo, 2022)).toBe(true);
    expect(latestYearOf(post)).toBe(2023);
    expect(belongsToYear(post, 2026)).toBe(false);
  });

  it("uses the owner's picks, or else the latest three of the year", () => {
    const items = [repo, post, fresh("a", "2026-01-01"), fresh("b", "2026-06-01"), fresh("c", "2026-03-01")];
    const empty = { year: 2026, featuredIds: [], favoriteId: null };
    expect(highlightIds(empty, items)).toEqual(["b", "c", "a"]);
    expect(highlightIds({ ...empty, year: 2023 }, items)).toEqual(["p"]);
    expect(highlightIds({ ...empty, featuredIds: ["a"] }, items)).toEqual(["a"]);
  });
});

describe("years with a page", () => {
  it("lists every year with a public contribution, newest first, and ignores drafts and hidden items", () => {
    const items = [
      contribution({ firstPublishedAt: "2024-05-01" }),
      contribution({ firstPublishedAt: "2026-02-01" }),
      contribution({ firstPublishedAt: "2025-02-01", editorialStatus: "draft" }),
      contribution({ firstPublishedAt: "2023-02-01", visibility: "hidden" }),
      contribution({ firstPublishedAt: "2024-01-01", lastUpdatedAt: "2026-03-01", sourcePlatform: "github" }),
    ];
    expect(publicYears(items)).toEqual([2026, 2024]);
  });
});
