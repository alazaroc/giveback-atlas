import { describe, expect, it } from "vitest";
import { importRss } from "@/lib/import/rss";
import { isPostUrl, parseSitemap, postFolders, readPageMeta, sitemapsFromRobots } from "@/lib/import/sitemap";
import type { Resolver } from "@/lib/net/safeFetch";

const resolver: Resolver = async () => [{ address: "93.184.216.34", family: 4 }];
const HOST = "https://blog.example.com";

const FEED = `<?xml version="1.0"?><rss version="2.0"><channel><title>Blog</title>
<item><title>Newest post</title><link>${HOST}/posts/newest/</link><pubDate>Mon, 19 Oct 2026 08:00:00 GMT</pubDate></item>
<item><title>Oldest in feed</title><link>${HOST}/posts/oldest-in-feed/</link><pubDate>Mon, 19 Jan 2026 08:00:00 GMT</pubDate></item>
</channel></rss>`;

const SITEMAP = `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${HOST}/posts/newest/</loc></url>
<url><loc>${HOST}/posts/old-dated/</loc></url>
<url><loc>${HOST}/posts/old-undated/</loc></url>
<url><loc>${HOST}/es/posts/old-dated/</loc></url>
<url><loc>${HOST}/about/</loc></url>
<url><loc>${HOST}/tags/aws/</loc></url>
<url><loc>https://other.example.org/posts/foreign/</loc></url>
</urlset>`;

const page = (title: string, date: string | null) =>
  `<html><head><title>${title} | Blog</title><meta property="og:title" content="${title}"/>` +
  `<meta name="description" content="About ${title}"/>${date ? `<meta property="article:published_time" content="${date}"/>` : ""}</head></html>`;

function transport(routes: Record<string, [string, string]>, requested: string[] = []) {
  return async (url: URL) => {
    requested.push(url.pathname);
    const route = routes[url.pathname];
    return route ? new Response(route[0], { headers: { "content-type": route[1] } }) : new Response("nope", { status: 404 });
  };
}

const routes = {
  "/feed.xml": [FEED, "application/rss+xml"],
  "/robots.txt": [`User-agent: *\nSitemap: ${HOST}/sitemap.xml\n`, "text/plain"],
  "/sitemap.xml": [SITEMAP, "application/xml"],
  "/posts/old-dated/": [page("Old dated", "2024-05-02T09:00:00+02:00"), "text/html"],
  "/posts/old-undated/": [page("Old undated", null), "text/html"],
} as Record<string, [string, string]>;

describe("site map fallback", () => {
  it("adds posts the feed does not list, same section only, and keeps undated ones", async () => {
    const requested: string[] = [];
    const result = await importRss(`${HOST}/feed.xml`, 100, { resolver, transport: transport(routes, requested) }, null);
    const titles = result.items.map((i) => i.title).sort();
    expect(titles).toEqual(["Newest post", "Old dated", "Old undated", "Oldest in feed"]);
    expect(result.items.find((i) => i.title === "Old dated")?.firstPublishedAt).toBe("2024-05-02");
    expect(result.items.find((i) => i.title === "Old undated")?.firstPublishedAt).toBeNull();
    expect(result.notes).toEqual(["2 from the feed, 2 more found in the site map."]);
    expect(requested).not.toContain("/es/posts/old-dated/");
    expect(requested).not.toContain("/about/");
    expect(requested).not.toContain("/posts/newest/");
  });

  it("respects the period but keeps undated candidates", async () => {
    const result = await importRss(`${HOST}/feed.xml`, 100, { resolver, transport: transport(routes) }, 2025);
    expect(result.items.map((i) => i.title).sort()).toEqual(["Newest post", "Old undated", "Oldest in feed"]);
  });

  it("does not look at the site map when the period starts after the oldest feed post", async () => {
    const requested: string[] = [];
    const result = await importRss(`${HOST}/feed.xml`, 100, { resolver, transport: transport(routes, requested) }, 2027);
    expect(result.items).toHaveLength(2);
    expect(requested).not.toContain("/sitemap.xml");
    expect(result.notes).toEqual([]);
  });

  it("keeps the add-by-hand note when there is no site map", async () => {
    const result = await importRss(`${HOST}/feed.xml`, 100, { resolver, transport: transport({ "/feed.xml": routes["/feed.xml"] }) }, null);
    expect(result.items).toHaveLength(2);
    expect(result.notes[0]).toMatch(/only lists its 2 latest posts.*add the ones you want by hand/);
  });

  it("falls back to /sitemap.xml and follows a sitemap index one level", async () => {
    const index = `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${HOST}/sm-posts.xml</loc></sitemap></sitemapindex>`;
    const result = await importRss(
      `${HOST}/feed.xml`,
      100,
      {
        resolver,
        transport: transport({
          ...routes,
          "/robots.txt": ["User-agent: *", "text/plain"],
          "/sitemap.xml": [index, "application/xml"],
          "/sm-posts.xml": [SITEMAP, "text/xml"],
        }),
      },
      null,
    );
    expect(result.items).toHaveLength(4);
  });

  it("refuses sitemaps that declare entities", () => {
    expect(parseSitemap(`<!DOCTYPE r [<!ENTITY x "y">]><urlset><url><loc>${HOST}/posts/a/</loc></url></urlset>`).urls).toEqual([]);
  });
});

describe("site map helpers", () => {
  it("reads sitemap lines from robots.txt", () => {
    expect(sitemapsFromRobots("User-agent: *\nSitemap: https://a.com/s.xml\nsitemap: https://a.com/t.xml")).toEqual([
      "https://a.com/s.xml",
      "https://a.com/t.xml",
    ]);
  });

  it("treats numeric segments as one shape (WordPress date permalinks)", () => {
    const folders = postFolders(["https://wp.example.com/2026/02/hello/"]);
    expect(isPostUrl("https://wp.example.com/2023/11/older/", "wp.example.com", folders)).toBe(true);
    expect(isPostUrl("https://wp.example.com/about/", "wp.example.com", folders)).toBe(false);
  });

  it("reads title, description and date from article pages, with fallbacks", () => {
    const html = `<head><title>Plain</title><meta content="Desc" name="description"></head><body><time datetime="2023-01-02">x</time>`;
    expect(readPageMeta(html, "https://a.com/p/x/")).toMatchObject({ title: "Plain", description: "Desc", published: "2023-01-02" });
    expect(readPageMeta(`<script type="application/ld+json">{"datePublished": "2022-03-04"}</script>`, "u").published).toBe("2022-03-04");
  });
});
