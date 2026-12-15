/** Funnel steps (spec V1-P1 analytics). No content, emails or user ids are ever attached. */
export const FUNNEL_EVENTS = [
  "landing_visit",
  "trial_started",
  "import_completed",
  "first_contribution_approved",
  "yearbook_previewed",
  "signup_started",
  "signup_completed",
  "profile_published",
  "share_link_generated",
  "resource_opened",
] as const;
export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

export function isFunnelEvent(value: unknown): value is FunnelEvent {
  return typeof value === "string" && (FUNNEL_EVENTS as readonly string[]).includes(value);
}

const VISITOR_RE = /^[a-z0-9]{16,40}$/;
const DETAIL_RE = /^[a-z0-9_-]{1,32}$/;

export function isVisitorId(value: unknown): value is string {
  return typeof value === "string" && VISITOR_RE.test(value);
}

/** A coarse, non-identifying detail such as an import source or an image format. */
export function cleanDetail(value: unknown): string | null {
  return typeof value === "string" && DETAIL_RE.test(value) ? value : null;
}
