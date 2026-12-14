"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { isPublicContribution } from "@/lib/domain/publication";
import type { Candidate } from "@/lib/domain/types";
import { AccountStore } from "@/lib/store/accountStore";
import { SandboxStore } from "@/lib/store/sandboxStore";
import { Button, Notice, Skeleton } from "../ui";
import { useWorkspace } from "./WorkspaceContext";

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

/** Moves the anonymous trial catalog into the new account as drafts, once. */
function SandboxBridge({ onDone }: { onDone: () => Promise<void> }) {
  const { store } = useWorkspace();
  // Rendered only on the client (the workspace shows a skeleton until it has loaded), so localStorage is available.
  const [sandbox] = useState(() => (typeof window === "undefined" ? null : new SandboxStore(window.localStorage)));
  const [count, setCount] = useState(() => sandbox?.snapshot().contributions.length ?? 0);
  const [status, setStatus] = useState<string | null>(null);

  if (!sandbox || count === 0 || !(store instanceof AccountStore)) return null;

  async function move() {
    if (!sandbox) return;
    const state = sandbox.snapshot();
    let moved = 0;
    for (const c of state.contributions) {
      try {
        await store.saveContribution({ ...c, id: "", editorialStatus: "draft" });
        moved += 1;
      } catch (e) {
        console.error("could not move sandbox item", e);
      }
    }
    sandbox.clear();
    setCount(0);
    setStatus(`Moved ${moved} contributions as drafts. Review and approve them in Contributions.`);
    await onDone();
  }

  return (
    <div className="border-sage/30 bg-sage-soft flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center">
      <p className="text-sage flex-1 text-sm">
        {status ?? `You have ${count} contributions from your trial in this browser. Bring them into your account?`}
      </p>
      {status ? null : (
        <div className="flex gap-2">
          <Button variant="primary" onClick={() => void move()}>
            Bring them in
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              sandbox.clear();
              setCount(0);
            }}
          >
            Discard
          </Button>
        </div>
      )}
    </div>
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

  return (
    <div className="space-y-6">
      <SandboxBridge onDone={reload} />
      <ol className="grid gap-4">
        <Step n={1} title="Collect" done={contributions.length > 0}>
          {contributions.length > 0
            ? `${contributions.length} contributions in your catalog.`
            : "Import from GitHub, DEV or your blog, or add something by hand."}
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href={`${basePath}/import`} className="bg-accent hover:bg-accent-strong rounded-lg px-3 py-2 font-semibold text-white">
              Import
            </Link>
            <Link href={`${basePath}/contributions`} className="border-line hover:border-ink rounded-lg border px-3 py-2 font-semibold">
              Add by hand
            </Link>
          </div>
        </Step>
        <Step n={2} title="Curate" done={contributions.length > 0 && drafts === 0 && pending === 0}>
          {pending > 0 ? `${pending} imported candidates are waiting for review. ` : ""}
          {drafts > 0 ? `${drafts} drafts are not public yet. ` : ""}
          {publicCount > 0 ? `${publicCount} approved and visible.` : "Approve what you want people to discover."}
        </Step>
        <Step n={3} title="Share" done={!!profile?.isPublished}>
          {store.kind === "sandbox" ? (
            <>
              Build your yearbook and image here. To publish a public profile,{" "}
              <Link href="/sign-up?from=try" className="font-semibold underline">
                create an account
              </Link>
              .
            </>
          ) : profile?.isPublished ? (
            <>
              Your profile is public at{" "}
              <Link href={`/u/${profile.slug}`} className="font-semibold underline">
                /u/{profile.slug}
              </Link>
              .
            </>
          ) : (
            "Your profile is private until you publish it in Profile & privacy."
          )}
          <div className="mt-3">
            <Link href={`${basePath}/yearbook`} className="border-line hover:border-ink rounded-lg border px-3 py-2 font-semibold">
              Create your Year of Giving Back
            </Link>
          </div>
        </Step>
      </ol>
    </div>
  );
}
