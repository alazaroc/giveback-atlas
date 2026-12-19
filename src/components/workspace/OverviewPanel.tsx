"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { isPublicContribution } from "@/lib/domain/publication";
import { givingYear } from "@/lib/import/sources";
import type { Candidate } from "@/lib/domain/types";
import { Notice, Skeleton } from "../ui";
import { SandboxBridge } from "./SandboxBridge";
import { useWorkspace } from "./WorkspaceContext";

const primary = "bg-accent hover:bg-accent-strong inline-flex rounded-lg px-3 py-2 font-semibold text-white";
const secondary = "border-line hover:border-ink inline-flex rounded-lg border px-3 py-2 font-semibold";

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <li className="border-line bg-card flex gap-4 rounded-2xl border p-5">
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-serif text-lg font-semibold ${done ? "bg-sage text-white" : "bg-paper-2 text-ink"}`}
        aria-hidden
      >
        {done ? "✓" : n}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-semibold">
          {title} {done ? <span className="sr-only">(done)</span> : null}
        </h2>
        <div className="text-ink/85 mt-1 text-sm">{children}</div>
      </div>
    </li>
  );
}

export function OverviewPanel() {
  const { store, basePath, profile, contributions, loading, error, reload } = useWorkspace();
  const [candidates, setCandidates] = useState<Candidate[]>([]);

  useEffect(() => {
    store
      .listCandidates()
      .then(setCandidates)
      .catch(() => setCandidates([]));
  }, [store]);

  if (loading) return <Skeleton />;
  if (error) return <Notice tone="error">{error}</Notice>;

  const publicCount = contributions.filter(isPublicContribution).length;
  const drafts = contributions.filter((c) => c.editorialStatus === "draft").length;
  const pending = candidates.filter((c) => c.reviewState === "pending").length;
  const year = givingYear();

  return (
    <div className="space-y-6">
      <SandboxBridge onDone={reload} />
      <ol className="grid gap-4">
        <Step n={1} title="Find your contributions" done={contributions.length > 0}>
          {contributions.length > 0 ? `${contributions.length} contributions in your catalog.` : "Search GitHub and your blogs in one go."}
          <div className="mt-3">
            <Link href={`${basePath}/import`} className={contributions.length ? secondary : primary}>
              Search your places
            </Link>
          </div>
        </Step>
        <Step n={2} title="Review and add" done={contributions.length > 0 && pending === 0}>
          {pending > 0 ? `${pending} found contributions are waiting for you. ` : ""}
          {drafts > 0 ? `${drafts} drafts are not public yet. ` : ""}
          {publicCount > 0 ? `${publicCount} approved and visible.` : "Talks, workshops and events go in by hand."}
          <div className="mt-3">
            {pending > 0 ? (
              <Link href={`${basePath}/import#review`} className={primary}>
                Review {pending} waiting
              </Link>
            ) : (
              <Link href={`${basePath}/contributions`} className={secondary}>
                Add a talk, workshop or event
              </Link>
            )}
          </div>
        </Step>
        <Step n={3} title={`Your ${year}`} done={false}>
          Your Year of Giving Back: highlights, a few words if you like, an image and a post to share.
          <div className="mt-3">
            <Link href={`${basePath}/yearbook`} className={secondary}>
              Create your Year of Giving Back
            </Link>
          </div>
        </Step>
        <Step n={4} title="Publish and share" done={!!profile?.isPublished}>
          {profile?.isPublished ? (
            <>
              Your profile is public at{" "}
              <Link href={`/u/${profile.slug}`} className="font-semibold underline">
                /u/{profile.slug}
              </Link>
              .
            </>
          ) : (
            <>
              Your profile is private. Publish it to get your link.
              <div className="mt-3">
                <Link href={`${basePath}/settings#publish`} className={primary}>
                  Publish my profile
                </Link>
              </div>
            </>
          )}
        </Step>
      </ol>
    </div>
  );
}
