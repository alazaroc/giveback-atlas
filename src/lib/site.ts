import type { Metadata } from "next";

export function absoluteUrl(origin: string, url: string): string {
  return url.startsWith("/") ? `${origin}${url}` : url;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026" → "2026", "2026-03" → "Mar 2026", "2026-03-19" → "19 Mar 2026". Locale-independent on purpose. */
export function formatDate(value: string | null): string {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  if (!month) return year;
  const name = MONTHS[Number(month) - 1] ?? month;
  return day ? `${Number(day)} ${name} ${year}` : `${name} ${year}`;
}

/**
 * When a contribution happened, in words. Code people keep maintaining shows when it started and its latest update
 * ("29 Nov 2026 – updated 17 Dec 2026"); anything else shows when it came out.
 */
export function dateSpan(c: { firstPublishedAt: string | null; lastUpdatedAt: string | null; sourcePlatform: string }): string {
  const first = formatDate(c.firstPublishedAt);
  const maintained = c.sourcePlatform === "github" && c.lastUpdatedAt && c.lastUpdatedAt !== c.firstPublishedAt;
  const last = maintained ? formatDate(c.lastUpdatedAt) : "";
  if (first && last) return `${first} – updated ${last}`;
  return first || (last ? `updated ${last}` : "");
}

export type DeploymentEnvironment = "local" | "preview" | "production";

/** Which deployment this is, from SITE_URL (preview URLs on Amplify start with `preview-`). */
export function environmentOf(siteUrl: string | undefined): DeploymentEnvironment {
  if (!siteUrl || /\/\/(localhost|127\.0\.0\.1)/.test(siteUrl)) return "local";
  return /\/\/preview-/.test(siteUrl) ? "preview" : "production";
}

export function currentEnvironment(): DeploymentEnvironment {
  return environmentOf(process.env.SITE_URL);
}

/**
 * Robots for a public profile or yearbook. Search engines may index it only when its owner opted in,
 * it isn't the demo, and this is production. Links stay followable so original resources are reachable.
 */
export function profileRobots(
  profile: { allowIndexing: boolean },
  isDemo: boolean,
  environment: DeploymentEnvironment = currentEnvironment(),
): Metadata["robots"] {
  const index = profile.allowIndexing && !isDemo && environment === "production";
  return index ? undefined : { index: false, follow: true };
}
