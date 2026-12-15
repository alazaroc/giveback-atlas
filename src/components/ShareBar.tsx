"use client";
import Link from "next/link";
import { useState } from "react";
import { track } from "@/lib/analytics/client";
import { useIsClient } from "@/lib/useIsClient";
import { Icon } from "./Icon";

const LINKEDIN_SHARE = "https://www.linkedin.com/sharing/share-offsite/?url=";
const linkClass =
  "border-line bg-card hover:border-accent inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-sm font-semibold";

/** Share a public profile or yearbook: native share sheet where available, copy link and LinkedIn. */
export function ShareBar({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  // Decided after hydration, so server and client render the same markup first.
  const canShare = useIsClient() && typeof navigator.share === "function";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      track("share_link_generated", "copy");
      window.setTimeout(() => setCopied(false), 2500);
    } catch (error) {
      console.error("copy link failed", error);
      window.prompt("Copy this link", url);
    }
  }

  async function share() {
    try {
      await navigator.share({ title, url });
      track("share_link_generated", "native");
    } catch {
      // The visitor closed the share sheet.
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canShare ? (
        <button type="button" onClick={() => void share()} className={linkClass}>
          <Icon name="external" /> Share
        </button>
      ) : null}
      <button type="button" onClick={() => void copy()} className={linkClass} aria-live="polite">
        <Icon name={copied ? "check" : "copy"} /> {copied ? "Link copied" : "Copy link"}
      </button>
      <a
        href={`${LINKEDIN_SHARE}${encodeURIComponent(url)}`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => track("share_link_generated", "linkedin")}
        className={linkClass}
      >
        <Icon name="link" /> Share on LinkedIn
      </a>
    </div>
  );
}

/** A quiet invitation at the end of public pages: make your own, or meet more people. */
export function CreateYourOwn() {
  return (
    <aside className="border-line text-muted mt-14 flex flex-col gap-2 border-t pt-6 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p>
        Made with Giveback Yearbook.{" "}
        <Link href="/create" className="text-accent-strong font-semibold hover:underline">
          Create your own, free
        </Link>
      </p>
      <Link href="/discover" className="text-ink font-semibold hover:underline">
        Discover more people who give back →
      </Link>
    </aside>
  );
}
