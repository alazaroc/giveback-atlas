import "server-only";
import { serviceClient } from "../backend/admin";
import type { ImportResult } from "./types";

const TTL_MS = 15 * 60 * 1000;
const memory = new Map<string, { at: number; value: unknown }>();

/**
 * Public upstream results are cached for 15 minutes (spec R-IMP-10): in memory, and in a
 * service-only table so every server instance shares it. Cache failures never break an import.
 */
export async function readCache<T = ImportResult>(key: string): Promise<T | null> {
  const local = memory.get(key);
  if (local && Date.now() - local.at < TTL_MS) return local.value as T;
  try {
    const { data } = await serviceClient().from("public_fetch_cache").select("payload, fetched_at").eq("key", key).maybeSingle();
    const row = data as { payload: T; fetched_at: string } | null;
    if (row && Date.now() - Date.parse(row.fetched_at) < TTL_MS) {
      memory.set(key, { at: Date.parse(row.fetched_at), value: row.payload });
      return row.payload;
    }
  } catch (error) {
    console.error("import cache read failed", (error as Error).message);
  }
  return null;
}

export async function writeCache<T = ImportResult>(key: string, value: T): Promise<void> {
  memory.set(key, { at: Date.now(), value });
  if (memory.size > 500) memory.delete(memory.keys().next().value as string);
  try {
    await serviceClient()
      .from("public_fetch_cache")
      .upsert({ key, payload: value, fetched_at: new Date().toISOString() }, { onConflict: "key" });
  } catch (error) {
    console.error("import cache write failed", (error as Error).message);
  }
}
