export const CATEGORIES = [
  "open_source_projects",
  "open_source_collaborations",
  "shared_apps",
  "articles_resources",
  "talks_workshops",
  "community_events",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const URL_KINDS = ["app", "repo", "article", "event", "recording", "slides", "other"] as const;
export type UrlKind = (typeof URL_KINDS)[number];

export const ROLES = ["creator", "maintainer", "contributor", "author", "speaker", "organizer", "volunteer"] as const;
export type Role = (typeof ROLES)[number];

export type EditorialStatus = "draft" | "approved";
export type Visibility = "visible" | "hidden";
export type Provenance = "discovered" | "url_sourced" | "declared";
export type SourcePlatform = "github" | "devto" | "rss" | "web" | "manual";

export interface ContributionUrl {
  url: string;
  kind: UrlKind;
  isCanonical: boolean;
  /** Result of the scheduled link check; absent until the link has been checked. */
  checkStatus?: "ok" | "broken" | null;
  checkedAt?: string | null;
}

export interface Contribution {
  id: string;
  category: Category;
  role: Role;
  title: string;
  description: string;
  firstPublishedAt: string | null; // YYYY, YYYY-MM or YYYY-MM-DD (as precise as the owner knows)
  lastUpdatedAt: string | null;
  editorialStatus: EditorialStatus;
  visibility: Visibility;
  provenance: Provenance;
  verified: boolean;
  sourcePlatform: SourcePlatform;
  canonicalKey: string;
  urls: ContributionUrl[];
}

export type CountVisibility = Partial<Record<Category, boolean>>;

export interface Profile {
  slug: string;
  displayName: string;
  bio: string;
  badges: string[];
  isPublished: boolean;
  countVisibility: CountVisibility;
  /** ISO 3166-1 alpha-2, shown on the Discover map; null when not shared. */
  country: string | null;
  /** Opt-in to appear in Discover. Separate from publishing: a published profile is reachable by its link. */
  discoverable: boolean;
  /** Opt-in to let search engines index the profile. */
  allowIndexing: boolean;
  /** 0 = no photo; each change increments it, so the photo URL changes with it. */
  avatarVersion: number;
  /** Optional handles so visitors can follow and connect; the app builds the addresses (see socialLinks). */
  githubLogin: string | null;
  linkedinHandle: string | null;
}

export interface Yearbook {
  year: number;
  headline: string;
  narrative: string;
  acknowledgments: string;
  favoriteId: string | null;
  featuredIds: string[];
  countVisibility: CountVisibility;
  linkedinDraft: string;
  /** The owner hides this year from their page. Years are public by default once the profile is published. */
  hidden: boolean;
  revision: number;
}

export interface Candidate {
  id: string;
  externalId: string;
  canonicalKey: string;
  sourcePlatform: SourcePlatform;
  category: Category;
  role: Role;
  title: string;
  description: string;
  urls: ContributionUrl[];
  firstPublishedAt: string | null;
  lastUpdatedAt: string | null;
  verified: boolean;
  reviewState: "pending" | "later" | "accepted" | "rejected" | "merged";
}

/** Highlights in a yearbook: a few, with one favorite. The database allows up to 12. */
export const MAX_FEATURED = 3;
export const LIMITS = {
  title: 160,
  description: 600,
  narrative: 1200,
  acknowledgments: 600,
  headline: 120,
  bio: 400,
  displayName: 80,
  linkedin: 3000,
  urlsPerContribution: 6,
  badges: 6,
} as const;
