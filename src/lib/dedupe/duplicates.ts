import { canonicalUrl } from "./canonical";
import type { ContributionUrl } from "../domain/types";

export interface Comparable {
  id: string;
  title: string;
  canonicalKey: string;
  firstPublishedAt: string | null;
  urls: ContributionUrl[];
}

export interface DuplicateMatch {
  id: string;
  reason: "same_key" | "shared_link" | "similar_title";
  detail: string;
}

const STOP_WORDS = new Set(["a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "my", "your", "how", "i"]);
const SIMILAR_TITLE = 0.6;
const DATE_WINDOW_DAYS = 45;

function tokens(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 1 && !STOP_WORDS.has(t)),
  );
}

/** Jaccard similarity of meaningful words in two titles, from 0 to 1. */
export function titleSimilarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared += 1;
  return shared / (ta.size + tb.size - shared);
}

function daysApart(a: string | null, b: string | null): number {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  return Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
}

/**
 * Finds existing items that may be the same work as `candidate`. Never merges: the owner decides.
 * Link and key matches are strong; a similar title only counts when the dates are close.
 */
export function findDuplicates(candidate: Omit<Comparable, "id">, existing: Comparable[]): DuplicateMatch[] {
  const candidateLinks = new Set(candidate.urls.map((u) => canonicalUrl(u.url)));
  const matches: DuplicateMatch[] = [];
  for (const item of existing) {
    if (item.canonicalKey === candidate.canonicalKey) {
      matches.push({ id: item.id, reason: "same_key", detail: "Same source" });
      continue;
    }
    const shared = item.urls.find((u) => candidateLinks.has(canonicalUrl(u.url)));
    if (shared) {
      matches.push({ id: item.id, reason: "shared_link", detail: `Both link to ${shared.url}` });
      continue;
    }
    const similarity = titleSimilarity(candidate.title, item.title);
    if (similarity >= SIMILAR_TITLE && daysApart(candidate.firstPublishedAt, item.firstPublishedAt) <= DATE_WINDOW_DAYS) {
      matches.push({ id: item.id, reason: "similar_title", detail: `Similar title and date (“${item.title}”)` });
    }
  }
  return matches;
}

/**
 * Merges the links of `incoming` into `target` without losing any, keeping exactly one canonical link
 * (the target's, if it had one). Re-import never changes the target's first published date.
 */
export function mergeUrls(target: ContributionUrl[], incoming: ContributionUrl[]): ContributionUrl[] {
  const seen = new Set(target.map((u) => canonicalUrl(u.url)));
  const merged = [...target];
  for (const u of incoming) {
    const key = canonicalUrl(u.url);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({ ...u, isCanonical: false });
  }
  if (!merged.some((u) => u.isCanonical) && merged[0]) merged[0] = { ...merged[0], isCanonical: true };
  return merged;
}

/** True when the item is already a contribution: same identity or a link the contribution already has. */
export function isInCatalog(candidate: Omit<Comparable, "id">, contributions: Comparable[]): boolean {
  return findDuplicates(candidate, contributions).some((m) => m.reason !== "similar_title");
}

/** Candidates still worth reviewing: pending ones that are not already a contribution. */
export function reviewable<T extends Omit<Comparable, "id"> & { reviewState: string }>(candidates: T[], contributions: Comparable[]): T[] {
  return candidates.filter((c) => c.reviewState === "pending" && !isInCatalog(c, contributions));
}

/** Pending or postponed candidates that are already a contribution: they should be closed as "merged". */
export function staleCandidates<T extends Omit<Comparable, "id"> & { reviewState: string }>(
  candidates: T[],
  contributions: Comparable[],
): T[] {
  return candidates.filter((c) => (c.reviewState === "pending" || c.reviewState === "later") && isInCatalog(c, contributions));
}

/** Candidates that describe the same work as `contribution` (same source or shared link). */
export function candidatesOf<T extends Omit<Comparable, "id">>(contribution: Comparable, candidates: T[]): T[] {
  return candidates.filter((c) => isInCatalog(c, [contribution]));
}
