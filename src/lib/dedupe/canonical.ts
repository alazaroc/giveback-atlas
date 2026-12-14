const TRACKING_PARAMS = /^(utm_[a-z]+|ref|ref_src|fbclid|gclid|mc_cid|mc_eid|igshid|si|source)$/i;

/**
 * Normalizes a URL so that the same resource reached through different links compares equal:
 * lower-case host without `www.`, no default port, no fragment, no tracking parameters,
 * sorted query, no trailing slash, and no `/amp` suffix. Scheme is dropped so http/https match.
 */
export function canonicalUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return raw.trim().toLowerCase();
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const params = [...url.searchParams.entries()].filter(([key]) => !TRACKING_PARAMS.test(key)).sort(([a], [b]) => a.localeCompare(b));
  const query = params.length ? `?${new URLSearchParams(params).toString()}` : "";
  let path = decodeURI(url.pathname)
    .replace(/\/amp\/?$/i, "")
    .replace(/\/index\.html?$/i, "");
  path = path.replace(/\/+$/, "");
  if (host === "github.com") path = path.toLowerCase();
  return `${host}${path}${query}`;
}

const GITHUB_REPO = /^github\.com\/([a-z0-9_.-]+)\/([a-z0-9_.-]+)$/i;
const GITHUB_PR = /^github\.com\/([a-z0-9_.-]+)\/([a-z0-9_.-]+)\/pull\/(\d+)$/i;

/**
 * Stable identity of a contribution. GitHub repositories and pull requests get structured keys;
 * everything else uses the canonical URL. Title is never part of the key.
 */
export function canonicalKey(primary: string): string {
  const url = canonicalUrl(primary);
  const pr = GITHUB_PR.exec(url);
  if (pr) return `github:pr:${pr[1]}/${pr[2]}#${pr[3]}`.toLowerCase();
  const repo = GITHUB_REPO.exec(url);
  if (repo) return `github:repo:${repo[1]}/${repo[2]}`.toLowerCase();
  return `url:${url}`;
}
