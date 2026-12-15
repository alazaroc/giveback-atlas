"use client";
import type { FunnelEvent } from "./events";

const VISITOR_KEY = "giveback-visitor";
const ONCE_KEY = "giveback-funnel-once";
/** Steps counted once per browser, so reloads don't inflate them. */
const ONCE: FunnelEvent[] = ["trial_started", "first_contribution_approved", "signup_completed", "profile_published"];

function visitorId(): string {
  let id = window.localStorage.getItem(VISITOR_KEY);
  if (!id || !/^[a-z0-9]{16,40}$/.test(id)) {
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    id = Array.from(bytes, (b) => b.toString(36).padStart(2, "0"))
      .join("")
      .slice(0, 24);
    window.localStorage.setItem(VISITOR_KEY, id);
  }
  return id;
}

/**
 * Records one funnel step with a random per-browser id. Best effort: it never throws, never blocks
 * the UI and respects the browser's Do Not Track / Global Privacy Control signals.
 */
export function track(event: FunnelEvent, detail?: string): void {
  try {
    if (typeof window === "undefined") return;
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.doNotTrack === "1" || nav.globalPrivacyControl) return;
    if (ONCE.includes(event)) {
      const done = new Set<string>(JSON.parse(window.localStorage.getItem(ONCE_KEY) ?? "[]"));
      if (done.has(event)) return;
      done.add(event);
      window.localStorage.setItem(ONCE_KEY, JSON.stringify([...done]));
    }
    const body = JSON.stringify({ event, visitor: visitorId(), detail });
    if (!navigator.sendBeacon?.("/api/events", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(
        () => undefined,
      );
    }
  } catch {
    // Analytics must never break the product.
  }
}
