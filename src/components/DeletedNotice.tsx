"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { COPY } from "@/content/en";

/** Shown on the home page right after an account was deleted (`/?deleted=1`). Dismissible. */
export function DeletedNotice() {
  const router = useRouter();
  const deleted = useSearchParams().get("deleted") === "1";
  const [dismissed, setDismissed] = useState(false);
  if (!deleted || dismissed) return null;
  return (
    <div role="status" className="border-sage/30 bg-sage-soft text-sage border-b">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 text-sm font-semibold sm:px-6">
        <p className="min-w-0 flex-1">{COPY.accountDeleted}</p>
        <button
          type="button"
          aria-label="Dismiss"
          className="hover:bg-sage/10 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
          onClick={() => {
            setDismissed(true);
            router.replace("/");
          }}
        >
          <span aria-hidden>✕</span>
        </button>
      </div>
    </div>
  );
}
