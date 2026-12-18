"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics/client";
import { backend } from "@/lib/backend/browser";
import { isPublicContribution } from "@/lib/domain/publication";
import type { Contribution } from "@/lib/domain/types";
import { RESUME_KEY } from "@/lib/store/trialKeys";
import { COPY } from "@/content/en";
import { useWorkspace } from "./WorkspaceContext";

const TABS = [
  { path: "", label: "Overview" },
  { path: "/contributions", label: "Contributions" },
  { path: "/import", label: "Import" },
  { path: "/yearbook", label: "Yearbook" },
  { path: "/settings", label: "Profile & privacy" },
] as const;

/** Remembers where the visitor is in the trial, so after signing up they continue on the same page. */
function useTrialResume(active: boolean, pathname: string) {
  useEffect(() => {
    if (active) window.localStorage.setItem(RESUME_KEY, pathname);
  }, [active, pathname]);
}

/** Records the moment the catalog gets its first approved, visible contribution (not on every load). */
function useFirstApproval(contributions: Contribution[], loading: boolean) {
  const approved = contributions.filter(isPublicContribution).length;
  const previous = useRef<number | null>(null);
  useEffect(() => {
    if (loading) return;
    if (previous.current === 0 && approved > 0) track("first_contribution_approved");
    previous.current = approved;
  }, [approved, loading]);
}

/**
 * Before the visitor has built anything, a quiet note. Once something is approved, the contextual
 * invitation to save it: value first, account second.
 */
function TrialBanner({ hasValue }: { hasValue: boolean }) {
  const startSignUp = () => {
    window.localStorage.setItem(RESUME_KEY, window.location.pathname);
    track("signup_started", "trial");
  };
  if (!hasValue) {
    return (
      <div
        role="note"
        className="border-line bg-card text-muted mb-6 flex flex-col gap-3 rounded-2xl border px-4 py-3 text-sm sm:flex-row sm:items-center"
      >
        <span className="flex-1">{COPY.sandboxBanner}</span>
        <Link href="/sign-up?from=try" onClick={startSignUp} className="text-accent-strong self-start font-semibold underline sm:self-auto">
          Sign up
        </Link>
      </div>
    );
  }
  return (
    <div
      role="note"
      className="border-accent/30 bg-accent-soft text-accent-strong mb-6 flex flex-col gap-3 rounded-2xl border px-4 py-4 sm:flex-row sm:items-center"
    >
      <p className="flex-1 font-medium">{COPY.saveTrialCta}</p>
      <Link
        href="/sign-up?from=try"
        onClick={startSignUp}
        className="bg-accent hover:bg-accent-strong self-start rounded-lg px-4 py-2.5 text-sm font-semibold whitespace-nowrap text-white sm:self-auto"
      >
        {COPY.saveTrialButton}
      </Link>
    </div>
  );
}

interface Step {
  label: string;
  done: boolean;
  href: string;
  action: string;
}

/** The path from nothing to a published yearbook, with the one next thing to do. Tabs stay for free navigation. */
function Steps({
  store,
  basePath,
  contributions,
  published,
}: {
  store: ReturnType<typeof useWorkspace>["store"];
  basePath: string;
  contributions: Contribution[];
  published: boolean;
}) {
  const [pending, setPending] = useState(0);
  const [yearbookStarted, setYearbookStarted] = useState(false);
  const year = new Date().getFullYear();
  useEffect(() => {
    let cancelled = false;
    Promise.all([store.listCandidates(), store.getYearbook(year)])
      .then(([candidates, yearbook]) => {
        if (cancelled) return;
        setPending(candidates.filter((c) => c.reviewState === "pending").length);
        setYearbookStarted(!!yearbook && !!(yearbook.headline || yearbook.narrative || yearbook.featuredIds.length));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [store, year, contributions]);

  const steps: Step[] = [
    { label: "Find or add contributions", done: contributions.length > 0, href: `${basePath}/import`, action: "Find your contributions" },
    {
      label: "Review what you found",
      done: contributions.length > 0 && pending === 0,
      href: `${basePath}/import`,
      action: `Review ${pending} candidates`,
    },
    { label: `Create your ${year} yearbook`, done: yearbookStarted, href: `${basePath}/yearbook`, action: "Create your yearbook" },
    { label: "Publish your link", done: published, href: `${basePath}/settings`, action: "Publish your profile" },
  ];
  const current = steps.findIndex((s) => !s.done);
  if (current === -1) return null;
  return (
    <section aria-label="Your next steps" className="border-line bg-card mt-6 rounded-2xl border p-4">
      <ol className="grid gap-2 sm:grid-cols-4">
        {steps.map((step, i) => (
          <li
            key={step.label}
            aria-current={i === current ? "step" : undefined}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${i === current ? "bg-accent-soft text-accent-strong font-semibold" : step.done ? "text-sage" : "text-muted"}`}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-xs">
              {step.done ? "✓" : i + 1}
            </span>
            {step.label}
          </li>
        ))}
      </ol>
      <Link
        href={steps[current].href}
        className="bg-accent hover:bg-accent-strong mt-3 inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-white"
      >
        {steps[current].action} →
      </Link>
    </section>
  );
}

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const { basePath, store, profile, contributions, loading } = useWorkspace();
  const pathname = usePathname();
  const router = useRouter();
  useTrialResume(store.kind === "sandbox", pathname);
  useFirstApproval(contributions, loading);
  const isActive = (path: string) => (path === "" ? pathname === basePath : pathname.startsWith(`${basePath}${path}`));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {store.kind === "sandbox" ? <TrialBanner hasValue={contributions.some(isPublicContribution)} /> : null}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-accent-strong text-sm font-semibold tracking-wider uppercase">
            {store.kind === "sandbox" ? "Try it" : "Your workspace"}
          </p>
          <h1 className="font-serif text-3xl font-semibold">
            {profile?.displayName ? `${profile.displayName}'s catalog` : "Your catalog"}
          </h1>
        </div>
        {store.kind === "account" ? (
          <div className="flex items-center gap-4 text-sm">
            {profile?.isPublished ? (
              <Link href={`/u/${profile.slug}`} className="text-accent-strong font-semibold hover:underline">
                View public profile →
              </Link>
            ) : (
              <span className="text-muted">Your profile is private</span>
            )}
            <button
              type="button"
              className="text-ink font-semibold underline-offset-4 hover:underline"
              onClick={async () => {
                await backend()
                  .auth.signOut()
                  .catch(() => undefined);
                router.push("/");
                router.refresh();
              }}
            >
              Sign out
            </button>
          </div>
        ) : null}
      </div>
      <Steps
        store={store}
        basePath={basePath}
        contributions={contributions}
        published={store.kind === "account" && !!profile?.isPublished}
      />
      <nav aria-label="Workspace" className="border-line -mx-4 mt-6 overflow-x-auto border-b px-4 sm:mx-0 sm:px-0">
        <ul className="flex min-w-max gap-1">
          {TABS.map((tab) => (
            <li key={tab.path}>
              <Link
                href={`${basePath}${tab.path}`}
                aria-current={isActive(tab.path) ? "page" : undefined}
                className={`inline-block border-b-2 px-3 py-3 text-sm font-semibold ${
                  isActive(tab.path) ? "border-accent text-ink" : "text-muted hover:text-ink border-transparent"
                }`}
              >
                {tab.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="pt-6">{children}</div>
    </div>
  );
}
