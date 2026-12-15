import { CATEGORY_LABELS } from "../../content/en";
import { truncate } from "../net/sanitize";
import { visibleCounts } from "../domain/publication";
import type { Category, Contribution, Profile, Yearbook } from "../domain/types";

export const IMAGE_FORMATS = {
  landscape: { width: 1200, height: 627, label: "LinkedIn post (1200×627)", maxItems: 3, titleChars: 70 },
  square: { width: 1080, height: 1080, label: "Square (1080×1080)", maxItems: 5, titleChars: 64 },
  portrait: { width: 1080, height: 1350, label: "Portrait (1080×1350)", maxItems: 7, titleChars: 64 },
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

  const favorite = usable(input.yearbook.favoriteId);
  const items = input.yearbook.featuredIds
    .filter((id) => id !== favorite?.id)
    .map(usable)
    .filter((c): c is Contribution => !!c)
    .slice(0, favorite ? spec.maxItems - 1 : spec.maxItems)
    .map((c) => ({ title: truncate(c.title, spec.titleChars), category: CATEGORY_LABELS[c.category] }));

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
    headline: truncate(input.yearbook.headline || `My year of giving back`, format === "landscape" ? 70 : 90),
    favorite: favorite ? { title: truncate(favorite.title, 90), category: CATEGORY_LABELS[favorite.category] } : null,
    items,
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
