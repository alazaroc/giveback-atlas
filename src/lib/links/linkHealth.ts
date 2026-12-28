import { SafeFetchError, safeFetch } from "@/lib/net/safeFetch";
import type { LinkStatus } from "./linkLabel";

// The pure label helpers live in ./linkLabel so client components never pull in Node's networking.
export { CHECK_VALID_DAYS, linkHealthLabel, type CheckedLink, type LinkStatus } from "./linkLabel";

/** EventBridge calls every 3 days; a run is skipped if one ran less than this ago (a retry, or someone else calling). */
export const MIN_RUN_INTERVAL_HOURS = 60;
const HOUR_MS = 60 * 60 * 1000;

export function isRunDue(lastRunAt: string | null, now: Date = new Date()): boolean {
  if (!lastRunAt) return true;
  const last = Date.parse(lastRunAt);
  return Number.isNaN(last) || now.getTime() - last >= MIN_RUN_INTERVAL_HOURS * HOUR_MS;
}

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
