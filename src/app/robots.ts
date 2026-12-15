import type { MetadataRoute } from "next";
import { requestOrigin } from "@/lib/origin";
import { currentEnvironment } from "@/lib/site";

/** Preview is for testing only: nothing there may be crawled. Production allows the public pages. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  if (currentEnvironment() === "preview") return { rules: [{ userAgent: "*", disallow: "/" }] };
  const origin = await requestOrigin();
  return {
    rules: [
      { userAgent: "*", allow: ["/", "/u/", "/try", "/create", "/discover"], disallow: ["/dashboard", "/api/", "/sign-in", "/sign-up"] },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
