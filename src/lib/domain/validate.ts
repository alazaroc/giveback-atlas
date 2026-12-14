import { CATEGORY_RULES, isCodeHostUrl } from "./categories";
import { CATEGORIES, LIMITS, ROLES, URL_KINDS, type Contribution } from "./types";

export type ContributionDraft = Pick<
  Contribution,
  "category" | "role" | "title" | "description" | "firstPublishedAt" | "lastUpdatedAt" | "urls"
>;

export type FieldErrors = Partial<Record<"category" | "role" | "title" | "description" | "dates" | "urls", string>>;

/** Dates can be as precise as the owner knows them: a year, a month or a day. */
const DATE_RE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

export function isHttpUrl(raw: string): boolean {
  if (raw.length > 2000) return false;
  try {
    const url = new URL(raw);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

function isValidDate(value: string | null): boolean {
  if (value === null) return true;
  if (!DATE_RE.test(value)) return false;
  const full = value.length === 4 ? `${value}-01-01` : value.length === 7 ? `${value}-01` : value;
  const date = new Date(`${full}T00:00:00Z`);
  const year = date.getUTCFullYear();
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(full) && year >= 1990 && year <= 2100;
}

/** Compares dates of different precision on their shared prefix ("2026-02" is not before "2026-02-10"). */
function isBefore(a: string, b: string): boolean {
  const n = Math.min(a.length, b.length);
  return a.slice(0, n) < b.slice(0, n);
}

/** Validates what a contribution must satisfy before it can be saved. Returns an empty object when valid. */
export function validateContribution(draft: ContributionDraft): FieldErrors {
  const errors: FieldErrors = {};
  if (!CATEGORIES.includes(draft.category)) {
    errors.category = "Choose a category.";
    return errors;
  }
  const rule = CATEGORY_RULES[draft.category];

  if (!ROLES.includes(draft.role) || !rule.roles.includes(draft.role)) {
    errors.role = "Choose a role that fits this category.";
  }

  const title = draft.title.trim();
  if (title.length < 3 || title.length > LIMITS.title) {
    errors.title = `Use a title between 3 and ${LIMITS.title} characters.`;
  }
  if (draft.description.length > LIMITS.description) {
    errors.description = `Keep the description under ${LIMITS.description} characters.`;
  }

  if (!isValidDate(draft.firstPublishedAt) || !isValidDate(draft.lastUpdatedAt)) {
    errors.dates = "Use a valid date.";
  } else if (draft.firstPublishedAt && draft.lastUpdatedAt && isBefore(draft.lastUpdatedAt, draft.firstPublishedAt)) {
    errors.dates = "The update date can't be before the first published date.";
  }

  errors.urls = validateUrls(draft);
  if (!errors.urls) delete errors.urls;
  return errors;
}

function validateUrls(draft: ContributionDraft): string | undefined {
  const { urls, category } = draft;
  if (urls.length === 0) return "Add at least one link so people can find this contribution.";
  if (urls.length > LIMITS.urlsPerContribution) return `Use at most ${LIMITS.urlsPerContribution} links.`;
  if (urls.some((u) => !isHttpUrl(u.url))) return "Every link must be a full http(s) address.";
  if (urls.some((u) => !URL_KINDS.includes(u.kind))) return "Choose a type for every link.";
  if (new Set(urls.map((u) => u.url)).size !== urls.length) return "Each link can appear only once.";

  const rule = CATEGORY_RULES[category];
  if (!urls.some((u) => rule.requiredKinds.includes(u.kind))) {
    return `Add a link of type: ${rule.requiredKinds.join(" or ")}.`;
  }
  if (category === "shared_apps" && urls.some((u) => u.kind === "repo" || isCodeHostUrl(u.url))) {
    return "Shared tools list the public app link only. Add open-source code as an open-source project instead.";
  }
  return undefined;
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}
