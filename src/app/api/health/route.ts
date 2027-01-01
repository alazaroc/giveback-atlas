import { NextResponse } from "next/server";
import { anonClient, isBackendConfigured } from "@/lib/backend/server";

export const dynamic = "force-dynamic";

/** Health check (also used by hand after a deploy): touches the database so the free-plan backend isn't paused after 7 idle days. */
export async function GET() {
  if (!isBackendConfigured()) return NextResponse.json({ ok: false, backend: "not_configured" }, { status: 503 });
  const started = Date.now();
  const { error } = await anonClient().from("profiles").select("slug").limit(1);
  if (error) {
    console.error("health check failed", error.code, error.message);
    return NextResponse.json({ ok: false, backend: "unavailable" }, { status: 503 });
  }
  return NextResponse.json({ ok: true, backend: "ok", ms: Date.now() - started }, { headers: { "cache-control": "no-store" } });
}
