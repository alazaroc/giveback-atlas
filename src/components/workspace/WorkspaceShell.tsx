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
import { givingYear } from "@/lib/import/sources";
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
  href: string;
  done: boolean;
}

/**
 * The trial is four steps, and the steps ARE the navigation: no account tabs while trying.
 * The highlighted step is the page you are on; a tick marks what is already done.
 */
function TrialSteps({ store, contributions }: { store: ReturnType<typeof useWorkspace>["store"]; contributions: Contribution[] }) {
  const pathname = usePathname();
  const [counts, setCounts] = useState({ candidates: 0, pending: 0, yearbook: false });
  const year = givingYear();
  useEffect(() => {
    let cancelled = false;
    Promise.all([store.listCandidates(), store.getYearbook(year)])
      .then(([candidates, yearbook]) => {
        if (cancelled) return;
        setCounts({
          candidates: candidates.length,
          pending: candidates.filter((c) => c.reviewState === "pending").length,
          yearbook: !!yearbook && !!(yearbook.headline || yearbook.narrative || yearbook.featuredIds.length),
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [store, year, contributions, pathname]);

  const steps: Step[] = [
    { label: "Your places", href: "/try", done: counts.candidates > 0 || contributions.length > 0 },
    { label: "Review and add", href: "/try/review", done: contributions.length > 0 && counts.pending === 0 },
    { label: `Your ${year}`, href: "/try/yearbook", done: counts.yearbook },
    { label: "Save and publish", href: "/try/settings", done: false },
  ];
  return (
    <nav aria-label="Steps" className="mt-6">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((step, i) => {
          const current = pathname === step.href;
          return (
            <li key={step.href}>
              <Link
                href={step.href}
                aria-current={current ? "step" : undefined}
                className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${
                  current ? "border-accent bg-accent-soft text-accent-strong" : "border-line bg-card hover:border-ink text-ink/80"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${step.done ? "bg-sage text-white" : "border border-current"}`}
                  aria-label={step.done ? "done" : undefined}
                >
                  {step.done ? "✓" : i + 1}
                </span>
                {step.label}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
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
            {store.kind === "sandbox"
              ? "Your Giveback Profile"
              : profile?.displayName
                ? `${profile.displayName}'s catalog`
                : "Your catalog"}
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
      {store.kind === "sandbox" ? (
        <TrialSteps store={store} contributions={contributions} />
      ) : (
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
      )}
      <div className="pt-6">{children}</div>
    </div>
  );
}
