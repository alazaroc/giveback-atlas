import { SafeFetchError, safeFetch } from "@/lib/net/safeFetch";

export type LinkStatus = "ok" | "broken";

/** A check older than this no longer vouches for the link, so the page stops showing it. */
export const CHECK_VALID_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 2xx is ok; 404 and 410 are broken. Everything else (bot walls, rate limits, server errors) says nothing
 * about the link, so it stays unknown and is retried on a later run.
 */
export function classifyStatus(status: number): LinkStatus | null {
  if (status >= 200 && status < 300) return "ok";
  if (status === 404 || status === 410) return "broken";
  return null;
}

type Probe = typeof safeFetch;

export async function checkLink(url: string, probe: Probe = safeFetch): Promise<LinkStatus | null> {
  try {
    const response = await probe(url, { accept: ["*/*"], probe: true });
    return classifyStatus(response.status);
  } catch (error) {
    if (error instanceof SafeFetchError && error.code === "dns_failed") return "broken";
    return null;
  }
}

export interface CheckedLink {
  checkStatus?: LinkStatus | null;
  checkedAt?: string | null;
}

/** What a visitor sees next to a link: a recent successful check, a broken warning, or nothing. */
export function linkHealthLabel(link: CheckedLink, now: Date = new Date()): { kind: LinkStatus; date: string } | null {
  if (!link.checkStatus || !link.checkedAt) return null;
  const checked = new Date(link.checkedAt);
  if (Number.isNaN(checked.getTime())) return null;
  if (link.checkStatus === "ok" && now.getTime() - checked.getTime() > CHECK_VALID_DAYS * DAY_MS) return null;
  return {
    kind: link.checkStatus,
    date: checked.toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
  };
}

/** Runs `worker` over `items` with at most `limit` in flight. */
export async function mapLimited<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function lane() {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return results;
}
