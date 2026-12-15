"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { track } from "@/lib/analytics/client";

/**
 * Two site-wide funnel steps: a visit to the landing page, and a click on a link to an original
 * resource (marked with `data-resource="<kind>"`). Only the link kind is sent, never the URL.
 */
export function FunnelListener() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname === "/") track("landing_visit");
  }, [pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const link = (event.target as Element | null)?.closest?.("a[data-resource]");
      if (link) track("resource_opened", link.getAttribute("data-resource") ?? undefined);
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return null;
}
