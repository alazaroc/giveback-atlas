"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { track } from "@/lib/analytics/client";
import { backend } from "@/lib/backend/browser";
import { isPublicContribution } from "@/lib/domain/publication";
import type { Contribution } from "@/lib/domain/types";
import { useWorkspace } from "./WorkspaceContext";

const TABS = [
  { path: "", label: "Overview" },
  { path: "/contributions", label: "Contributions" },
  { path: "/import", label: "Import" },
  { path: "/yearbook", label: "Yearbook" },
  { path: "/settings", label: "Profile & privacy" },
] as const;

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

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const { basePath, profile, contributions, loading } = useWorkspace();
  const pathname = usePathname();
  const router = useRouter();
  useFirstApproval(contributions, loading);
  const isActive = (path: string) => (path === "" ? pathname === basePath : pathname.startsWith(`${basePath}${path}`));

  // Without a profile the sign-up window is all there is: no tabs to wander into.
  if (!profile) return <>{children}</>;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-accent-strong text-sm font-semibold tracking-wider uppercase">Your workspace</p>
          <h1 className="font-serif text-3xl font-semibold">{profile.displayName ? `${profile.displayName}'s catalog` : "Your catalog"}</h1>
        </div>
        <div className="flex items-center gap-4 text-sm">
          {profile.isPublished ? (
            <Link href={`/u/${profile.slug}`} className="text-accent-strong font-semibold hover:underline">
              View public profile →
            </Link>
          ) : (
            <span className="text-muted">Your profile is private</span>
          )}
          <button
            type="button"
            className="text-ink cursor-pointer font-semibold underline-offset-4 hover:underline"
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
      </div>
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
