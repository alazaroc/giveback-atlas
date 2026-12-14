const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;

export const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "about",
  "app",
  "auth",
  "create",
  "dashboard",
  "demo",
  "docs",
  "example",
  "help",
  "login",
  "logout",
  "me",
  "new",
  "privacy",
  "profile",
  "settings",
  "sign-in",
  "sign-up",
  "signin",
  "signup",
  "static",
  "support",
  "terms",
  "try",
  "u",
  "user",
  "what-counts",
  "yearbook",
  "www",
]);

export function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 30)
    .replace(/-$/g, "");
}

export function slugError(slug: string): string | null {
  if (!SLUG_RE.test(slug) || slug.includes("--")) {
    return "Use 3 to 30 lowercase letters, numbers or single hyphens.";
  }
  if (RESERVED_SLUGS.has(slug)) return "That address is reserved. Try another one.";
  return null;
}
