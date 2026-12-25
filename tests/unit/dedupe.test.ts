import { describe, expect, it } from "vitest";
import { canonicalKey, canonicalUrl } from "@/lib/dedupe/canonical";
import {
  candidatesOf,
  findDuplicates,
  isInCatalog,
  mergeUrls,
  reviewable,
  staleCandidates,
  titleSimilarity,
} from "@/lib/dedupe/duplicates";

describe("canonicalUrl", () => {
  it.each([
    ["https://www.Example.com/post/", "example.com/post"],
    ["http://example.com/post?utm_source=x&utm_medium=y", "example.com/post"],
    ["https://example.com/post#comments", "example.com/post"],
    ["https://example.com/post/amp/", "example.com/post"],
    ["https://example.com:443/post", "example.com/post"],
    ["https://example.com/post?b=2&a=1&fbclid=z", "example.com/post?a=1&b=2"],
    ["https://example.com/blog/index.html", "example.com/blog"],
    ["https://github.com/Owner/Repo", "github.com/owner/repo"],
  ])("%s → %s", (input, expected) => {
    expect(canonicalUrl(input)).toBe(expected);
  });
});

describe("canonicalKey", () => {
  it("gives GitHub repositories and pull requests structured keys", () => {
    expect(canonicalKey("https://github.com/Owner/Repo/")).toBe("github:repo:owner/repo");
    expect(canonicalKey("https://github.com/owner/repo/pull/42")).toBe("github:pr:owner/repo#42");
  });

  it("is the same for the same article reached through tracking links", () => {
    expect(canonicalKey("https://blog.example.com/a?utm_campaign=x")).toBe(canonicalKey("http://www.blog.example.com/a/"));
  });
});

describe("findDuplicates", () => {
  const existing = [
    {
      id: "blog",
      title: "Quick wins that matter: improve your architecture",
      canonicalKey: "url:blog.example.com/quick-wins",
      firstPublishedAt: "2025-02-16",
      urls: [{ url: "https://blog.example.com/quick-wins", kind: "article" as const, isCanonical: true }],
    },
  ];

  it("matches a crosspost that links to the same original article", () => {
    const crosspost = {
      title: "Quick Wins That Matter",
      canonicalKey: "url:dev.to/me/quick-wins-1abc",
      firstPublishedAt: "2025-02-16",
      urls: [
        { url: "https://dev.to/me/quick-wins-1abc", kind: "article" as const, isCanonical: false },
        { url: "https://blog.example.com/quick-wins/?utm_source=dev", kind: "article" as const, isCanonical: true },
      ],
    };
    expect(findDuplicates(crosspost, existing)).toEqual([expect.objectContaining({ id: "blog", reason: "shared_link" })]);
  });

  it("suggests similar titles only when the dates are close", () => {
    const similar = {
      title: "Quick wins that matter: improve your AWS architecture",
      canonicalKey: "url:other.example.com/x",
      firstPublishedAt: "2025-03-01",
      urls: [{ url: "https://other.example.com/x", kind: "article" as const, isCanonical: true }],
    };
    expect(findDuplicates(similar, existing)[0]?.reason).toBe("similar_title");
    expect(findDuplicates({ ...similar, firstPublishedAt: "2026-03-01" }, existing)).toEqual([]);
  });

  it("does not use the title alone as identity", () => {
    expect(titleSimilarity("Getting started", "Getting started")).toBe(1);
    const sameTitleNoDate = { title: existing[0].title, canonicalKey: "url:x.example.com", firstPublishedAt: null, urls: [] };
    expect(findDuplicates(sameTitleNoDate, existing)).toEqual([]);
  });
});

describe("mergeUrls", () => {
  it("keeps every link once and exactly one canonical", () => {
    const merged = mergeUrls(
      [{ url: "https://blog.example.com/a", kind: "article", isCanonical: true }],
      [
        { url: "https://blog.example.com/a/?utm_source=x", kind: "article", isCanonical: true },
        { url: "https://dev.to/me/a", kind: "article", isCanonical: true },
      ],
    );
    expect(merged.map((u) => u.url)).toEqual(["https://blog.example.com/a", "https://dev.to/me/a"]);
    expect(merged.filter((u) => u.isCanonical)).toHaveLength(1);
  });
});

describe("reviewable", () => {
  const link = (url: string) => ({ url, kind: "article" as const, isCanonical: true });
  const item = (key: string, url: string, title = key) => ({ title, canonicalKey: key, firstPublishedAt: null, urls: [link(url)] });
  const owned = { id: "c1", ...item("url:blog.example.com/a", "https://blog.example.com/a", "My post") };

  it("hides candidates whose key or link is already a contribution", () => {
    expect(isInCatalog(item("url:blog.example.com/a", "https://blog.example.com/a"), [owned])).toBe(true);
    expect(isInCatalog(item("url:dev.to/me/a", "https://blog.example.com/a?utm_source=x"), [owned])).toBe(true);
    expect(isInCatalog(item("url:other.com/b", "https://other.com/b"), [owned])).toBe(false);
  });

  it("keeps only pending candidates that are new", () => {
    const candidates = [
      { id: "1", reviewState: "pending", ...item("url:blog.example.com/a", "https://blog.example.com/a") },
      { id: "2", reviewState: "pending", ...item("url:other.com/b", "https://other.com/b") },
      { id: "3", reviewState: "rejected", ...item("url:other.com/c", "https://other.com/c") },
    ];
    expect(reviewable(candidates, [owned]).map((c) => c.id)).toEqual(["2"]);
  });
});

describe("catalog decisions helpers", () => {
  const link = (url: string) => ({ url, kind: "article" as const, isCanonical: true });
  const item = (key: string, url: string) => ({ title: key, canonicalKey: key, firstPublishedAt: null, urls: [link(url)] });
  const owned = { id: "c1", ...item("url:blog.example.com/a", "https://blog.example.com/a") };

  it("finds pending and later candidates that are already contributions", () => {
    const candidates = [
      { id: "1", reviewState: "pending", ...item("url:blog.example.com/a", "https://blog.example.com/a") },
      { id: "2", reviewState: "later", ...item("url:x.com/a", "https://blog.example.com/a?utm_source=x") },
      { id: "3", reviewState: "pending", ...item("url:other.com/b", "https://other.com/b") },
      { id: "4", reviewState: "rejected", ...item("url:blog.example.com/a", "https://blog.example.com/a") },
    ];
    expect(staleCandidates(candidates, [owned]).map((c) => c.id)).toEqual(["1", "2"]);
  });

  it("matches the candidates of a contribution by key or link, whatever their state", () => {
    const candidates = [
      { id: "1", reviewState: "accepted", ...item("url:blog.example.com/a", "https://blog.example.com/a") },
      { id: "2", reviewState: "pending", ...item("url:other.com/b", "https://other.com/b") },
    ];
    expect(candidatesOf(owned, candidates).map((c) => c.id)).toEqual(["1"]);
  });

  it("banner and review count the same items", () => {
    const candidates = [
      { id: "1", reviewState: "pending", ...item("url:blog.example.com/a", "https://blog.example.com/a") },
      { id: "2", reviewState: "pending", ...item("url:other.com/b", "https://other.com/b") },
    ];
    expect(reviewable(candidates, [owned])).toHaveLength(1);
  });
});
