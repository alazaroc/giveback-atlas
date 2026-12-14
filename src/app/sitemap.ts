import type { MetadataRoute } from "next";
import { anonClient, isBackendConfigured } from "@/lib/backend/server";
import { requestOrigin } from "@/lib/origin";

/** Only published, non-demo profiles are listed; drafts are never indexed. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await requestOrigin();
  const pages: MetadataRoute.Sitemap = ["", "/create", "/discover", "/about", "/privacy"].map((path) => ({ url: `${origin}${path}` }));
  if (!isBackendConfigured()) return pages;
  const { data } = await anonClient().from("profiles").select("slug, is_demo").eq("is_published", true).limit(1000);
  for (const row of (data ?? []) as { slug: string; is_demo: boolean }[]) {
    if (!row.is_demo) pages.push({ url: `${origin}/u/${row.slug}` });
  }
  return pages;
}
