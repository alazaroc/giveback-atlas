"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { backend } from "@/lib/backend/browser";
import { COPY } from "@/content/en";
import { useWorkspace } from "./WorkspaceContext";

const TABS = [
  { path: "", label: "Overview" },
  { path: "/contributions", label: "Contributions" },
  { path: "/import", label: "Import" },
  { path: "/yearbook", label: "Yearbook" },
  { path: "/settings", label: "Profile & privacy" },
] as const;

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const { basePath, store, profile } = useWorkspace();
  const pathname = usePathname();
  const router = useRouter();
  const isActive = (path: string) => (path === "" ? pathname === basePath : pathname.startsWith(`${basePath}${path}`));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {store.kind === "sandbox" ? (
        <div
          role="note"
          className="border-accent/30 bg-accent-soft text-accent-strong mb-6 flex flex-col gap-3 rounded-2xl border px-4 py-3 text-sm sm:flex-row sm:items-center"
        >
          <span className="flex-1">{COPY.sandboxBanner}</span>
          <Link
            href="/sign-up?from=try"
            className="bg-accent hover:bg-accent-strong self-start rounded-lg px-3 py-2 font-semibold text-white sm:self-auto"
          >
            Sign up to keep it
          </Link>
        </div>
      ) : null}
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
