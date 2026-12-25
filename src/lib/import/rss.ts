import { canonicalKey } from "../dedupe/canonical";
import { SafeFetchError, safeFetch, type SafeFetchOptions } from "../net/safeFetch";
import { toIsoDate, toPlainText } from "../net/sanitize";
import { LIMITS } from "../domain/types";
import { isHttpUrl } from "../domain/validate";
import { isWithinPeriod, type SinceYear } from "./period";
import { findPostsOutsideFeed, xmlParser, type PageMeta } from "./sitemap";
import { ImportError, type ImportResult, type ImportedItem } from "./types";

const FEED_TYPES = ["application/rss+xml", "application/atom+xml", "application/xml", "text/xml"];
const HTML_TYPES = ["text/html", "application/xhtml+xml"];

type Node = Record<string, unknown>;

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function text(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "#text" in value) return String((value as Node)["#text"] ?? "");
  return "";
}

function stripCdata(value: string): string {
  return value.replace(/^<!\[CDATA\[|\]\]>$/g, "");
}

/** Finds the feed URL advertised by an HTML page (`<link rel="alternate" type="application/rss+xml">`). */
export function discoverFeedUrl(html: string, pageUrl: string): string | null {
  const head = html.slice(0, 200_000);
  const links = head.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of links) {
    if (!/rel=["']?alternate/i.test(tag)) continue;
    if (!/type=["']?application\/(rss|atom)\+xml/i.test(tag)) continue;
    const href = /href=["']([^"']+)["']/i.exec(tag)?.[1];
    if (href) return new URL(href, pageUrl).toString();
  }
  return null;
}

function entryLink(entry: Node): string | null {
  for (const link of asArray(entry.link as unknown)) {
    if (typeof link === "string" && isHttpUrl(link)) return link;
    if (link && typeof link === "object") {
      const node = link as Node;
      const rel = (node["@rel"] as string | undefined) ?? "alternate";
      const href = node["@href"] as string | undefined;
      if (rel === "alternate" && href && isHttpUrl(href)) return href;
    }
  }
  const guid = text(entry.guid);
  return isHttpUrl(guid) ? guid : null;
}

function toItem(link: string, title: string, summary: string, published: unknown, updated: unknown): ImportedItem {
  return {
    externalId: `rss:${canonicalKey(link)}`,
    canonicalKey: canonicalKey(link),
    sourcePlatform: "rss",
    category: "articles_resources",
    role: "author",
    title: toPlainText(stripCdata(title), LIMITS.title),
    description: toPlainText(stripCdata(summary), LIMITS.description),
    urls: [{ url: link, kind: "article", isCanonical: true }],
    firstPublishedAt: toIsoDate(text(published)),
    lastUpdatedAt: toIsoDate(text(updated)),
    verified: false,
  };
}

/** Parses RSS 2.0 or Atom into candidates. Throws ImportError("invalid_feed") for anything else. */
export function parseFeed(xml: string): ImportedItem[] {
  if (/<!DOCTYPE[^>]*\[/i.test(xml) || /<!ENTITY/i.test(xml)) {
    throw new ImportError("invalid_feed", "This feed uses features we don't read for safety.");
  }
  let doc: Node;
  try {
    doc = xmlParser.parse(xml) as Node;
  } catch {
    throw new ImportError("invalid_feed", "We couldn't read that feed.");
  }
  const rss = doc.rss as Node | undefined;
  if (rss?.channel) {
    const channel = rss.channel as Node;
    return asArray(channel.item as Node[])
      .map((item) => {
        const link = entryLink(item);
        return link ? toItem(link, text(item.title), text(item.description), item.pubDate, item["dc:date"]) : null;
      })
      .filter((i): i is ImportedItem => i !== null && i.title.length >= 3);
  }
  const feed = doc.feed as Node | undefined;
  if (feed) {
    return asArray(feed.entry as Node[])
      .map((entry) => {
        const link = entryLink(entry);
        const summary = text(entry.summary) || text(entry.content);
        return link ? toItem(link, text(entry.title), summary, entry.published ?? entry.updated, entry.updated) : null;
      })
      .filter((i): i is ImportedItem => i !== null && i.title.length >= 3);
  }
  throw new ImportError("invalid_feed", "That address isn't an RSS or Atom feed.");
}

function pageToItem(meta: PageMeta): ImportedItem | null {
  const item = toItem(meta.url, meta.title, meta.description, meta.published, null);
  return item.title.length >= 3 ? item : null;
}

function oldestYear(items: ImportedItem[]): number | null {
  const years = items.map((i) => (i.firstPublishedAt ? Number(i.firstPublishedAt.slice(0, 4)) : NaN)).filter(Number.isFinite);
  return years.length ? Math.min(...years) : null;
}

/** A feed lists only its latest posts: it may be missing what the period asks for when that reaches before its oldest post. */
function mayBeTruncated(items: ImportedItem[], since: SinceYear): boolean {
  if (items.length === 0) return false;
  const oldest = oldestYear(items);
  return since === null || oldest === null || since <= oldest;
}

function feedWindowNote(items: ImportedItem[]): string | null {
  const dates = items
    .map((i) => i.firstPublishedAt)
    .filter((d): d is string => !!d)
    .sort();
  if (dates.length === 0) return null;
  return `This feed only lists its ${items.length} latest posts (the oldest from ${dates[0].slice(0, 7)}). Older posts aren't in it: add the ones you want by hand.`;
}

export async function importRss(
  raw: string,
  maxItems: number,
  fetchOptions: Partial<SafeFetchOptions> = {},
  since: SinceYear = null,
): Promise<ImportResult> {
  const input = raw.trim().startsWith("http") ? raw.trim() : `https://${raw.trim()}`;
  try {
    let response = await safeFetch(input, { accept: [...FEED_TYPES, ...HTML_TYPES], ...fetchOptions });
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (HTML_TYPES.includes(type)) {
      const feedUrl = discoverFeedUrl(response.body, response.url);
      if (!feedUrl) throw new ImportError("invalid_feed", "We couldn't find a feed on that page. Paste the feed address instead.");
      response = await safeFetch(feedUrl, { accept: FEED_TYPES, ...fetchOptions });
    }
    const feedItems = parseFeed(response.body);
    const notes: string[] = [];
    let items = feedItems;
    if (mayBeTruncated(feedItems, since)) {
      const extra = await findMoreFromSiteMap(feedItems, fetchOptions, since);
      if (extra.length > 0) {
        items = [...feedItems, ...extra];
        notes.push(`${feedItems.length} from the feed, ${extra.length} more found in the site map.`);
      } else {
        const note = feedWindowNote(feedItems);
        if (note) notes.push(note);
      }
    }
    return { items: items.slice(0, maxItems), partial: items.length > maxItems, notes };
  } catch (error) {
    if (error instanceof ImportError) throw error;
    if (error instanceof SafeFetchError && error.status === 404) throw new ImportError("not_found", "That page doesn't exist.");
    if (error instanceof SafeFetchError && error.status === 429) {
      throw new ImportError("rate_limited", "That website is limiting requests. Try again later.", 120);
    }
    if (error instanceof SafeFetchError) throw new ImportError("upstream_error", error.message);
    throw new ImportError("upstream_error", "We couldn't read that feed.");
  }
}

async function findMoreFromSiteMap(
  feedItems: ImportedItem[],
  fetchOptions: Partial<SafeFetchOptions>,
  since: SinceYear,
): Promise<ImportedItem[]> {
  const links = feedItems.map((i) => i.urls[0].url);
  const pages = await findPostsOutsideFeed(links, fetchOptions);
  return pages.map(pageToItem).filter((i): i is ImportedItem => i !== null && isWithinPeriod(i, since));
}
