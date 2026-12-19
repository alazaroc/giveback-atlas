import { canonicalKey } from "../dedupe/canonical";
import { SafeFetchError, safeFetch, type SafeFetchOptions } from "../net/safeFetch";
import { toIsoDate, toPlainText } from "../net/sanitize";
import { LIMITS } from "../domain/types";
import { ImportError, type ImportResult, type ImportedItem } from "./types";

const LOGIN_RE = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const API = "https://api.github.com";

interface GithubRepo {
  name: string;
  full_name: string;
  html_url: string;
  description: string | null;
  homepage: string | null;
  fork: boolean;
  private: boolean;
  archived: boolean;
  created_at: string;
  pushed_at: string;
  owner: { login: string };
}

interface GithubSearchItem {
  title: string;
  html_url: string;
  repository_url: string;
  user: { login: string };
  pull_request?: { merged_at: string | null; html_url: string };
  closed_at: string | null;
  number: number;
}

export function parseGithubLogin(raw: string): string {
  const login = raw
    .trim()
    .replace(/^@/, "")
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .split(/[/?#]/)[0];
  if (!LOGIN_RE.test(login)) throw new ImportError("invalid_input", "That doesn't look like a GitHub username.");
  return login;
}

function githubHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "x-github-api-version": "2022-11-28" };
  // Read-only token for PUBLIC data only (raises the rate limit). Never a user's token.
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return headers;
}

async function getJson<T>(path: string, fetchOptions: Partial<SafeFetchOptions>): Promise<T> {
  try {
    const response = await safeFetch(`${API}${path}`, {
      accept: ["application/json"],
      headers: githubHeaders(),
      ...fetchOptions,
    });
    return JSON.parse(response.body) as T;
  } catch (error) {
    if (error instanceof SafeFetchError && error.status === 404) {
      throw new ImportError("not_found", "We couldn't find that GitHub user.");
    }
    if (error instanceof SafeFetchError && (error.status === 403 || error.status === 429)) {
      const reset = Number(error.headers?.get("x-ratelimit-reset") ?? 0);
      const wait = reset ? Math.max(60, reset - Math.floor(Date.now() / 1000)) : 300;
      throw new ImportError("rate_limited", "GitHub is limiting requests right now. Try again in a few minutes.", wait);
    }
    if (error instanceof SafeFetchError) throw new ImportError("upstream_error", error.message);
    throw new ImportError("upstream_error", "GitHub sent an answer we couldn't read.");
  }
}

export function mapRepo(repo: GithubRepo): ImportedItem {
  const urls: ImportedItem["urls"] = [{ url: repo.html_url, kind: "repo", isCanonical: true }];
  if (repo.homepage && /^https:\/\//i.test(repo.homepage) && !/github\.com/i.test(repo.homepage)) {
    urls.push({ url: repo.homepage, kind: "app", isCanonical: false });
  }
  return {
    externalId: `github:repo:${repo.full_name}`.toLowerCase(),
    canonicalKey: canonicalKey(repo.html_url),
    sourcePlatform: "github",
    category: "open_source_projects",
    role: "creator",
    title: toPlainText(repo.name.replace(/[-_]+/g, " "), LIMITS.title),
    description: toPlainText(repo.description ?? "", LIMITS.description),
    urls,
    firstPublishedAt: toIsoDate(repo.created_at),
    // An archived repository is finished: it belongs to the year it was created, not to the year it was archived.
    lastUpdatedAt: repo.archived ? null : toIsoDate(repo.pushed_at),
    verified: false,
  };
}

export function mapPullRequest(item: GithubSearchItem): ImportedItem | null {
  const merged = item.pull_request?.merged_at;
  if (!merged) return null;
  const repo = item.repository_url.replace(`${API}/repos/`, "");
  return {
    externalId: `github:pr:${repo}#${item.number}`.toLowerCase(),
    canonicalKey: canonicalKey(item.html_url),
    sourcePlatform: "github",
    category: "open_source_collaborations",
    role: "contributor",
    title: toPlainText(item.title, LIMITS.title),
    description: toPlainText(`Merged pull request to ${repo}.`, LIMITS.description),
    urls: [{ url: item.html_url, kind: "repo", isCanonical: true }],
    firstPublishedAt: toIsoDate(merged),
    lastUpdatedAt: null,
    verified: false,
  };
}

/**
 * Public GitHub import: the user's own public, non-fork repositories and merged pull requests
 * they authored in repositories owned by someone else. Never reads commits, issues, stars or private data.
 */
export async function importGithub(raw: string, maxItems: number, fetchOptions: Partial<SafeFetchOptions> = {}): Promise<ImportResult> {
  const login = parseGithubLogin(raw);
  const notes: string[] = [];

  const repos = await getJson<GithubRepo[]>(`/users/${encodeURIComponent(login)}/repos?type=owner&sort=pushed&per_page=100`, fetchOptions);
  const owned = repos.filter((r) => !r.fork && !r.private && r.owner.login.toLowerCase() === login.toLowerCase()).map(mapRepo);

  const query = encodeURIComponent(`author:${login} is:pr is:merged -user:${login} archived:false`);
  const search = await getJson<{ items: GithubSearchItem[]; total_count: number }>(
    `/search/issues?q=${query}&per_page=50&sort=updated`,
    fetchOptions,
  );
  const prs = search.items
    .filter((i) => !i.repository_url.toLowerCase().includes(`/repos/${login.toLowerCase()}/`))
    .map(mapPullRequest)
    .filter((i): i is ImportedItem => i !== null);
  if (search.total_count > search.items.length) {
    notes.push("Only your 50 most recent merged pull requests were checked. Add older ones by hand.");
  }

  const items = [...owned, ...prs];
  return { items: items.slice(0, maxItems), partial: items.length > maxItems, notes };
}
