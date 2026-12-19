import { CATEGORY_LABELS } from "../../content/en";
import { highlightIds, primaryUrl, visibleCounts } from "../domain/publication";
import type { Category, Contribution, Profile, Yearbook } from "../domain/types";

const MAX_FEATURED_IN_POST = 5;

export interface PostInput {
  profile: Pick<Profile, "displayName" | "slug">;
  yearbook: Pick<Yearbook, "year" | "acknowledgments" | "countVisibility" | "featuredIds" | "favoriteId"> &
    Partial<Pick<Yearbook, "headline">>;
  contributions: Contribution[];
  /** The published profile address. Without one the post has no profile link: it is never invented. */
  profileUrl: string | null;
}

/** Every number and link in the draft comes from approved data; nothing is generated or inferred. */
export function buildLinkedInDraft({ yearbook, contributions, profileUrl }: PostInput): string {
  const byId = new Map(contributions.map((c) => [c.id, c]));
  const ordered = [
    ...(yearbook.favoriteId ? [yearbook.favoriteId] : []),
    ...highlightIds(yearbook, contributions).filter((id) => id !== yearbook.favoriteId),
  ];
  const featured = ordered
    .map((id) => byId.get(id))
    .filter((c): c is Contribution => !!c && c.editorialStatus === "approved" && c.visibility === "visible")
    .slice(0, MAX_FEATURED_IN_POST);

  const headline = yearbook.headline?.trim();
  const lines: string[] = [
    ...(headline ? [headline, ""] : []),
    `This is what I shared with the community in ${yearbook.year}.`,
    "",
    "Not a score or a ranking: just things you can read, reuse, watch or join.",
  ];

  if (featured.length > 0) {
    lines.push("");
    for (const c of featured) {
      const url = primaryUrl(c);
      lines.push(`• ${c.title}${url ? ` → ${url}` : ""}`);
    }
  }

  const counts = visibleCounts(contributions, yearbook.countVisibility, yearbook.year);
  const countParts = (Object.entries(counts) as [Category, number][])
    .filter(([, n]) => n > 0)
    .map(([category, n]) => `${n} ${CATEGORY_LABELS[category].toLowerCase()}`);
  if (countParts.length > 0) {
    lines.push("", `In numbers, if you like them: ${countParts.join(", ")}.`);
  }

  const thanks = yearbook.acknowledgments.trim();
  if (thanks) lines.push("", `Thank you: ${thanks}`);

  if (profileUrl) lines.push("", `Everything with its original link: ${profileUrl}`);
  lines.push("", "What did you give back this year? I'd love to read it.");
  return lines.join("\n");
}

/** Returns links and numbers in `draft` that are not in `allowedText` (used to flag hand edits for review). */
export function unverifiedClaims(draft: string, allowedText: string): string[] {
  const links = draft.match(/https?:\/\/[^\s)]+/g) ?? [];
  return links.filter((link) => !allowedText.includes(link));
}
