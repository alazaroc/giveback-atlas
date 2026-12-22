"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { track } from "@/lib/analytics/client";
import { isPublicContribution } from "@/lib/domain/publication";
import type { Contribution } from "@/lib/domain/types";
import { Icon, type IconName } from "../Icon";
import { useWorkspace } from "./WorkspaceContext";

/** Three places, the same on a phone (bottom bar) and on a computer (tabs under the header). */
const TABS: { path: string; label: string; icon: IconName }[] = [
  { path: "", label: "Profile", icon: "users" },
  { path: "/contributions", label: "Contributions", icon: "book" },
  { path: "/yearbook", label: "Yearbook", icon: "sparkle" },
];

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
  useFirstApproval(contributions, loading);
  const isActive = (path: string) => (path === "" ? pathname === basePath : pathname.startsWith(`${basePath}${path}`));
  // Full-screen steps (finding contributions) and the sign-up window bring their own frame.
  const fullScreen = !profile || pathname.startsWith(`${basePath}/import`);
  // The phone's bottom bar covers the end of the page; the footer makes room for it while the bar is there.
  useEffect(() => {
    if (fullScreen) return;
    document.body.dataset.tabbar = "on";
    return () => {
      delete document.body.dataset.tabbar;
    };
  }, [fullScreen]);
  if (fullScreen) return <>{children}</>;

  return (
    <>
      <nav aria-label="Workspace" className="border-line bg-paper/95 sticky top-16 z-20 hidden border-b backdrop-blur sm:block">
        <ul className="mx-auto flex max-w-4xl gap-1 px-6">
          {TABS.map((tab) => (
            <li key={tab.path}>
              <Link
                href={`${basePath}${tab.path}`}
                aria-current={isActive(tab.path) ? "page" : undefined}
                className={`inline-flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-semibold ${
                  isActive(tab.path) ? "border-accent text-ink" : "text-muted hover:text-ink border-transparent"
                }`}
              >
                <Icon name={tab.icon} />
                {tab.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mx-auto max-w-4xl px-4 pt-6 pb-28 sm:px-6 sm:pb-10">{children}</div>
      <nav
        aria-label="Workspace (mobile)"
        className="border-line bg-paper/95 fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
      >
        <ul className="grid grid-cols-3">
          {TABS.map((tab) => (
            <li key={tab.path}>
              <Link
                href={`${basePath}${tab.path}`}
                aria-current={isActive(tab.path) ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                  isActive(tab.path) ? "text-accent-strong" : "text-muted"
                }`}
              >
                <Icon name={tab.icon} className="h-5 w-5" />
                {tab.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
