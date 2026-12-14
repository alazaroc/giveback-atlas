import type { MetadataRoute } from "next";
import { requestOrigin } from "@/lib/origin";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await requestOrigin();
  return {
    rules: [
      { userAgent: "*", allow: ["/", "/u/", "/try", "/create", "/discover"], disallow: ["/dashboard", "/api/", "/sign-in", "/sign-up"] },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
