// Pure link-health helpers, safe to import from client components (no network or Node modules).

export type LinkStatus = "ok" | "broken";

/** A check older than this no longer vouches for the link, so the page stops showing it. */
export const CHECK_VALID_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface CheckedLink {
  checkStatus?: LinkStatus | null;
  checkedAt?: string | null;
}

/** What a visitor sees next to a link: a recent successful check, a broken warning, or nothing. */
export function linkHealthLabel(link: CheckedLink, now: Date = new Date()): { kind: LinkStatus; date: string } | null {
  if (!link.checkStatus || !link.checkedAt) return null;
  const checked = new Date(link.checkedAt);
  if (Number.isNaN(checked.getTime())) return null;
  if (link.checkStatus === "ok" && now.getTime() - checked.getTime() > CHECK_VALID_DAYS * DAY_MS) return null;
  return {
    kind: link.checkStatus,
    date: checked.toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }),
  };
}
