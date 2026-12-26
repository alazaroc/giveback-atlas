import "server-only";
import { DEMO_CONTRIBUTIONS, DEMO_PROFILE, DEMO_SLUG, DEMO_YEARBOOK } from "@/content/demo";
import { publicYears } from "../domain/publication";
import type { Contribution, Profile, Yearbook } from "../domain/types";
import { emptyYearbook } from "../store/types";
import {
  CONTRIBUTION_SELECT,
  PUBLIC_PROFILE_SELECT,
  YEARBOOK_SELECT,
  toContribution,
  toProfile,
  toYearbook,
  type ContributionRow,
  type ProfileRow,
  type YearbookRow,
} from "./rows";
import { anonClient, isBackendConfigured } from "./server";

export interface PublicProfile {
  profile: Profile;
  contributions: Contribution[];
  years: number[];
  isDemo: boolean;
  ownerId?: string;
}

export class BackendUnavailableError extends Error {}

/** The demo is served from static data, so it stays available even if the backend is paused. */
export async function getPublicProfile(slug: string): Promise<PublicProfile | null> {
  if (slug === DEMO_SLUG) {
    return { profile: DEMO_PROFILE, contributions: DEMO_CONTRIBUTIONS, years: [DEMO_YEARBOOK.year], isDemo: true };
  }
  if (!/^[a-z0-9-]{3,30}$/.test(slug)) return null;
  if (!isBackendConfigured()) return null;

  const db = anonClient();
  const profileResult = await db.from("profiles").select(PUBLIC_PROFILE_SELECT).eq("slug", slug).maybeSingle();
  if (profileResult.error) {
    console.error("public profile query failed", profileResult.error.code, profileResult.error.message);
    throw new BackendUnavailableError(profileResult.error.message);
  }
  const row = profileResult.data as ProfileRow | null;
  if (!row) return null;

  const [contributions, hidden] = await Promise.all([
    db.from("contributions").select(CONTRIBUTION_SELECT).eq("owner_id", row.owner_id),
    // A hidden year's row is invisible to visitors (RLS), so its absence cannot be told from "no row".
    // This function returns only the year numbers of a published profile. Failing closed: no years if it errors.
    db.rpc("hidden_years", { p_owner_id: row.owner_id }),
  ]);
  if (contributions.error) throw new BackendUnavailableError(contributions.error.message);
  if (hidden.error) throw new BackendUnavailableError(hidden.error.message);
  const hiddenYears = new Set(((hidden.data ?? []) as { year: number }[]).map((h) => h.year));
  const items = ((contributions.data ?? []) as ContributionRow[]).map(toContribution);
  return {
    profile: toProfile(row),
    contributions: items,
    years: publicYears(items).filter((y) => !hiddenYears.has(y)),
    isDemo: false,
    ownerId: row.owner_id,
  };
}

export async function getPublicYearbook(slug: string, year: number): Promise<(PublicProfile & { yearbook: Yearbook }) | null> {
  const base = await getPublicProfile(slug);
  if (!base) return null;
  if (base.isDemo) return year === DEMO_YEARBOOK.year ? { ...base, yearbook: DEMO_YEARBOOK } : null;
  // No page for a hidden year or a year without public contributions (both are missing from `years`).
  if (!base.years.includes(year)) return null;
  const { data, error } = await anonClient()
    .from("yearbooks")
    .select(YEARBOOK_SELECT)
    .eq("owner_id", base.ownerId!)
    .eq("year", year)
    .maybeSingle();
  if (error) throw new BackendUnavailableError(error.message);
  // No row means no customization: the default yearbook, with the counts the profile already shows.
  const yearbook = data ? toYearbook(data as YearbookRow) : { ...emptyYearbook(year), countVisibility: base.profile.countVisibility };
  return { ...base, yearbook };
}
