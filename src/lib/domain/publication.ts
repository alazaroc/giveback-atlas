import { CATEGORIES, type Category, type Contribution, type CountVisibility } from "./types";

/** A contribution the owner approved and did not hide. Publication of the profile is checked separately. */
export function isPublicContribution(c: Pick<Contribution, "editorialStatus" | "visibility">): boolean {
  return c.editorialStatus === "approved" && c.visibility === "visible";
}

export function yearOf(c: Pick<Contribution, "firstPublishedAt">): number | null {
  return c.firstPublishedAt ? Number(c.firstPublishedAt.slice(0, 4)) : null;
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
      (c) => c.category === category && isPublicContribution(c) && (year === undefined || yearOf(c) === year),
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

/** Groups contributions by year (newest first, undated last) and then by category in taxonomy order. */
export function groupByYearAndCategory(contributions: Contribution[]): YearGroup[] {
  const years = new Map<number | null, Contribution[]>();
  for (const c of sortByDateDesc(contributions)) {
    const year = yearOf(c);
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
