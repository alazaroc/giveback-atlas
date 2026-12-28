import { NextResponse } from "next/server";
import { EXTRACT_MESSAGES } from "@/content/en";
import { currentUser, isBackendConfigured } from "@/lib/backend/server";
import { LIMITS } from "@/lib/domain/types";
import { normalize } from "@/lib/extract/evidence";
import { askBedrock, extractFromPage, fetchPage, isExtractionConfigured, type ExtractOutcome } from "@/lib/extract/fromLink";
import { readCache, writeCache } from "@/lib/import/cache";
import { SafeFetchError, parsePublicUrl } from "@/lib/net/safeFetch";
import { RateLimiter, clientIp } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

// Each call is one small model request; these keep a burst (or a script) from running up the bill.
const anonymousLimiter = new RateLimiter(5, 10 * 60 * 1000);
const userLimiter = new RateLimiter(20, 10 * 60 * 1000);

function fail(code: keyof typeof EXTRACT_MESSAGES, status: number) {
  return NextResponse.json({ error: { code, message: EXTRACT_MESSAGES[code] } }, { status });
}

/**
 * "Fill from a link": reads one public page and proposes a contribution, only with what the page shows.
 * Stores nothing for the user; the proposal fills the form and the owner decides.
 */
export async function POST(request: Request) {
  if (!isExtractionConfigured()) return fail("unavailable", 503);

  let body: { url?: unknown; name?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("invalid_input", 400);
  }
  const name = typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim() : "";
  if (typeof body.url !== "string" || name.length < 2 || name.length > LIMITS.displayName) return fail("invalid_input", 400);
  let url: string;
  try {
    url = parsePublicUrl(body.url.trim()).toString();
  } catch {
    return fail("invalid_url", 400);
  }

  const user = isBackendConfigured() ? await currentUser().catch(() => null) : null;
  const limit = (user ? userLimiter : anonymousLimiter).take(user ? `u:${user.id}` : `ip:${clientIp(request)}`);
  if (!limit.ok) {
    return NextResponse.json(
      { error: { code: "rate_limited", message: EXTRACT_MESSAGES.rate_limited } },
      { status: 429, headers: { "retry-after": String(limit.retryAfterSeconds) } },
    );
  }

  const key = `extract:v1:${normalize(name)}:${url}`.slice(0, 600);
  const cached = isBackendConfigured() ? await readCache<ExtractOutcome>(key) : null;
  let outcome = cached;
  if (!outcome) {
    try {
      outcome = await extractFromPage(await fetchPage(url), name, askBedrock);
    } catch (error) {
      if (error instanceof SafeFetchError)
        return NextResponse.json({ error: { code: "fetch_failed", message: error.message } }, { status: 502 });
      console.error("extract failed", (error as Error).message);
      return fail("unavailable", 502);
    }
    if (isBackendConfigured() && (outcome.ok || outcome.reason !== "model_unavailable")) await writeCache(key, outcome);
  }

  if (!outcome.ok) return outcome.reason === "model_unavailable" ? fail("unavailable", 502) : fail("nothing_found", 422);
  return NextResponse.json({ proposal: { ...outcome.proposal, url } });
}
