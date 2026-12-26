import { describe, expect, it } from "vitest";
import {
  countryCounts,
  dailyMix,
  dailyPeople,
  parseDiscoverQuery,
  searchDiscover,
  type DiscoverItem,
  type DiscoverPerson,
} from "@/lib/discover/search";

const people: DiscoverPerson[] = [
  { ownerId: "a", slug: "ana", displayName: "Ana Ruiz", bio: "Serverless meetups in Valencia", country: "ES" },
  { ownerId: "b", slug: "ben", displayName: "Ben Okafor", bio: "", country: null },
];

function item(id: string, ownerId: string, overrides: Partial<DiscoverItem> = {}): DiscoverItem {
  return {
    id,
    ownerId,
    category: "articles_resources",
    role: "author",
    title: `Item ${id}`,
    description: "",
    firstPublishedAt: "2026-01-01",
    lastUpdatedAt: null,
    editorialStatus: "approved",
    visibility: "visible",
    provenance: "url_sourced",
    verified: false,
    sourcePlatform: "web",
    canonicalKey: `url:${id}`,
    urls: [{ url: `https://example.com/${id}`, kind: "article", isCanonical: true }],
    ...overrides,
  };
}

const items = [
  item("1", "a", { title: "Event-driven patterns", firstPublishedAt: "2026-03-01" }),
  item("2", "b", { title: "CLI for queues", category: "open_source_projects", firstPublishedAt: "2026-05-01" }),
  item("3", "b", { title: "Secret draft about queues", editorialStatus: "draft" }),
  item("4", "z", { title: "Someone not in Discover" }),
];

describe("parseDiscoverQuery", () => {
  it("normalizes the text and ignores unknown categories", () => {
    expect(parseDiscoverQuery({ q: "  Serverless ", category: "mentoring" })).toEqual({
      q: "serverless",
      category: null,
      country: null,
      view: "contributions",
      page: 1,
    });
    expect(parseDiscoverQuery({ q: "x".repeat(300) }).q).toHaveLength(100);
    expect(parseDiscoverQuery({ category: "shared_apps" }).category).toBe("shared_apps");
  });
});

describe("parseDiscoverQuery country and view", () => {
  it("accepts known countries and views only", () => {
    expect(parseDiscoverQuery({ country: "ES", view: "people" })).toMatchObject({ country: "ES", view: "people" });
    expect(parseDiscoverQuery({ country: "ZZ", view: "map" })).toMatchObject({ country: null, view: "contributions" });
    expect(parseDiscoverQuery({ country: "toString" }).country).toBeNull();
  });
});

describe("parseDiscoverQuery page", () => {
  it("reads a positive whole page and falls back to 1", () => {
    expect(parseDiscoverQuery({ page: "3" }).page).toBe(3);
    for (const bad of ["0", "-2", "abc", ""]) expect(parseDiscoverQuery({ page: bad }).page).toBe(1);
  });
});

describe("country filter", () => {
  it("keeps only people of the country and their items", () => {
    const result = searchDiscover(people, items, {
      q: "",
      category: null,
      country: "ES",
      view: "people",
      page: 1,
    });
    expect(result.people.map((p) => p.slug)).toEqual(["ana"]);
    expect(result.items.map((c) => c.id)).toEqual(["1"]);
  });

  it("returns nothing for a country without people", () => {
    const result = searchDiscover(people, items, {
      q: "",
      category: null,
      country: "FR",
      view: "people",
      page: 1,
    });
    expect(result.people).toEqual([]);
    expect(result.items).toEqual([]);
  });

  it("counts people per country, sorted by name, ignoring unshared countries", () => {
    const more = [...people, { ownerId: "c", slug: "cy", displayName: "Cy", bio: "", country: "ES" }];
    expect(countryCounts(more)).toEqual([{ code: "ES", name: "Spain", count: 2 }]);
  });
});

describe("searchDiscover", () => {
  it("lists everyone and only public items of listed people, newest first", () => {
    const result = searchDiscover(people, items, {
      q: "",
      category: null,
      country: null,
      view: "contributions",
      page: 1,
    });
    expect(result.people.map((p) => p.slug)).toEqual(["ana", "ben"]);
    expect(result.items.map((c) => c.id)).toEqual(["2", "1"]);
    expect(result.categories).toEqual(["open_source_projects", "articles_resources"]);
  });

  it("finds people by bio and by their contributions, never by drafts", () => {
    expect(
      searchDiscover(people, items, { q: "valencia", category: null, country: null, view: "contributions", page: 1 }).people.map(
        (p) => p.slug,
      ),
    ).toEqual(["ana"]);
    const queues = searchDiscover(people, items, { q: "queues", category: null, country: null, view: "contributions", page: 1 });
    expect(queues.items.map((c) => c.id)).toEqual(["2"]);
    expect(queues.people.map((p) => p.slug)).toEqual(["ben"]);
  });

  it("with a category keeps only people who shared something in it", () => {
    const result = searchDiscover(people, items, {
      q: "",
      category: "open_source_projects",
      country: null,
      view: "contributions",
      page: 1,
    });
    expect(result.people.map((p) => p.slug)).toEqual(["ben"]);
    expect(result.items.map((c) => c.id)).toEqual(["2"]);
  });

  it("matches every word, in any order", () => {
    expect(
      searchDiscover(people, items, { q: "patterns event", category: null, country: null, view: "contributions", page: 1 }).items.map(
        (c) => c.id,
      ),
    ).toEqual(["1"]);
    expect(
      searchDiscover(people, items, { q: "patterns rust", category: null, country: null, view: "contributions", page: 1 }).items,
    ).toEqual([]);
  });
});

describe("daily order", () => {
  const items = ["a1", "a2", "a3", "b1", "c1"].map((id) => ({ id, ownerId: id[0] }));
  it("lets everyone take turns before anyone gets a second item", () => {
    const mixed = dailyMix(items, "2026-12-18");
    expect(new Set(mixed.slice(0, 3).map((i) => i.ownerId))).toEqual(new Set(["a", "b", "c"]));
    expect(mixed).toHaveLength(5);
  });
  it("is stable within a day and changes between days", () => {
    expect(dailyMix(items, "2026-12-18")).toEqual(dailyMix(items, "2026-12-18"));
    const people = Array.from({ length: 12 }, (_, i) => ({ slug: `p${i}` }));
    expect(dailyPeople(people, "2026-12-18")).not.toEqual(dailyPeople(people, "2026-12-19"));
  });
});
