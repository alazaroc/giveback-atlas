import { isPublicContribution, sortByDateDesc } from "../domain/publication";
import { CATEGORIES, type Category, type Contribution } from "../domain/types";
import { COUNTRY_NAMES } from "../geo/countries.generated";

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

export const DISCOVER_VIEWS = ["contributions", "people"] as const;
export type DiscoverView = (typeof DISCOVER_VIEWS)[number];

export interface DiscoverQuery {
  q: string;
  category: Category | null;
  /** ISO country code of a listed person's country, or null for all countries. */
  country: string | null;
  view: DiscoverView;
  /** 1-based page of the contributions list. */
  page: number;
}

export interface DiscoverResult {
  people: DiscoverPerson[];
  /** Matching contributions, newest first. Never ordered by popularity. */
  items: (DiscoverItem & { person: DiscoverPerson })[];
  /** Categories that have at least one public contribution, for the filter chips. */
  categories: Category[];
}

const MAX_QUERY = 100;
const MAX_PAGE = 1000;

/** Reads `?q=`, `?category=`, `?country=` and `?view=` defensively: unknown values are ignored and long queries are cut. */
export function parseDiscoverQuery(search: {
  q?: string;
  category?: string;
  country?: string;
  view?: string;
  page?: string;
}): DiscoverQuery {
  const q = (search.q ?? "").trim().toLowerCase().slice(0, MAX_QUERY);
  const category = CATEGORIES.includes(search.category as Category) ? (search.category as Category) : null;
  const country = typeof search.country === "string" && Object.hasOwn(COUNTRY_NAMES, search.country) ? search.country : null;
  const view = DISCOVER_VIEWS.find((v) => v === search.view) ?? "contributions";
  const page = Math.min(MAX_PAGE, Math.max(1, Math.floor(Number(search.page)) || 1));
  return { q, category, country, view, page };
}

/** Countries that have at least one listed person, with how many, sorted by country name. */
export function countryCounts(people: DiscoverPerson[]): { code: string; name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of people) if (p.country && COUNTRY_NAMES[p.country]) counts.set(p.country, (counts.get(p.country) ?? 0) + 1);
  return [...counts.entries()]
    .map(([code, count]) => ({ code, name: COUNTRY_NAMES[code], count }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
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
export function searchDiscover(allPeople: DiscoverPerson[], items: DiscoverItem[], query: DiscoverQuery): DiscoverResult {
  const people = query.country ? allPeople.filter((p) => p.country === query.country) : allPeople;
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
