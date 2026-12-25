import { XMLParser } from "fast-xml-parser";
import { canonicalKey } from "../dedupe/canonical";
import { safeFetch, type SafeFetchOptions } from "../net/safeFetch";
import { isHttpUrl } from "../domain/validate";

/** Feeds list only their latest posts. The site map lists them all, so it fills the gap, within hard limits. */
export const SITEMAP_LIMITS = {
  maxPages: 100,
  concurrency: 4,
  budgetMs: 25_000,
  maxChildSitemaps: 5,
  maxUrls: 5_000,
} as const;

const XML_TYPES = ["application/xml", "text/xml"];
const HTML_TYPES = ["text/html", "application/xhtml+xml"];

/** Same settings for every XML we read: no entity expansion (XXE / billion laughs). */
export const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  processEntities: false,
  htmlEntities: false,
  textNodeName: "#text",
  trimValues: true,
  parseTagValue: false,
});

type Node = Record<string, unknown>;
type FetchOptions = Partial<SafeFetchOptions>;

export interface PageMeta {
  url: string;
  title: string;
  description: string;
  published: string | null;
}

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function locs(nodes: unknown): string[] {
  return asArray(nodes as Node | Node[] | undefined)
    .map((n) => (typeof n?.loc === "string" ? n.loc : ""))
    .filter((loc) => isHttpUrl(loc));
}

/** Reads a sitemap document: page URLs, or the child sitemaps of an index. Never expands entities. */
export function parseSitemap(xml: string): { urls: string[]; sitemaps: string[] } {
  if (/<!DOCTYPE[^>]*\[/i.test(xml) || /<!ENTITY/i.test(xml)) return { urls: [], sitemaps: [] };
  try {
    const doc = xmlParser.parse(xml) as Node;
    return {
      urls: locs((doc.urlset as Node | undefined)?.url),
      sitemaps: locs((doc.sitemapindex as Node | undefined)?.sitemap),
    };
  } catch {
    return { urls: [], sitemaps: [] };
  }
}

const SITEMAP_LINE = /^\s*sitemap:\s*(\S+)/gim;

export function sitemapsFromRobots(robots: string): string[] {
  return [...robots.matchAll(SITEMAP_LINE)].map((m) => m[1]).filter((u) => isHttpUrl(u));
}

/** Path segments with numbers replaced by "#", so /2026/02/ and /2025/11/ are the same shape. */
function shape(path: string): string[] {
  return path
    .split("/")
    .filter(Boolean)
    .map((s) => (/^\d+$/.test(s) ? "#" : s.toLowerCase()));
}

/**
 * Where a feed's posts live: the parent folders of its items (e.g. /posts/, /tutorials/) and their depth.
 * A page qualifies only if it sits in one of those folders, so the language sections (/es/...) and pages
 * such as /about/ or /tags/x/ stay out. Items at the site root give no folder to match, so they add none.
 */
export function postFolders(itemUrls: string[]): Set<string> {
  const folders = new Set<string>();
  for (const raw of itemUrls) {
    const segments = shape(new URL(raw).pathname);
    if (segments.length >= 2) folders.add(`${segments.slice(0, -1).join("/")}|${segments.length}`);
  }
  return folders;
}

export function isPostUrl(raw: string, host: string, folders: Set<string>): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.hostname !== host) return false;
  const segments = shape(url.pathname);
  return segments.length >= 2 && folders.has(`${segments.slice(0, -1).join("/")}|${segments.length}`);
}

async function fetchText(url: string, accept: string[], fetchOptions: FetchOptions): Promise<string | null> {
  try {
    return (await safeFetch(url, { ...fetchOptions, accept })).body;
  } catch {
    return null;
  }
}

async function collectUrls(host: string, origin: string, fetchOptions: FetchOptions, deadline: number): Promise<string[]> {
  const robots = await fetchText(`${origin}/robots.txt`, ["text/plain"], fetchOptions);
  const roots = (robots ? sitemapsFromRobots(robots) : []).filter((u) => new URL(u).hostname === host);
  const queue = roots.length > 0 ? roots : [`${origin}/sitemap.xml`];
  const urls: string[] = [];
  let children = 0;
  for (const sitemapUrl of queue) {
    if (Date.now() > deadline) break;
    const xml = await fetchText(sitemapUrl, XML_TYPES, fetchOptions);
    if (!xml) continue;
    const parsed = parseSitemap(xml);
    urls.push(...parsed.urls);
    // An index is followed one level only; deeper indexes are not.
    for (const child of parsed.sitemaps) {
      if (children >= SITEMAP_LIMITS.maxChildSitemaps || Date.now() > deadline) break;
      children += 1;
      const childXml = await fetchText(child, XML_TYPES, fetchOptions);
      if (childXml) urls.push(...parseSitemap(childXml).urls);
    }
    if (urls.length >= SITEMAP_LIMITS.maxUrls) break;
  }
  return urls.slice(0, SITEMAP_LIMITS.maxUrls);
}

function metaTags(html: string): Map<string, string> {
  const tags = new Map<string, string>();
  for (const tag of html.slice(0, 300_000).match(/<meta\b[^>]*>/gi) ?? []) {
    const key = /\b(?:property|name)=["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
    const content = /\bcontent=(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    const value = content?.[1] ?? content?.[2];
    if (key && value && !tags.has(key)) tags.set(key, value);
  }
  return tags;
}

/** Title, description and publication date of an article page, from the tags every blog engine emits. */
export function readPageMeta(html: string, url: string): PageMeta {
  const meta = metaTags(html);
  const title = meta.get("og:title") ?? /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "";
  const published =
    meta.get("article:published_time") ??
    /"datePublished"\s*:\s*"([^"]+)"/.exec(html)?.[1] ??
    /<time\b[^>]*\bdatetime=["']([^"']+)["']/i.exec(html)?.[1] ??
    null;
  return { url, title, description: meta.get("og:description") ?? meta.get("description") ?? "", published };
}

async function mapLimited<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/**
 * Posts of the site that the feed does not list, read from its site map. Best effort: any failure
 * (no site map, a slow page, a page without data) just yields fewer items, never an error.
 */
export async function findPostsOutsideFeed(feedLinks: string[], fetchOptions: FetchOptions = {}): Promise<PageMeta[]> {
  if (feedLinks.length === 0) return [];
  const first = new URL(feedLinks[0]);
  const folders = postFolders(feedLinks);
  if (folders.size === 0) return [];
  const known = new Set(feedLinks.map(canonicalKey));
  const deadline = Date.now() + SITEMAP_LIMITS.budgetMs;

  const urls = await collectUrls(first.hostname, first.origin, fetchOptions, deadline);
  const candidates = [...new Set(urls.filter((u) => isPostUrl(u, first.hostname, folders)).map(canonicalKey))].filter(
    (key) => !known.has(key),
  );
  const byKey = new Map(urls.map((u) => [canonicalKey(u), u]));
  const pages = candidates.slice(0, SITEMAP_LIMITS.maxPages).map((key) => byKey.get(key) as string);

  const metas = await mapLimited(pages, SITEMAP_LIMITS.concurrency, async (url) => {
    if (Date.now() > deadline) return null;
    const html = await fetchText(url, HTML_TYPES, fetchOptions);
    return html ? readPageMeta(html, url) : null;
  });
  return metas.filter((m): m is PageMeta => m !== null);
}
