import { CATEGORY_LABELS } from "../../content/en";
import { truncate } from "../net/sanitize";
import { belongsToYear, highlightIds, visibleCounts, yearOf } from "../domain/publication";
import { CATEGORIES, type Category, type Contribution, type Profile, type Yearbook } from "../domain/types";

export const IMAGE_FORMATS = {
  landscape: { width: 1200, height: 627, label: "LinkedIn post (1200×627)", maxItems: 1, titleChars: 70, dotsPerMonth: 5 },
  square: { width: 1080, height: 1080, label: "Square (1080×1080)", maxItems: 3, titleChars: 64, dotsPerMonth: 10 },
  portrait: { width: 1080, height: 1350, label: "Portrait (1080×1350)", maxItems: 3, titleChars: 64, dotsPerMonth: 14 },
} as const;
export type ImageFormat = keyof typeof IMAGE_FORMATS;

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
  favorite: { title: string; category: string } | null;
  items: { title: string; category: string }[];
  /** The year at a glance: for each month, one dot per contribution, by category. Over the cap, `more` says how many. */
  months: { dots: Category[]; more: number }[];
  /** Projects started earlier and still maintained this year (up to 12 dots), shown apart from the months. */
  kept: Category[];
  /** Categories that appear in the year, for the legend under the months. */
  legend: { category: Category; label: string }[];
  counts: { label: string; value: number }[];
  footerUrl: string;
}

export interface CardInput {
  profile: Pick<Profile, "displayName">;
  yearbook: Pick<Yearbook, "year" | "headline" | "favoriteId" | "featuredIds" | "countVisibility">;
  contributions: Contribution[];
  profileUrl: string;
}

/**
 * Pure, deterministic layout for the shareable image: same input, same output.
 * Text is cut to fit each format so nothing overflows; only owner-approved items and counts appear.
 */
export function layoutCard(input: CardInput, format: ImageFormat): CardLayout {
  const spec = IMAGE_FORMATS[format];
  const byId = new Map(input.contributions.map((c) => [c.id, c]));
  const usable = (id: string | null) => {
    const c = id ? byId.get(id) : undefined;
    return c && c.editorialStatus === "approved" && c.visibility === "visible" ? c : undefined;
  };

  // The first highlight leads the card; the next ones follow as a list. Each appears once.
  const highlights = highlightIds(input.yearbook, input.contributions)
    .map(usable)
    .filter((c): c is Contribution => !!c)
    .slice(0, spec.maxItems);
  const [lead, ...others] = highlights;
  const items = others.map((c) => ({ title: truncate(c.title, spec.titleChars), category: CATEGORY_LABELS[c.category] }));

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
    .map(([category, value]) => ({ label: CATEGORY_LABELS[category], value }));

  return {
    format,
    width: spec.width,
    height: spec.height,
    displayName: truncate(input.profile.displayName, 40),
    year: input.yearbook.year,
    headline: truncate(input.yearbook.headline || `What I shared in ${input.yearbook.year}`, format === "landscape" ? 70 : 90),
    favorite: lead ? { title: truncate(lead.title, 90), category: CATEGORY_LABELS[lead.category] } : null,
    items,
    months: months.map((dots) => {
      const ordered = [...dots].sort((a, b) => CATEGORIES.indexOf(a) - CATEGORIES.indexOf(b));
      return { dots: ordered.slice(0, spec.dotsPerMonth), more: Math.max(0, ordered.length - spec.dotsPerMonth) };
    }),
    kept: [...kept].sort((a, b) => CATEGORIES.indexOf(a) - CATEGORIES.indexOf(b)).slice(0, 12),
    legend: CATEGORIES.filter((c) => present.has(c)).map((category) => ({ category, label: CATEGORY_LABELS[category] })),
    counts: counts.slice(0, format === "landscape" ? 3 : 6),
    footerUrl: input.profileUrl.replace(/^https?:\/\//, ""),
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
 * (name, headline, highlights, their titles, visible numbers), so social networks fetch a fresh image
 * instead of a cached old one. It does not change for edits the image doesn't show.
 */
export function cardVersion(input: CardInput): string {
  const formats = Object.keys(IMAGE_FORMATS) as ImageFormat[];
  return fnv1a(JSON.stringify(formats.map((format) => layoutCard(input, format))));
}
