import { canonicalKey, canonicalUrl } from "../dedupe/canonical";
import { SafeFetchError, safeFetch, type SafeFetchOptions } from "../net/safeFetch";
import { toIsoDate, toPlainText } from "../net/sanitize";
import { LIMITS } from "../domain/types";
import { isHttpUrl } from "../domain/validate";
import { ImportError, type ImportResult, type ImportedItem } from "./types";

const USERNAME_RE = /^[a-z0-9_]{1,30}$/i;

interface DevtoArticle {
  id: number;
  title: string;
  description: string;
  url: string;
  canonical_url: string | null;
  published_at: string | null;
  edited_at: string | null;
}

export function parseDevtoUsername(raw: string): string {
  const username = raw
    .trim()
    .replace(/^@/, "")
    .replace(/^https?:\/\/(www\.)?dev\.to\//i, "")
    .split(/[/?#]/)[0];
  if (!USERNAME_RE.test(username)) throw new ImportError("invalid_input", "That doesn't look like a DEV username.");
  return username;
}

/** A DEV.to crosspost keeps the original article as its canonical link, so both map to one contribution. */
export function mapDevtoArticle(article: DevtoArticle): ImportedItem {
  const original =
    article.canonical_url && isHttpUrl(article.canonical_url) && canonicalUrl(article.canonical_url) !== canonicalUrl(article.url)
      ? article.canonical_url
      : null;
  const urls: ImportedItem["urls"] = original
    ? [
        { url: original, kind: "article", isCanonical: true },
        { url: article.url, kind: "article", isCanonical: false },
      ]
    : [{ url: article.url, kind: "article", isCanonical: true }];
  return {
    externalId: `devto:${article.id}`,
    canonicalKey: canonicalKey(original ?? article.url),
    sourcePlatform: "devto",
    category: "articles_resources",
    role: "author",
    title: toPlainText(article.title, LIMITS.title),
    description: toPlainText(article.description, LIMITS.description),
    urls,
    firstPublishedAt: toIsoDate(article.published_at),
    lastUpdatedAt: toIsoDate(article.edited_at),
    verified: false,
  };
}

const PAGE_SIZE = 100;
const MAX_PAGES = 5;

async function fetchArticles(username: string, fetchOptions: Partial<SafeFetchOptions>): Promise<DevtoArticle[]> {
  const articles: DevtoArticle[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await safeFetch(
      `https://dev.to/api/articles?username=${encodeURIComponent(username)}&per_page=${PAGE_SIZE}&page=${page}`,
      {
        accept: ["application/json"],
        ...fetchOptions,
      },
    );
    const batch = JSON.parse(response.body) as DevtoArticle[];
    if (!Array.isArray(batch)) throw new ImportError("upstream_error", "DEV sent an answer we couldn't read.");
    articles.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return articles;
}

export async function importDevto(raw: string, maxItems: number, fetchOptions: Partial<SafeFetchOptions> = {}): Promise<ImportResult> {
  const username = parseDevtoUsername(raw);
  let articles: DevtoArticle[];
  try {
    articles = await fetchArticles(username, fetchOptions);
  } catch (error) {
    if (error instanceof ImportError) throw error;
    if (error instanceof SafeFetchError && error.status === 404) throw new ImportError("not_found", "We couldn't find that DEV user.");
    if (error instanceof SafeFetchError && error.status === 429) {
      throw new ImportError("rate_limited", "DEV is limiting requests right now. Try again in a minute.", 60);
    }
    if (error instanceof SafeFetchError) throw new ImportError("upstream_error", error.message);
    throw new ImportError("upstream_error", "DEV sent an answer we couldn't read.");
  }
  const items = articles.filter((a) => a.published_at && isHttpUrl(a.url)).map(mapDevtoArticle);
  return { items: items.slice(0, maxItems), partial: items.length > maxItems, notes: [] };
}
