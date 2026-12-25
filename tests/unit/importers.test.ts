import { describe, expect, it } from "vitest";
import { importDevto, mapDevtoArticle, parseDevtoUsername } from "@/lib/import/devto";
import { importGithub, mapRepo, parseGithubLogin } from "@/lib/import/github";
import { discoverFeedUrl, importRss, parseFeed } from "@/lib/import/rss";
import { ImportError } from "@/lib/import/types";
import type { Resolver } from "@/lib/net/safeFetch";

const resolver: Resolver = async () => [{ address: "93.184.216.34", family: 4 }];
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

const REPOS = [
  {
    name: "queue-kit",
    full_name: "noa/queue-kit",
    html_url: "https://github.com/noa/queue-kit",
    description: "Retry <b>helpers</b>",
    homepage: "https://queue-kit.dev",
    fork: false,
    private: false,
    archived: false,
    created_at: "2026-02-11T10:00:00Z",
    pushed_at: "2026-10-02T10:00:00Z",
    owner: { login: "noa" },
  },
  {
    name: "forked-lib",
    full_name: "noa/forked-lib",
    html_url: "https://github.com/noa/forked-lib",
    description: null,
    homepage: null,
    fork: true,
    private: false,
    archived: false,
    created_at: "2026-01-01T00:00:00Z",
    pushed_at: "2026-01-01T00:00:00Z",
    owner: { login: "noa" },
  },
];
const SEARCH = {
  total_count: 3,
  items: [
    {
      title: "Clearer errors",
      html_url: "https://github.com/acme/validator/pull/12",
      repository_url: "https://api.github.com/repos/acme/validator",
      user: { login: "noa" },
      pull_request: { merged_at: "2026-03-08T12:00:00Z", html_url: "" },
      closed_at: "2026-03-08T12:00:00Z",
      number: 12,
    },
    {
      title: "Own repo PR",
      html_url: "https://github.com/noa/queue-kit/pull/3",
      repository_url: "https://api.github.com/repos/noa/queue-kit",
      user: { login: "noa" },
      pull_request: { merged_at: "2026-03-01T00:00:00Z", html_url: "" },
      closed_at: null,
      number: 3,
    },
    {
      title: "Closed, not merged",
      html_url: "https://github.com/acme/validator/pull/13",
      repository_url: "https://api.github.com/repos/acme/validator",
      user: { login: "noa" },
      pull_request: { merged_at: null, html_url: "" },
      closed_at: "2026-03-09T00:00:00Z",
      number: 13,
    },
  ],
};

describe("GitHub importer", () => {
  it("parses usernames and profile URLs, and rejects anything else", () => {
    expect(parseGithubLogin("@noa")).toBe("noa");
    expect(parseGithubLogin("https://github.com/noa?tab=repos")).toBe("noa");
    expect(() => parseGithubLogin("../../etc")).toThrow(ImportError);
    expect(() => parseGithubLogin("bad--name-")).toThrow(ImportError);
  });

  it("imports own non-fork repos and merged PRs to others' repos only", async () => {
    const requested: string[] = [];
    const result = await importGithub("noa", 50, {
      resolver,
      transport: async (url) => {
        requested.push(url.pathname);
        return url.pathname.startsWith("/search") ? json(SEARCH) : json(REPOS);
      },
    });
    expect(result.items.map((i) => i.externalId)).toEqual(["github:repo:noa/queue-kit", "github:pr:acme/validator#12"]);
    const repo = result.items[0];
    expect(repo).toMatchObject({
      category: "open_source_projects",
      role: "creator",
      description: "Retry helpers",
      firstPublishedAt: "2026-02-11",
    });
    expect(repo.urls).toEqual([
      { url: "https://github.com/noa/queue-kit", kind: "repo", isCanonical: true },
      { url: "https://queue-kit.dev", kind: "app", isCanonical: false },
    ]);
    expect(result.items[1]).toMatchObject({
      category: "open_source_collaborations",
      role: "contributor",
      title: "acme/validator: Clearer errors",
      firstPublishedAt: "2026-03-08",
      urls: [{ url: "https://github.com/acme/validator/pull/12", kind: "repo", isCanonical: true }],
      verified: false,
    });
    expect(requested.every((p) => !/commits|issues\/|stargazers|events/.test(p))).toBe(true);
  });

  it("reads every page of repositories and narrows the pull request search to the period", async () => {
    const repo = (i: number) => ({
      ...REPOS[0],
      name: `repo-${i}`,
      full_name: `noa/repo-${i}`,
      html_url: `https://github.com/noa/repo-${i}`,
    });
    const pages: Record<string, unknown[]> = {
      "1": Array.from({ length: 100 }, (_, i) => repo(i)),
      "2": Array.from({ length: 40 }, (_, i) => repo(100 + i)),
    };
    const searched: string[] = [];
    const result = await importGithub(
      "noa",
      500,
      {
        resolver,
        transport: async (url) => {
          if (url.pathname.startsWith("/search")) {
            searched.push(decodeURIComponent(url.searchParams.get("q") ?? ""));
            return json({ total_count: 0, items: [] });
          }
          return json(pages[url.searchParams.get("page") ?? "1"] ?? []);
        },
      },
      2026,
    );
    expect(result.items).toHaveLength(140);
    expect(result.partial).toBe(false);
    expect(searched[0]).toContain("merged:>=2026-01-01");
    expect(searched[0]).toContain("-user:noa");
    expect(searched[0]).not.toContain("archived:false");
  });

  it("turns rate limits into a retryable error with a wait time", async () => {
    const reset = String(Math.floor(Date.now() / 1000) + 600);
    await expect(
      importGithub("noa", 50, { resolver, transport: async () => json({ message: "rate limit" }, 403, { "x-ratelimit-reset": reset }) }),
    ).rejects.toMatchObject({ code: "rate_limited" });
  });

  it("reports an unknown user as not found", async () => {
    await expect(importGithub("nobody-here", 50, { resolver, transport: async () => json({}, 404) })).rejects.toMatchObject({
      code: "not_found",
    });
  });
});

describe("DEV importer", () => {
  it("keeps the original article as canonical for crossposts", () => {
    const item = mapDevtoArticle({
      id: 7,
      title: "Quick Wins That Matter",
      description: "desc",
      url: "https://dev.to/me/quick-wins-h2c",
      canonical_url: "https://blog.example.com/quick-wins/",
      published_at: "2025-02-16T08:00:00Z",
      edited_at: null,
    });
    expect(item.urls[0]).toEqual({ url: "https://blog.example.com/quick-wins/", kind: "article", isCanonical: true });
    expect(item.urls[1].url).toBe("https://dev.to/me/quick-wins-h2c");
    expect(item.canonicalKey).toBe("url:blog.example.com/quick-wins");
  });

  it("imports published articles and validates the username", async () => {
    expect(parseDevtoUsername("https://dev.to/noa_f")).toBe("noa_f");
    expect(() => parseDevtoUsername("no spaces")).toThrow(ImportError);
    const result = await importDevto("noa_f", 10, {
      resolver,
      transport: async () =>
        json([
          {
            id: 1,
            title: "Published one",
            description: "",
            url: "https://dev.to/noa_f/one",
            canonical_url: "https://dev.to/noa_f/one",
            published_at: "2026-01-01T00:00:00Z",
            edited_at: null,
          },
          {
            id: 2,
            title: "Draft",
            description: "",
            url: "https://dev.to/noa_f/two",
            canonical_url: null,
            published_at: null,
            edited_at: null,
          },
        ]),
    });
    expect(result.items.map((i) => i.title)).toEqual(["Published one"]);
    expect(result.items[0].urls).toHaveLength(1);
  });
});

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>Blog</title>
<item><title><![CDATA[Idempotency &amp; retries]]></title><link>https://blog.example.com/idempotency/</link><description>&lt;p&gt;Three patterns&lt;/p&gt;</description><pubDate>Mon, 19 Jan 2026 08:00:00 GMT</pubDate></item>
<item><title>No link item</title></item>
</channel></rss>`;

const ATOM = `<?xml version="1.0" encoding="utf-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Blog</title>
<entry><title type="html">Atom post</title><link href="https://blog.example.com/atom-post/" rel="alternate" type="text/html"/><link href="https://blog.example.com/feed.xml" rel="self"/><published>2026-06-25T00:00:00+00:00</published><updated>2026-07-01T00:00:00+00:00</updated><summary>Summary text</summary></entry>
</feed>`;

describe("RSS/Atom importer", () => {
  it("parses RSS 2.0 items with links and skips items without one", () => {
    const items = parseFeed(RSS);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: "Idempotency & retries", description: "Three patterns", firstPublishedAt: "2026-01-19" });
  });

  it("parses Atom entries using the alternate link", () => {
    const [entry] = parseFeed(ATOM);
    expect(entry.urls[0].url).toBe("https://blog.example.com/atom-post/");
    expect(entry).toMatchObject({ firstPublishedAt: "2026-06-25", lastUpdatedAt: "2026-07-01" });
  });

  it("refuses DTDs and entity declarations (XXE, entity expansion)", () => {
    const xxe = `<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x SYSTEM "file:///etc/passwd">]><rss><channel><item><title>&x;</title></item></channel></rss>`;
    expect(() => parseFeed(xxe)).toThrow(ImportError);
  });

  it("rejects documents that are not feeds", () => {
    expect(() => parseFeed("<html><body>hi</body></html>")).toThrow(/isn't an RSS or Atom feed/);
  });

  it("discovers the feed from a blog home page", async () => {
    expect(
      discoverFeedUrl('<head><link rel="alternate" type="application/atom+xml" href="/feed.xml"></head>', "https://blog.example.com/"),
    ).toBe("https://blog.example.com/feed.xml");
    const result = await importRss("blog.example.com", 10, {
      resolver,
      transport: async (url) =>
        url.pathname === "/feed.xml"
          ? new Response(ATOM, { headers: { "content-type": "application/atom+xml" } })
          : new Response('<html><head><link rel="alternate" type="application/atom+xml" href="/feed.xml"></head></html>', {
              headers: { "content-type": "text/html; charset=utf-8" },
            }),
    });
    expect(result.items).toHaveLength(1);
  });
});

describe("archived repositories", () => {
  it("belong to the year they were created, not to the year they were archived", () => {
    const repo = { ...REPOS[0], archived: true, created_at: "2022-03-16T00:00:00Z", pushed_at: "2026-05-24T00:00:00Z" };
    expect(mapRepo(repo as Parameters<typeof mapRepo>[0]).lastUpdatedAt).toBeNull();
    expect(mapRepo(REPOS[0] as Parameters<typeof mapRepo>[0]).lastUpdatedAt).toBe("2026-10-02");
  });
});
