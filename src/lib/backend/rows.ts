import type { Contribution, ContributionUrl, CountVisibility, Profile, Yearbook } from "../domain/types";

type DatePrecision = "year" | "month" | "day";

/** Database row shapes (snake_case) and their mapping to domain objects. */
export interface ProfileRow {
  owner_id: string;
  slug: string;
  display_name: string;
  bio: string | null;
  badges: string[];
  is_published: boolean;
  count_visibility: CountVisibility;
  country: string | null;
  discoverable?: boolean;
  allow_indexing?: boolean;
  avatar_version?: number;
  github_login?: string | null;
  linkedin_handle?: string | null;
}

export interface UrlRow {
  id?: string;
  contribution_id?: string;
  url: string;
  kind: ContributionUrl["kind"];
  is_canonical: boolean;
  check_status?: "ok" | "broken" | null;
  checked_at?: string | null;
}

export interface ContributionRow {
  id: string;
  owner_id?: string;
  category: Contribution["category"];
  role: Contribution["role"];
  title: string;
  description: string | null;
  first_published_at: string | null;
  first_published_precision?: DatePrecision;
  last_updated_at: string | null;
  editorial_status: Contribution["editorialStatus"];
  visibility: Contribution["visibility"];
  provenance: Contribution["provenance"];
  verified: boolean;
  source_platform: Contribution["sourcePlatform"] | null;
  canonical_key: string;
  contribution_urls?: UrlRow[];
}

export interface YearbookRow {
  id: string;
  year: number;
  headline: string | null;
  narrative: string | null;
  acknowledgments: string | null;
  favorite_contribution_id: string | null;
  count_visibility: CountVisibility;
  linkedin_draft: string | null;
  hidden: boolean;
  revision: number;
  yearbook_features?: { contribution_id: string; position: number }[];
}

export const CONTRIBUTION_SELECT =
  "id, category, role, title, description, first_published_at, first_published_precision, last_updated_at, editorial_status, visibility, provenance, verified, source_platform, canonical_key, contribution_urls(url, kind, is_canonical, check_status, checked_at)";

export const YEARBOOK_SELECT =
  "id, year, headline, narrative, acknowledgments, favorite_contribution_id, count_visibility, linkedin_draft, hidden, revision, yearbook_features(contribution_id, position)";

export const PUBLIC_PROFILE_SELECT =
  "owner_id, slug, display_name, bio, badges, is_published, count_visibility, country, discoverable, allow_indexing, avatar_version, github_login, linkedin_handle";

function precisionOf(value: string | null): DatePrecision {
  return value?.length === 4 ? "year" : value?.length === 7 ? "month" : "day";
}

/** "2026" → "2026-01-01", "2026-03" → "2026-03-01". */
function toDbDate(value: string | null): string | null {
  if (!value) return null;
  return value.length === 4 ? `${value}-01-01` : value.length === 7 ? `${value}-01` : value;
}

function fromDbDate(value: string | null, precision: DatePrecision): string | null {
  if (!value) return null;
  return precision === "year" ? value.slice(0, 4) : precision === "month" ? value.slice(0, 7) : value.slice(0, 10);
}

export function toProfile(row: ProfileRow): Profile {
  return {
    slug: row.slug,
    displayName: row.display_name,
    bio: row.bio ?? "",
    badges: row.badges ?? [],
    isPublished: row.is_published,
    countVisibility: row.count_visibility ?? {},
    country: row.country ?? null,
    discoverable: row.discoverable ?? false,
    allowIndexing: row.allow_indexing ?? false,
    avatarVersion: row.avatar_version ?? 0,
    githubLogin: row.github_login ?? null,
    linkedinHandle: row.linkedin_handle ?? null,
  };
}

export function toContribution(row: ContributionRow): Contribution {
  const urls = (row.contribution_urls ?? []).map((u) => ({
    url: u.url,
    kind: u.kind,
    isCanonical: u.is_canonical,
    checkStatus: u.check_status ?? null,
    checkedAt: u.checked_at ?? null,
  }));
  urls.sort((a, b) => Number(b.isCanonical) - Number(a.isCanonical));
  return {
    id: row.id,
    category: row.category,
    role: row.role,
    title: row.title,
    description: row.description ?? "",
    firstPublishedAt: fromDbDate(row.first_published_at, row.first_published_precision ?? "day"),
    lastUpdatedAt: row.last_updated_at,
    editorialStatus: row.editorial_status,
    visibility: row.visibility,
    provenance: row.provenance,
    verified: row.verified,
    sourcePlatform: row.source_platform ?? "manual",
    canonicalKey: row.canonical_key,
    urls,
  };
}

export function fromContribution(c: Contribution) {
  return {
    category: c.category,
    role: c.role,
    title: c.title.trim(),
    description: c.description.trim() || null,
    first_published_at: toDbDate(c.firstPublishedAt),
    first_published_precision: precisionOf(c.firstPublishedAt),
    last_updated_at: c.lastUpdatedAt,
    editorial_status: c.editorialStatus,
    visibility: c.visibility,
    provenance: c.provenance,
    source_platform: c.sourcePlatform,
    canonical_key: c.canonicalKey,
  };
}

export function toYearbook(row: YearbookRow): Yearbook {
  const features = [...(row.yearbook_features ?? [])].sort((a, b) => a.position - b.position);
  return {
    year: row.year,
    headline: row.headline ?? "",
    narrative: row.narrative ?? "",
    acknowledgments: row.acknowledgments ?? "",
    favoriteId: row.favorite_contribution_id,
    featuredIds: features.map((f) => f.contribution_id),
    countVisibility: row.count_visibility ?? {},
    linkedinDraft: row.linkedin_draft ?? "",
    hidden: row.hidden,
    revision: row.revision,
  };
}
