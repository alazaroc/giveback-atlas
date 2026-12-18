import type { ImportedItem } from "./types";

/** How far back an import looks. `null` means no limit. */
export type SinceYear = number | null;

const FIRST_YEAR = 1990;

export function parseSinceYear(value: unknown, currentYear: number): SinceYear | undefined {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value)) return undefined;
  return value >= FIRST_YEAR && value <= currentYear ? value : undefined;
}

function yearOf(date: string | null): number | null {
  const year = date ? Number(date.slice(0, 4)) : NaN;
  return Number.isInteger(year) ? year : null;
}

/**
 * Keeps what was published or last worked on from `since` onwards. A repository created in 2019 and still
 * maintained in 2026 belongs to 2026, so activity counts, not just the creation date. Undated items stay: we can't tell.
 */
export function isWithinPeriod(item: Pick<ImportedItem, "firstPublishedAt" | "lastUpdatedAt">, since: SinceYear): boolean {
  if (since === null) return true;
  const first = yearOf(item.firstPublishedAt);
  const last = yearOf(item.lastUpdatedAt);
  if (first === null && last === null) return true;
  return (first ?? 0) >= since || (last ?? 0) >= since;
}
