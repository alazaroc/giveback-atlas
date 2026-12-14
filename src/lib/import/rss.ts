import { XMLParser } from "fast-xml-parser";
import { canonicalKey } from "../dedupe/canonical";
import { SafeFetchError, safeFetch, type SafeFetchOptions } from "../net/safeFetch";
import { toIsoDate, toPlainText } from "../net/sanitize";
import { LIMITS } from "../domain/types";
import { isHttpUrl } from "../domain/validate";
import { ImportError, type ImportResult, type ImportedItem } from "./types";

const FEED_TYPES = ["application/rss+xml", "application/atom+xml", "application/xml", "text/xml"];
const HTML_TYPES = ["text/html", "application/xhtml+xml"];

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  processEntities: false, // no entity expansion (XXE / billion laughs); text is decoded by toPlainText
  htmlEntities: false,
  textNodeName: "#text",
  trimValues: true,
  parseTagValue: false,
});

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
    doc = parser.parse(xml) as Node;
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

export async function importRss(raw: string, maxItems: number, fetchOptions: Partial<SafeFetchOptions> = {}): Promise<ImportResult> {
  const input = raw.trim().startsWith("http") ? raw.trim() : `https://${raw.trim()}`;
  try {
    let response = await safeFetch(input, { accept: [...FEED_TYPES, ...HTML_TYPES], ...fetchOptions });
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (HTML_TYPES.includes(type)) {
      const feedUrl = discoverFeedUrl(response.body, response.url);
      if (!feedUrl) throw new ImportError("invalid_feed", "We couldn't find a feed on that page. Paste the feed address instead.");
      response = await safeFetch(feedUrl, { accept: FEED_TYPES, ...fetchOptions });
    }
    const items = parseFeed(response.body);
    return { items: items.slice(0, maxItems), partial: items.length > maxItems, notes: [] };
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
