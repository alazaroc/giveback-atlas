import { yearsOf } from "../domain/publication";
import type { ImportedItem } from "./types";

/** How far back an import looks. `null` means no limit. */
export type SinceYear = number | null;

const FIRST_YEAR = 1990;

export function parseSinceYear(value: unknown, currentYear: number): SinceYear | undefined {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value)) return undefined;
  return value >= FIRST_YEAR && value <= currentYear ? value : undefined;
}

/** Keeps what belongs to `since` or later (see `yearsOf`). Undated items stay: we can't tell. */
export function isWithinPeriod(
  item: Pick<ImportedItem, "firstPublishedAt" | "lastUpdatedAt" | "sourcePlatform">,
  since: SinceYear,
): boolean {
  if (since === null) return true;
  const years = yearsOf(item);
  return years.length === 0 || years.some((y) => y >= since);
}
