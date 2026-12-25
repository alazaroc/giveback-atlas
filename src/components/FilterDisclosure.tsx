"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";

const DESKTOP_QUERY = "(min-width: 768px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** Collapsible filter panel: collapsed on mobile, expanded on desktop until the visitor chooses. */
export function FilterDisclosure({ summary, children }: { summary: string; children: ReactNode }) {
  const isDesktop = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  );
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? isDesktop;
  return (
    <div className="mt-8">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="profile-filters"
        onClick={() => setChosen(!open)}
        className="border-line bg-card flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border px-4 py-2 text-left"
      >
        <span className="min-w-0">
          <span className="text-muted block text-xs font-semibold tracking-wider uppercase">Filters</span>
          <span className="block text-sm font-medium break-words">{summary}</span>
        </span>
        <span className="text-muted shrink-0 text-sm font-semibold">{open ? "Hide" : "Show"}</span>
      </button>
      <div id="profile-filters" hidden={!open} className="mt-3">
        {children}
      </div>
    </div>
  );
}
