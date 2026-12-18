import { NextResponse } from "next/server";
import { currentUser, isBackendConfigured } from "@/lib/backend/server";
import { readCache, writeCache } from "@/lib/import/cache";
import { parseSinceYear } from "@/lib/import/period";
import { cacheKey, isImportType, runImport } from "@/lib/import/run";
import { IMPORT_CAPS, ImportError } from "@/lib/import/types";
import { RateLimiter, clientIp } from "@/lib/rateLimit";

const anonymousLimiter = new RateLimiter(8, 10 * 60 * 1000);
const userLimiter = new RateLimiter(30, 10 * 60 * 1000);

/**
 * Reads PUBLIC data from GitHub, DEV or a feed and returns candidates. It stores nothing for the user:
 * the browser saves candidates through the Data API as the user, so RLS applies (or keeps them locally in the sandbox).
 */
export async function POST(request: Request) {
  let body: { type?: unknown; input?: unknown; sinceYear?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { code: "invalid_input", message: "Send a type and a username or address." } }, { status: 400 });
  }
  if (!isImportType(body.type) || typeof body.input !== "string") {
    return NextResponse.json({ error: { code: "invalid_input", message: "Send a type and a username or address." } }, { status: 400 });
  }

  const since = body.sinceYear === undefined ? null : parseSinceYear(body.sinceYear, new Date().getFullYear());
  if (since === undefined) {
    return NextResponse.json({ error: { code: "invalid_input", message: "Pick a valid period." } }, { status: 400 });
  }

  const user = isBackendConfigured() ? await currentUser().catch(() => null) : null;
  const limit = (user ? userLimiter : anonymousLimiter).take(user ? `u:${user.id}` : `ip:${clientIp(request)}`);
  if (!limit.ok) {
    return NextResponse.json(
      {
        error: {
          code: "rate_limited",
          message: "You've imported a lot in a short time. Try again in a few minutes.",
          retryAfterSeconds: limit.retryAfterSeconds,
        },
      },
      { status: 429, headers: { "retry-after": String(limit.retryAfterSeconds) } },
    );
  }

  const maxItems = user ? IMPORT_CAPS.maxItems : IMPORT_CAPS.anonymousMaxItems;
  const key = `${cacheKey(body.type, body.input, since)}:${maxItems}`;
  try {
    const cached = isBackendConfigured() ? await readCache(key) : null;
    const result = cached ?? (await runImport(body.type, body.input, maxItems, since));
    if (!cached && isBackendConfigured()) await writeCache(key, result);
    return NextResponse.json({ ...result, cached: !!cached });
  } catch (error) {
    if (error instanceof ImportError) {
      const status = error.code === "rate_limited" ? 429 : error.code === "not_found" ? 404 : error.code === "invalid_input" ? 400 : 502;
      return NextResponse.json(
        { error: { code: error.code, message: error.message, retryAfterSeconds: error.retryAfterSeconds } },
        { status },
      );
    }
    console.error("import failed", body.type, (error as Error).message);
    return NextResponse.json(
      { error: { code: "upstream_error", message: "Something went wrong while importing. Try again." } },
      { status: 500 },
    );
  }
}
