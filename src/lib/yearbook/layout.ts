import { CATEGORY_LABELS } from "../../content/en";
import { truncate } from "../net/sanitize";
import { belongsToYear, visibleCounts, yearOf } from "../domain/publication";
import { CATEGORIES, type Category, type Contribution, type Profile, type Yearbook } from "../domain/types";

export const IMAGE_FORMATS = {
  landscape: { width: 1200, height: 627, label: "LinkedIn post (1200×627)", dotsPerMonth: 8 },
  square: { width: 1080, height: 1080, label: "Square (1080×1080)", dotsPerMonth: 12 },
  portrait: { width: 1080, height: 1350, label: "Portrait (1080×1350)", dotsPerMonth: 14 },
} as const;
export type ImageFormat = keyof typeof IMAGE_FORMATS;

const DEFAULT_CARD_HEADLINE = "What I shared with the community";

export function isImageFormat(value: unknown): value is ImageFormat {
  return typeof value === "string" && value in IMAGE_FORMATS;
}

export interface CardLayout {
  format: ImageFormat;
  width: number;
  height: number;
  displayName: string;
  year: number;
  headline: string;
  /** The year at a glance: for each month, one dot per contribution, by category. Over the cap, `more` says how many. */
  months: { dots: Category[]; more: number }[];
  /** Projects started earlier and still maintained this year (up to 12 dots), shown apart from the months. */
  kept: Category[];
  /** Categories that appear in the year, for the legend under the months. */
  legend: { category: Category; label: string }[];
  counts: { category: Category; label: string; value: number }[];
}

export interface CardInput {
  profile: Pick<Profile, "displayName">;
  yearbook: Pick<Yearbook, "year" | "headline" | "favoriteId" | "featuredIds" | "countVisibility">;
  contributions: Contribution[];
  profileUrl: string;
}

/**
 * Up to `max` dots for a busy month, taking one of each category in turn, so a category that comes last in the
 * taxonomy (community events) is never the one that always gets cut. Grouped by category for a tidy column.
 */
export function fairPick(dots: Category[], max: number): Category[] {
  const left = new Map<Category, number>();
  for (const c of dots) left.set(c, (left.get(c) ?? 0) + 1);
  const picked: Category[] = [];
  while (picked.length < Math.min(max, dots.length)) {
    for (const c of CATEGORIES) {
      if (picked.length >= max) break;
      const n = left.get(c) ?? 0;
      if (n > 0) {
        picked.push(c);
        left.set(c, n - 1);
      }
    }
  }
  return picked.sort((a, b) => CATEGORIES.indexOf(a) - CATEGORIES.indexOf(b));
}

/**
 * Pure, deterministic layout for the shareable image: same input, same output.
 * The image is the year at a glance (headline, month dots, optional counts) plus a QR code to the page; titles and links
 * stay on the page. Only owner-approved items and counts appear.
 */
export function layoutCard(input: CardInput, format: ImageFormat): CardLayout {
  const spec = IMAGE_FORMATS[format];
  const months = Array.from({ length: 12 }, () => [] as Category[]);
  const year = input.yearbook.year;
  const kept: Category[] = [];
  for (const c of input.contributions) {
    if (c.editorialStatus !== "approved" || c.visibility !== "visible" || !belongsToYear(c, year)) continue;
    // Same rule as the profile timeline: a month dot only for what was first shared that year.
    if (yearOf(c) !== year) {
      kept.push(c.category);
      continue;
    }
    const date = c.firstPublishedAt;
    const month = date && date.length >= 7 ? Number(date.slice(5, 7)) - 1 : -1;
    if (month >= 0) months[month].push(c.category);
  }
  const present = new Set([...months.flat(), ...kept]);

  const counts = (
    Object.entries(visibleCounts(input.contributions, input.yearbook.countVisibility, input.yearbook.year)) as [Category, number][]
  )
    .filter(([, value]) => value > 0)
    .map(([category, value]) => ({ category, label: CATEGORY_LABELS[category], value }));

  return {
    format,
    width: spec.width,
    height: spec.height,
    displayName: truncate(input.profile.displayName, 40),
    year: input.yearbook.year,
    // The big year is already on the card, so the default line does not repeat it.
    headline: truncate(input.yearbook.headline || DEFAULT_CARD_HEADLINE, format === "landscape" ? 70 : 90),
    months: months.map((dots) => {
      const shown = fairPick(dots, spec.dotsPerMonth);
      return { dots: shown, more: dots.length - shown.length };
    }),
    kept: [...kept].sort((a, b) => CATEGORIES.indexOf(a) - CATEGORIES.indexOf(b)).slice(0, 12),
    legend: CATEGORIES.filter((c) => present.has(c)).map((category) => ({ category, label: CATEGORY_LABELS[category] })),
    counts,
  };
}

/** 32-bit FNV-1a, enough to tell versions of a small text apart (not a security hash). */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * A short version of what the image shows, for `?rev=`. It changes whenever anything drawn changes
 * (name, headline, month dots, visible numbers), so social networks fetch a fresh image
 * instead of a cached old one. It does not change for edits the image doesn't show.
 */
export function cardVersion(input: CardInput): string {
  const formats = Object.keys(IMAGE_FORMATS) as ImageFormat[];
  return fnv1a(JSON.stringify(formats.map((format) => layoutCard(input, format))));
}
