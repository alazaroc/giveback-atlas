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
