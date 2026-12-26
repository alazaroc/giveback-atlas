import { CATEGORIES, type Category, type Contribution, type CountVisibility, type Yearbook } from "./types";

/** A contribution the owner approved and did not hide. Publication of the profile is checked separately. */
export function isPublicContribution(c: Pick<Contribution, "editorialStatus" | "visibility">): boolean {
  return c.editorialStatus === "approved" && c.visibility === "visible";
}

export function yearOf(c: Pick<Contribution, "firstPublishedAt">): number | null {
  return c.firstPublishedAt ? Number(c.firstPublishedAt.slice(0, 4)) : null;
}

type Dated = Pick<Contribution, "firstPublishedAt" | "lastUpdatedAt" | "sourcePlatform">;

/**
 * The years a contribution belongs to: the year it was first published and, for code on GitHub that people keep
 * maintaining, the year of its latest activity. An article edited later still belongs to the year it came out.
 */
export function yearsOf(c: Dated): number[] {
  const first = yearOf(c);
  const last = c.sourcePlatform === "github" && c.lastUpdatedAt ? Number(c.lastUpdatedAt.slice(0, 4)) : null;
  return [...new Set([first, last].filter((y): y is number => Number.isInteger(y)))];
}

export function belongsToYear(c: Dated, year: number): boolean {
  return yearsOf(c).includes(year);
}

/** The most recent year a contribution belongs to: where the profile and the yearbook year picker place it. */
export function latestYearOf(c: Dated): number | null {
  const years = yearsOf(c);
  return years.length ? Math.max(...years) : null;
}

/** Every year with at least one public contribution, newest first. Each of them has a page of its own. */
export function publicYears(contributions: Contribution[]): number[] {
  const years = new Set(contributions.filter(isPublicContribution).flatMap(yearsOf));
  return [...years].sort((a, b) => b - a);
}

/** The date that places a contribution in time: its latest activity for maintained code, else when it came out. */
export function activityDate(c: Dated): string | null {
  const last = c.sourcePlatform === "github" ? c.lastUpdatedAt : null;
  return last && (!c.firstPublishedAt || last > c.firstPublishedAt) ? last : c.firstPublishedAt;
}

/** Highlights shown when the owner picked none: the latest few of that year, so nothing looks empty. */
export const DEFAULT_HIGHLIGHTS = 3;

/**
 * The highlights to show for a yearbook, in order and each once: the owner's picks (a favorite saved by older
 * versions goes first) or, if there are none, the year's most recent public contributions. Picking stays optional.
 */
export function highlightIds(yearbook: Pick<Yearbook, "year" | "featuredIds" | "favoriteId">, contributions: Contribution[]): string[] {
  const picked = [...new Set([...(yearbook.favoriteId ? [yearbook.favoriteId] : []), ...yearbook.featuredIds])];
  if (picked.length) return picked;
  return sortByDateDesc(contributions.filter((c) => isPublicContribution(c) && belongsToYear(c, yearbook.year)))
    .slice(0, DEFAULT_HIGHLIGHTS)
    .map((c) => c.id);
}

/**
 * Per-category counts of public contributions, optionally limited to a year.
 * Only categories the owner chose to show are returned; counts are never ranked or combined.
 */
export function visibleCounts(
  contributions: Contribution[],
  visibility: CountVisibility,
  year?: number,
): Partial<Record<Category, number>> {
  const result: Partial<Record<Category, number>> = {};
  for (const category of CATEGORIES) {
    if (!visibility[category]) continue;
    result[category] = contributions.filter(
      (c) => c.category === category && isPublicContribution(c) && (year === undefined || belongsToYear(c, year)),
    ).length;
  }
  return result;
}

export function sortByDateDesc<T extends Pick<Contribution, "firstPublishedAt" | "title">>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const byDate = (b.firstPublishedAt ?? "").localeCompare(a.firstPublishedAt ?? "");
    return byDate !== 0 ? byDate : a.title.localeCompare(b.title);
  });
}

export interface YearGroup {
  year: number | null;
  categories: { category: Category; items: Contribution[] }[];
}

/** Groups contributions by their latest year (newest first, undated last) and then by category in taxonomy order. */
export function groupByYearAndCategory(contributions: Contribution[]): YearGroup[] {
  const years = new Map<number | null, Contribution[]>();
  const byActivity = [...contributions].sort((a, b) => (activityDate(b) ?? "").localeCompare(activityDate(a) ?? ""));
  for (const c of byActivity) {
    const year = latestYearOf(c);
    years.set(year, [...(years.get(year) ?? []), c]);
  }
  const ordered = [...years.keys()].sort((a, b) => (a === null ? 1 : b === null ? -1 : b - a));
  return ordered.map((year) => ({
    year,
    categories: CATEGORIES.map((category) => ({
      category,
      items: (years.get(year) ?? []).filter((c) => c.category === category),
    })).filter((g) => g.items.length > 0),
  }));
}

export function primaryUrl(c: Pick<Contribution, "urls">): string | null {
  return (c.urls.find((u) => u.isCanonical) ?? c.urls[0])?.url ?? null;
}
