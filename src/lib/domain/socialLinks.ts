/**
 * Optional LinkedIn and GitHub links on a profile, so visitors can follow and connect with the person.
 * Only the handle is stored; the address is always built here, so a profile can never link anywhere else.
 */

export type SocialNetwork = "linkedin" | "github";

const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
// LinkedIn vanity names: letters, digits and dashes; accented names arrive percent-encoded.
const LINKEDIN_HANDLE = /^[A-Za-z0-9%_-]{3,100}$/;

export const SOCIAL_LABELS: Record<SocialNetwork, string> = { linkedin: "LinkedIn", github: "GitHub" };

export function socialUrl(network: SocialNetwork, handle: string): string {
  return network === "github" ? `https://github.com/${handle}` : `https://www.linkedin.com/in/${handle}`;
}

function firstPathSegments(raw: string, host: RegExp): string[] | null {
  const value = raw.trim();
  if (!/[/.]/.test(value)) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (!host.test(url.hostname)) return null;
    return url.pathname.split("/").filter(Boolean);
  } catch {
    return null;
  }
}

/** Accepts "alazaroc", "@alazaroc" or a github.com address. Returns the login, null for empty, or an error. */
export function parseGithub(raw: string): { handle: string | null } | { error: string } {
  const value = raw.trim();
  if (!value) return { handle: null };
  const fromUrl = firstPathSegments(value, /^(www\.)?github\.com$/i);
  const handle = (fromUrl ? (fromUrl[0] ?? "") : value).replace(/^@/, "");
  if (fromUrl && fromUrl.length !== 1) return { error: "Use your own GitHub profile address, like github.com/your-name." };
  return GITHUB_LOGIN.test(handle) ? { handle } : { error: "That doesn't look like a GitHub user name." };
}

/** Accepts a linkedin.com/in/… address or just the part after /in/. */
export function parseLinkedin(raw: string): { handle: string | null } | { error: string } {
  const value = raw.trim();
  if (!value) return { handle: null };
  const fromUrl = firstPathSegments(value, /^([a-z]{2,3}\.)?linkedin\.com$/i);
  if (fromUrl && (fromUrl[0] !== "in" || fromUrl.length !== 2)) {
    return { error: "Use your personal LinkedIn address, like linkedin.com/in/your-name." };
  }
  const handle = fromUrl ? fromUrl[1] : value.replace(/^@/, "");
  return LINKEDIN_HANDLE.test(handle) ? { handle } : { error: "That doesn't look like a LinkedIn profile name." };
}

/** The links a profile shows, in reading order. */
export function socialLinksOf(profile: { linkedinHandle?: string | null; githubLogin?: string | null }): {
  network: SocialNetwork;
  url: string;
}[] {
  const links: { network: SocialNetwork; url: string }[] = [];
  if (profile.linkedinHandle) links.push({ network: "linkedin", url: socialUrl("linkedin", profile.linkedinHandle) });
  if (profile.githubLogin) links.push({ network: "github", url: socialUrl("github", profile.githubLogin) });
  return links;
}
