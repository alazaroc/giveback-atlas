import { CATEGORY_LABELS, ROLE_LABELS, URL_KIND_LABELS } from "../../content/en";
import { groupByYearAndCategory, isPublicContribution } from "../domain/publication";
import type { Contribution, Profile } from "../domain/types";

function escapeMd(text: string): string {
  return text.replace(/([\\`*_[\]<>|])/g, "\\$1");
}

/** Markdown of the public catalog: approved, visible items only, grouped like the public profile. */
export function catalogToMarkdown(profile: Pick<Profile, "displayName" | "bio">, contributions: Contribution[]): string {
  const lines = [`# ${escapeMd(profile.displayName)} — Giveback Profile`, ""];
  if (profile.bio) lines.push(escapeMd(profile.bio), "");
  for (const group of groupByYearAndCategory(contributions.filter(isPublicContribution))) {
    lines.push(`## ${group.year ?? "Undated"}`, "");
    for (const { category, items } of group.categories) {
      lines.push(`### ${CATEGORY_LABELS[category]}`, "");
      for (const c of items) {
        const links = c.urls.map((u) => `[${URL_KIND_LABELS[u.kind]}](${u.url})`).join(" · ");
        lines.push(`- **${escapeMd(c.title)}** (${ROLE_LABELS[c.role]}${c.firstPublishedAt ? `, ${c.firstPublishedAt}` : ""}) — ${links}`);
        if (c.description) lines.push(`  ${escapeMd(c.description)}`);
      }
      lines.push("");
    }
  }
  return lines.join("\n");
}
