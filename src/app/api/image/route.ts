import { CATEGORIES, LIMITS, MAX_FEATURED, type Contribution } from "@/lib/domain/types";
import { toPlainText } from "@/lib/net/sanitize";
import { RateLimiter, clientIp } from "@/lib/rateLimit";
import { renderCard } from "@/lib/yearbook/image";
import { isImageFormat, layoutCard } from "@/lib/yearbook/layout";

const limiter = new RateLimiter(60, 10 * 60 * 1000);
const MAX_BODY = 64 * 1024;

interface PreviewBody {
  format?: unknown;
  displayName?: unknown;
  year?: unknown;
  headline?: unknown;
  profileUrl?: unknown;
  favoriteId?: unknown;
  featuredIds?: unknown;
  countVisibility?: unknown;
  items?: unknown;
}

/**
 * Stateless preview render for drafts (the sandbox and unpublished yearbooks). It receives only the
 * fields the card shows, sanitizes them, and stores nothing.
 */
export async function POST(request: Request) {
  if (!limiter.take(clientIp(request)).ok) return new Response("Too many previews. Wait a moment.", { status: 429 });
  const raw = await request.text();
  if (raw.length > MAX_BODY) return new Response("Too much data", { status: 413 });
  let body: PreviewBody;
  try {
    body = JSON.parse(raw) as PreviewBody;
  } catch {
    return new Response("Invalid request", { status: 400 });
  }
  if (!isImageFormat(body.format)) return new Response("Unknown format", { status: 400 });
  const year = Number(body.year);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return new Response("Invalid year", { status: 400 });

  const items = (Array.isArray(body.items) ? body.items : []).slice(0, 200).flatMap((item): Contribution[] => {
    const i = item as Record<string, unknown>;
    if (typeof i.id !== "string" || !CATEGORIES.includes(i.category as (typeof CATEGORIES)[number])) return [];
    return [
      {
        id: i.id.slice(0, 64),
        category: i.category as Contribution["category"],
        role: "author",
        title: toPlainText(i.title, LIMITS.title),
        description: "",
        firstPublishedAt: typeof i.firstPublishedAt === "string" ? i.firstPublishedAt.slice(0, 10) : null,
        lastUpdatedAt: typeof i.lastUpdatedAt === "string" ? i.lastUpdatedAt.slice(0, 10) : null,
        editorialStatus: "approved",
        visibility: "visible",
        provenance: "declared",
        verified: false,
        sourcePlatform: i.sourcePlatform === "github" ? "github" : "manual",
        canonicalKey: "",
        urls: [],
      },
    ];
  });
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, MAX_FEATURED) : []);
  const counts = (body.countVisibility && typeof body.countVisibility === "object" ? body.countVisibility : {}) as Record<string, unknown>;

  const layout = layoutCard(
    {
      profile: { displayName: toPlainText(body.displayName, LIMITS.displayName) || "Your name" },
      yearbook: {
        year,
        headline: toPlainText(body.headline, LIMITS.headline),
        favoriteId: typeof body.favoriteId === "string" ? body.favoriteId : null,
        featuredIds: ids(body.featuredIds),
        countVisibility: Object.fromEntries(CATEGORIES.map((c) => [c, counts[c] === true])),
      },
      contributions: items,
      profileUrl: toPlainText(body.profileUrl, 120) || "Giveback Atlas",
    },
    body.format,
  );
  return await renderCard(layout, { "cache-control": "private, no-store" });
}
