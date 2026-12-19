import type { ImportType } from "./types";

/** One place to read from, resolved from whatever the person pasted. */
export interface ResolvedSource {
  type: ImportType;
  /** What the importer receives: a username for GitHub and DEV, an address for a feed. */
  input: string;
  /** Short, human name of the place, shown in the results. */
  label: string;
}

export type SourceResolution = { ok: true; source: ResolvedSource } | { ok: false; error: string };

const OWN_PROFILE_HINT = "Paste your own profile, not the site's home page (for example dev.to/your-name or medium.com/@your-name).";

/** Platforms whose home page or feed lists everyone's content, so only a personal path is accepted there. */
const SHARED_PLATFORMS = ["dev.to", "medium.com", "hashnode.com", "substack.com", "youtube.com", "github.com", "linkedin.com"];

function toUrl(raw: string): URL | null {
  const value = raw.trim();
  if (!value.includes(".") || /\s/.test(value)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    return url.hostname.includes(".") ? url : null;
  } catch {
    return null;
  }
}

function firstSegment(url: URL): string {
  return decodeURIComponent(url.pathname.split("/").filter(Boolean)[0] ?? "");
}

/**
 * Turns a pasted address into a source. Platform pages are mapped to the person's own feed, and a platform's
 * home page is refused: importing it would bring other people's work.
 */
export function resolveWritingSource(raw: string): SourceResolution {
  const url = toUrl(raw);
  if (!url) return { ok: false, error: `“${raw.trim()}” isn't an address. Paste the full link, like your-blog.com or dev.to/your-name.` };
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const segment = firstSegment(url);

  if (host === "dev.to") {
    if (!segment) return { ok: false, error: OWN_PROFILE_HINT };
    return { ok: true, source: { type: "devto", input: segment, label: `dev.to/${segment}` } };
  }
  if (host === "medium.com") {
    if (!segment.startsWith("@") || segment.length < 2) return { ok: false, error: OWN_PROFILE_HINT };
    return { ok: true, source: { type: "rss", input: `https://medium.com/feed/${segment}`, label: `medium.com/${segment}` } };
  }
  if (host.endsWith(".medium.com")) {
    return { ok: true, source: { type: "rss", input: `https://${host}/feed`, label: host } };
  }
  if (host === "builder.aws.com") {
    return {
      ok: false,
      error: "AWS Builder Center doesn't publish a feed, so we can't read it. Add those articles by hand in the next step.",
    };
  }
  if (host === "github.com") return { ok: false, error: "Put your GitHub username in the GitHub field above." };
  if (host === "linkedin.com" || host.endsWith(".linkedin.com")) {
    return { ok: false, error: "LinkedIn doesn't share posts publicly. Add those by hand in the next step." };
  }
  if (SHARED_PLATFORMS.includes(host) && !segment) return { ok: false, error: OWN_PROFILE_HINT };

  url.hash = "";
  const address = url.toString().replace(/\/$/, "");
  return { ok: true, source: { type: "rss", input: address, label: host + url.pathname.replace(/\/$/, "") } };
}

/**
 * The year people are sharing about. In January and February the year that just ended is still the one to
 * celebrate (and an import of the new year alone would be empty), so it stays the default until March.
 */
export function givingYear(now: Date = new Date()): number {
  return now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear();
}

export interface PeriodOption {
  value: number | null;
  label: string;
}

export function periodOptions(now: Date = new Date()): PeriodOption[] {
  const year = givingYear(now);
  const current = now.getFullYear();
  return [
    { value: year, label: year === current ? `This year (${year})` : `Since ${year}` },
    { value: year - 2, label: `Last 3 years (since ${year - 2})` },
    { value: null, label: "Everything" },
  ];
}
