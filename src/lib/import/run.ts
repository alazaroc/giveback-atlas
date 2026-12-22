import { importDevto } from "./devto";
import { importGithub } from "./github";
import { importRss } from "./rss";
import { isWithinPeriod, type SinceYear } from "./period";
import { ImportError, type ImportResult, type ImportType } from "./types";

export const IMPORT_TYPES: ImportType[] = ["github", "devto", "rss"];

export function isImportType(value: unknown): value is ImportType {
  return typeof value === "string" && (IMPORT_TYPES as string[]).includes(value);
}

/** Filter by period before capping, so the cap counts what the person asked for and not everything upstream. */
const UPSTREAM_CAP = 1000;

export async function runImport(type: ImportType, input: string, maxItems: number, since: SinceYear = null): Promise<ImportResult> {
  const result = await fetchAll(type, input, UPSTREAM_CAP, since);
  const inPeriod = result.items.filter((item) => isWithinPeriod(item, since));
  const dropped = result.items.length - inPeriod.length;
  const notes =
    dropped > 0 ? [...result.notes, `${dropped} older items were left out. Pick a longer period to see them.`] : [...result.notes];
  const window = type === "rss" && dropped === 0 ? feedWindowNote(result.items) : null;
  if (window) notes.push(window);
  return { items: inPeriod.slice(0, maxItems), partial: inPeriod.length > maxItems, notes };
}

function fetchAll(type: ImportType, input: string, maxItems: number, since: SinceYear): Promise<ImportResult> {
  if (typeof input !== "string" || input.trim().length === 0 || input.length > 500) {
    return Promise.reject(new ImportError("invalid_input", "Enter a username or address."));
  }
  switch (type) {
    case "github":
      return importGithub(input, maxItems, {}, since);
    case "devto":
      return importDevto(input, maxItems);
    case "rss":
      return importRss(input, maxItems);
  }
}

/** Key for caching public upstream results; normalized so case and spacing don't bypass the cache. */
export function cacheKey(type: ImportType, input: string, since: SinceYear = null): string {
  return `${type}:${since ?? "all"}:${input.trim().toLowerCase().replace(/\/+$/, "")}`.slice(0, 600);
}

/** A feed lists only its latest posts. When nothing was cut by the period, older posts may simply not be in it. */
function feedWindowNote(items: ImportResult["items"]): string | null {
  const dates = items
    .map((i) => i.firstPublishedAt)
    .filter((d): d is string => !!d)
    .sort();
  if (items.length === 0 || dates.length === 0) return null;
  return `This feed only lists its ${items.length} latest posts (the oldest from ${dates[0].slice(0, 7)}). Older posts aren't in it: add the ones you want by hand.`;
}
