import { LIMITS, type Profile } from "./types";

export type CompletenessKey = "name" | "country" | "photo" | "bio" | "communities" | "contribution";

export interface CompletenessItem {
  key: CompletenessKey;
  label: string;
  /** Needed to create the profile; the rest is optional but counts toward the percentage. */
  required: boolean;
  done: boolean;
}

export interface Completeness {
  percent: number;
  items: CompletenessItem[];
  missing: CompletenessItem[];
}

/** Splits "AWS Community Builders, Python Madrid" into labels, trimmed, without blanks, capped at the limit. */
export function parseCommunities(text: string): string[] {
  return text
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, LIMITS.badges);
}

/** How much of the profile is filled in, and what is still missing. `contributionCount` counts any saved contribution. */
export function profileCompleteness(
  profile: Pick<Profile, "displayName" | "country" | "avatarVersion" | "bio" | "badges">,
  contributionCount: number,
): Completeness {
  const items: CompletenessItem[] = [
    { key: "name", label: "Name", required: true, done: profile.displayName.trim().length > 0 },
    { key: "country", label: "Country", required: true, done: !!profile.country },
    { key: "photo", label: "Photo", required: false, done: profile.avatarVersion > 0 },
    { key: "bio", label: "Short bio", required: false, done: profile.bio.trim().length > 0 },
    { key: "communities", label: "Communities and programs", required: false, done: profile.badges.length > 0 },
    { key: "contribution", label: "At least one contribution", required: false, done: contributionCount > 0 },
  ];
  const done = items.filter((item) => item.done).length;
  return { percent: Math.round((done / items.length) * 100), items, missing: items.filter((item) => !item.done) };
}
