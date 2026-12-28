import { after } from "next/server";
import { serviceClient } from "@/lib/backend/admin";
import { isBackendConfigured } from "@/lib/backend/server";
import { checkLink, isRunDue, mapLimited } from "@/lib/links/linkHealth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const BATCH_SIZE = 60;
const CONCURRENCY = 6;
const LAST_RUN_KEY = "job:link-check:last-run";

interface UrlToCheck {
  id: string;
  url: string;
}

async function lastRun(): Promise<string | null> {
  const { data } = await serviceClient().from("public_fetch_cache").select("fetched_at").eq("key", LAST_RUN_KEY).maybeSingle();
  return (data as { fetched_at: string } | null)?.fetched_at ?? null;
}

async function markRun(): Promise<void> {
  const { error } = await serviceClient()
    .from("public_fetch_cache")
    .upsert({ key: LAST_RUN_KEY, payload: {}, fetched_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) console.error("link check: saving the run time failed", error.code, error.message);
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
  const checkedAt = new Date().toISOString();
  const { error } = await serviceClient()
    .from("contribution_urls")
    .update(status ? { check_status: status, checked_at: checkedAt } : { checked_at: checkedAt })
    .eq("id", id);
  if (error) console.error("link check: saving a result failed", error.code, error.message);
}

/**
 * Called every few days by Amazon EventBridge (infra/scheduler.yaml). It needs no secret: a run happens at
 * most once per interval, whoever calls, so extra calls cost one database read. That read is also what keeps
 * the free-plan backend from being paused after 7 idle days.
 * Answers at once and works after the response, because an EventBridge API destination waits at most 5 seconds.
 */
export async function POST() {
  if (!isBackendConfigured()) return new Response(null, { status: 503 });
  let previous: string | null;
  try {
    previous = await lastRun();
  } catch (error) {
    console.error("link check: backend unavailable", (error as Error).message);
    return new Response(null, { status: 503 });
  }
  if (!isRunDue(previous)) return new Response(null, { status: 204 });
  await markRun();
  after(async () => {
    const batch = await nextBatch();
    await mapLimited(batch, CONCURRENCY, recordResult);
    console.info("link check: done", batch.length);
  });
  return new Response(null, { status: 202 });
}
