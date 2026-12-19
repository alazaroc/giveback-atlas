import { describe, expect, it } from "vitest";
import { splitEntries } from "@/lib/import/entries";
import { isWithinPeriod, parseSinceYear } from "@/lib/import/period";
import { trialItemCount, type SandboxSnapshot } from "@/lib/store/migrateSandbox";

describe("isWithinPeriod", () => {
  const gh = "github" as const;
  it("keeps a repository created long ago but still active in the period", () => {
    expect(isWithinPeriod({ firstPublishedAt: "2019-03-01", lastUpdatedAt: "2026-05-01", sourcePlatform: gh }, 2026)).toBe(true);
  });
  it("drops what was created and last touched before the period", () => {
    expect(isWithinPeriod({ firstPublishedAt: "2019-03-01", lastUpdatedAt: "2021-05-01", sourcePlatform: gh }, 2026)).toBe(false);
  });
  it("keeps an article in the year it came out, even if it was edited later", () => {
    expect(isWithinPeriod({ firstPublishedAt: "2023-03-01", lastUpdatedAt: "2026-05-01", sourcePlatform: "rss" }, 2026)).toBe(false);
  });
  it("keeps undated items and everything when there is no limit", () => {
    expect(isWithinPeriod({ firstPublishedAt: null, lastUpdatedAt: null, sourcePlatform: "rss" }, 2026)).toBe(true);
    expect(isWithinPeriod({ firstPublishedAt: "2001-01-01", lastUpdatedAt: null, sourcePlatform: "rss" }, null)).toBe(true);
  });
});

describe("parseSinceYear", () => {
  it("accepts null and sane years, rejects the rest", () => {
    expect(parseSinceYear(null, 2026)).toBeNull();
    expect(parseSinceYear(2024, 2026)).toBe(2024);
    expect(parseSinceYear(2030, 2026)).toBeUndefined();
    expect(parseSinceYear("2024", 2026)).toBeUndefined();
  });
});

describe("splitEntries", () => {
  it("splits on spaces, commas and lines, dropping repeats and capping the list", () => {
    expect(splitEntries("a, b\nc  a")).toEqual(["a", "b", "c"]);
    expect(splitEntries(Array.from({ length: 20 }, (_, i) => `u${i}`).join(" "))).toHaveLength(8);
  });
});

describe("trialItemCount", () => {
  const empty: SandboxSnapshot = { profile: null, contributions: [], candidates: [], yearbooks: [] } as unknown as SandboxSnapshot;
  it("is zero for an empty trial", () => expect(trialItemCount(empty)).toBe(0));
  it("counts a profile with details even without approved contributions", () => {
    const profile = { bio: "Hi", badges: [], countVisibility: {} };
    expect(trialItemCount({ ...empty, profile } as unknown as SandboxSnapshot)).toBe(1);
  });
  it("counts a yearbook with content and postponed candidates", () => {
    const yearbooks = [{ year: 2026, headline: "My year", narrative: "", acknowledgments: "", favoriteId: null, featuredIds: [] }];
    const candidates = [{ reviewState: "later" }, { reviewState: "rejected" }];
    expect(trialItemCount({ ...empty, yearbooks, candidates } as unknown as SandboxSnapshot)).toBe(2);
  });
});
