import { serviceClient } from "@/lib/backend/admin";
import { isBackendConfigured } from "@/lib/backend/server";
import { cleanDetail, isFunnelEvent, isVisitorId } from "@/lib/analytics/events";
import { RateLimiter, clientIp } from "@/lib/rateLimit";
import { currentEnvironment } from "@/lib/site";

const limiter = new RateLimiter(120, 10 * 60 * 1000);

/** Writes one anonymous funnel event (service role; the table has no user grants). Always answers 204. */
export async function POST(request: Request) {
  if (!isBackendConfigured() || !limiter.take(clientIp(request)).ok) return new Response(null, { status: 204 });
  const raw = await request.text();
  if (raw.length > 512) return new Response(null, { status: 204 });
  try {
    const body = JSON.parse(raw) as { event?: unknown; visitor?: unknown; detail?: unknown };
    if (isFunnelEvent(body.event) && isVisitorId(body.visitor)) {
      const { error } = await serviceClient()
        .from("analytics_events")
        .insert({ event: body.event, visitor: body.visitor, detail: cleanDetail(body.detail), environment: currentEnvironment() });
      if (error) console.error("analytics insert failed", error.code, error.message);
    }
  } catch (error) {
    console.error("analytics event rejected", (error as Error).message);
  }
  return new Response(null, { status: 204 });
}
