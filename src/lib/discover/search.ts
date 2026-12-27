import { activityDate, belongsToYear, isPublicContribution, yearsOf } from "../domain/publication";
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
  /** "recent" (the last 12 months, the default), one year, or "all". Older work is often out of date. */
  period: DiscoverPeriod;
}

export type DiscoverPeriod = "recent" | "all" | number;

const RECENT_DAYS = 365;
const DAY_MS = 86_400_000;

export interface DiscoverResult {
  people: DiscoverPerson[];
  /** Matching contributions, newest first. Never ordered by popularity. */
  items: (DiscoverItem & { person: DiscoverPerson })[];
  /** Categories that have at least one public contribution, for the filter chips. */
  categories: Category[];
}

const MAX_QUERY = 100;
const MAX_PAGE = 1000;

function parsePeriod(raw: string | undefined): DiscoverPeriod {
  if (raw === "all") return "all";
  const year = Number(raw);
  return /^\d{4}$/.test(raw ?? "") && year >= 2000 && year <= 2100 ? year : "recent";
}

/** Reads the query string defensively: unknown values fall back to the defaults and long queries are cut. */
export function parseDiscoverQuery(search: {
  q?: string;
  category?: string;
  country?: string;
  view?: string;
  page?: string;
  period?: string;
}): DiscoverQuery {
  const q = (search.q ?? "").trim().toLowerCase().slice(0, MAX_QUERY);
  const category = CATEGORIES.includes(search.category as Category) ? (search.category as Category) : null;
  const country = typeof search.country === "string" && Object.hasOwn(COUNTRY_NAMES, search.country) ? search.country : null;
  const view = DISCOVER_VIEWS.find((v) => v === search.view) ?? "contributions";
  const page = Math.min(MAX_PAGE, Math.max(1, Math.floor(Number(search.page)) || 1));
  return { q, category, country, view, page, period: parsePeriod(search.period) };
}

type Dated = Pick<Contribution, "firstPublishedAt" | "lastUpdatedAt" | "sourcePlatform">;

/** Whether a contribution falls in the period: recent means active in the last 12 months (maintained code counts). */
export function inPeriod(c: Dated, period: DiscoverPeriod, today: Date): boolean {
  if (period === "all") return true;
  if (typeof period === "number") return belongsToYear(c, period);
  const date = activityDate(c);
  if (!date) return false;
  const since = new Date(today.getTime() - RECENT_DAYS * DAY_MS).toISOString().slice(0, 10);
  return date >= since;
}

/** Years that have public contributions, newest first, for the period filter. */
export function periodYears(items: DiscoverItem[]): number[] {
  return [...new Set(items.filter(isPublicContribution).flatMap(yearsOf))].sort((a, b) => b - a);
}

/** Newest activity first (a repo updated last week ranks above an old article); undated last. */
function byActivityDesc<T extends Dated & Pick<Contribution, "title">>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const byDate = (activityDate(b) ?? "").localeCompare(activityDate(a) ?? "");
    return byDate !== 0 ? byDate : a.title.localeCompare(b.title);
  });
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
export function searchDiscover(
  allPeople: DiscoverPerson[],
  items: DiscoverItem[],
  query: DiscoverQuery,
  today: Date = new Date(),
): DiscoverResult {
  const people = query.country ? allPeople.filter((p) => p.country === query.country) : allPeople;
  const byOwner = new Map(people.map((p) => [p.ownerId, p]));
  const visible = items.filter((c) => isPublicContribution(c) && byOwner.has(c.ownerId));

  const matchingItems = byActivityDesc(
    visible.filter(
      (c) =>
        inPeriod(c, query.period, today) &&
        (!query.category || c.category === query.category) &&
        matches(`${c.title} ${c.description}`, query.q),
    ),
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
