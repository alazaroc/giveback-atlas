import type { MetadataRoute } from "next";
import { anonClient, isBackendConfigured } from "@/lib/backend/server";
import { requestOrigin } from "@/lib/origin";
import { currentEnvironment } from "@/lib/site";

/** Lists only published, non-demo profiles whose owner allowed search engines. Empty on preview. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (currentEnvironment() === "preview") return [];
  const origin = await requestOrigin();
  const pages: MetadataRoute.Sitemap = ["", "/create", "/discover", "/about", "/privacy"].map((path) => ({ url: `${origin}${path}` }));
  if (!isBackendConfigured()) return pages;
  const { data } = await anonClient()
    .from("profiles")
    .select("slug")
    .eq("is_published", true)
    .eq("allow_indexing", true)
    .eq("is_demo", false)
    .limit(1000);
  for (const row of (data ?? []) as { slug: string }[]) pages.push({ url: `${origin}/u/${row.slug}` });
  return pages;
}
