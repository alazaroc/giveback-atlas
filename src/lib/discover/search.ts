import { isPublicContribution, sortByDateDesc } from "../domain/publication";
import { CATEGORIES, type Category, type Contribution } from "../domain/types";

export interface DiscoverPerson {
  ownerId: string;
  slug: string;
  displayName: string;
  bio: string;
  country: string | null;
}

export interface DiscoverItem extends Contribution {
  ownerId: string;
}

export interface DiscoverQuery {
  q: string;
  category: Category | null;
}

export interface DiscoverResult {
  people: DiscoverPerson[];
  /** Matching contributions, newest first. Never ordered by popularity. */
  items: (DiscoverItem & { person: DiscoverPerson })[];
  /** Categories that have at least one public contribution, for the filter chips. */
  categories: Category[];
}

const MAX_QUERY = 100;

/** Reads `?q=` and `?category=` defensively: unknown categories are ignored and long queries are cut. */
export function parseDiscoverQuery(search: { q?: string; category?: string }): DiscoverQuery {
  const q = (search.q ?? "").trim().toLowerCase().slice(0, MAX_QUERY);
  const category = CATEGORIES.includes(search.category as Category) ? (search.category as Category) : null;
  return { q, category };
}

function matches(text: string, q: string): boolean {
  if (!q) return true;
  const haystack = text.toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

/**
 * Filters the opt-in directory. A person matches when their name or bio matches, or when one of their
 * public contributions does; with a category filter only people with a contribution in it remain.
 */
export function searchDiscover(people: DiscoverPerson[], items: DiscoverItem[], query: DiscoverQuery): DiscoverResult {
  const byOwner = new Map(people.map((p) => [p.ownerId, p]));
  const visible = items.filter((c) => isPublicContribution(c) && byOwner.has(c.ownerId));

  const matchingItems = sortByDateDesc(
    visible.filter((c) => (!query.category || c.category === query.category) && matches(`${c.title} ${c.description}`, query.q)),
  );
  const ownersWithItems = new Set(matchingItems.map((c) => c.ownerId));

  const matchingPeople = people.filter((p) => {
    if (ownersWithItems.has(p.ownerId)) return true;
    if (query.category) return false;
    return matches(`${p.displayName} ${p.bio}`, query.q);
  });

  return {
    people: matchingPeople,
    items: matchingItems.map((c) => ({ ...c, person: byOwner.get(c.ownerId)! })),
    categories: CATEGORIES.filter((cat) => visible.some((c) => c.category === cat)),
  };
}

/** Stable pseudo-random rank of `key` for a given day: same order all day, a new one tomorrow. */
function dailyRank(key: string, day: string): number {
  let hash = 0x811c9dc5;
  for (const ch of `${day}:${key}`) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** People in a fresh order every day, so the first to publish are not always on top (and never by popularity). */
export function dailyPeople<T extends { slug: string }>(people: T[], day: string): T[] {
  return [...people].sort((a, b) => dailyRank(a.slug, day) - dailyRank(b.slug, day));
}

/**
 * Today's mix of contributions: people take turns (one item each, in the day's order), so nobody fills the
 * page and early publishers don't sink. Each person's items rotate daily too.
 */
export function dailyMix<T extends { id: string; ownerId: string }>(items: T[], day: string): T[] {
  const byOwner = new Map<string, T[]>();
  for (const item of items) byOwner.set(item.ownerId, [...(byOwner.get(item.ownerId) ?? []), item]);
  const queues = [...byOwner.entries()]
    .sort(([a], [b]) => dailyRank(a, day) - dailyRank(b, day))
    .map(([, list]) => list.sort((a, b) => dailyRank(a.id, day) - dailyRank(b.id, day)));
  const mixed: T[] = [];
  for (let round = 0; mixed.length < items.length; round++) {
    for (const queue of queues) if (queue[round]) mixed.push(queue[round]);
  }
  return mixed;
}
