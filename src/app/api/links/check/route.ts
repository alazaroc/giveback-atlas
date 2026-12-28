import { createHash, timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { serviceClient } from "@/lib/backend/admin";
import { isBackendConfigured } from "@/lib/backend/server";
import { checkLink, mapLimited } from "@/lib/links/linkHealth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BATCH_SIZE = 20;
const CONCURRENCY = 5;

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

function isAuthorized(request: Request): boolean {
  const secret = process.env.LINK_CHECK_SECRET;
  if (!secret) return false;
  return timingSafeEqual(digest(request.headers.get("x-cron-secret") ?? ""), digest(secret));
}

interface UrlToCheck {
  id: string;
  url: string;
}

/** The least recently checked links of approved, visible contributions. */
async function nextBatch(): Promise<UrlToCheck[]> {
  const { data, error } = await serviceClient()
    .from("contribution_urls")
    .select("id, url, contributions!inner(editorial_status, visibility)")
    .eq("contributions.editorial_status", "approved")
    .eq("contributions.visibility", "visible")
    .order("checked_at", { ascending: true, nullsFirst: true })
    .limit(BATCH_SIZE);
  if (error) {
    console.error("link check: reading the batch failed", error.code, error.message);
    return [];
  }
  return (data ?? []) as UrlToCheck[];
}

async function recordResult({ id, url }: UrlToCheck): Promise<void> {
  const status = await checkLink(url);
  const update = status ? { check_status: status, checked_at: new Date().toISOString() } : { checked_at: new Date().toISOString() };
  const { error } = await serviceClient().from("contribution_urls").update(update).eq("id", id);
  if (error) console.error("link check: saving a result failed", error.code, error.message);
}

/**
 * Called on a schedule by Amazon EventBridge (see infra/scheduler.yaml). Answers at once and checks
 * the batch after the response, because an EventBridge API destination waits at most 5 seconds.
 */
export async function POST(request: Request) {
  if (!isAuthorized(request)) return new Response(null, { status: 401 });
  if (!isBackendConfigured()) return new Response(null, { status: 503 });
  after(async () => {
    const batch = await nextBatch();
    await mapLimited(batch, CONCURRENCY, recordResult);
    console.info("link check: done", batch.length);
  });
  return new Response(null, { status: 202 });
}
