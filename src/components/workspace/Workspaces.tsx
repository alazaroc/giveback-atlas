"use client";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { backend, getSessionUser, isBackendConfigured } from "@/lib/backend/browser";
import { track } from "@/lib/analytics/client";
import { rememberMe } from "@/lib/auth/me";
import type { Profile } from "@/lib/domain/types";
import { AccountStore } from "@/lib/store/accountStore";
import { SandboxStore } from "@/lib/store/sandboxStore";
import { useIsClient } from "@/lib/useIsClient";
import { Notice, Skeleton } from "../ui";
import { WorkspaceProvider, useWorkspace } from "./WorkspaceContext";
import { ProfileSetup } from "./ProfileSetup";
import { WorkspaceShell } from "./WorkspaceShell";

const TRIAL_PROFILE: Profile = {
  slug: "you",
  displayName: "",
  bio: "",
  badges: [],
  isPublished: false,
  countVisibility: {},
  country: null,
  discoverable: false,
  avatarVersion: 0,
  allowIndexing: false,
  githubLogin: null,
  linkedinHandle: null,
};

/** The trial starts straight away: no name gate. The name can be added later in Profile & privacy. */
function SandboxGate({ children }: { children: React.ReactNode }) {
  const { profile, loading, store, setProfile } = useWorkspace();
  useEffect(() => {
    if (loading || profile) return;
    void store.saveProfile(TRIAL_PROFILE).then(() => {
      setProfile(TRIAL_PROFILE);
      track("trial_started");
    });
  }, [loading, profile, store, setProfile]);
  if (loading || !profile) return <Skeleton />;
  return <>{children}</>;
}

function AccountGate({ suggestedName, children }: { suggestedName: string; children: React.ReactNode }) {
  const { profile, loading, error } = useWorkspace();
  if (loading) return <Skeleton />;
  if (error) return <Notice tone="error">{error}</Notice>;
  if (profile) return <>{children}</>;
  return <ProfileSetup suggestedName={suggestedName} />;
}

/** The trial. Someone who is already signed in has no use for it: their place is the workspace. */
export function SandboxWorkspace({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const isClient = useIsClient();
  const [checked, setChecked] = useState(!isBackendConfigured());
  const store = useMemo(() => (isClient ? new SandboxStore(window.localStorage) : null), [isClient]);

  useEffect(() => {
    if (!isBackendConfigured()) return;
    getSessionUser()
      .then((user) => (user ? router.replace("/dashboard") : setChecked(true)))
      .catch(() => setChecked(true));
  }, [router]);

  if (!store || !checked)
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <Skeleton />
      </div>
    );
  return (
    <WorkspaceProvider store={store} basePath="/try">
      <SandboxGate>{children}</SandboxGate>
    </WorkspaceProvider>
  );
}

export function AccountWorkspace({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<{ id: string; name: string } | null>(null);
  const [sessionFailed, setFailed] = useState(false);
  const failed = sessionFailed || !isBackendConfigured();

  useEffect(() => {
    if (!isBackendConfigured()) return;
    getSessionUser()
      .then((user) => {
        if (!user) {
          rememberMe(null);
          return router.replace(`/sign-in?next=${encodeURIComponent(pathname + window.location.search)}`);
        }
        if (new URLSearchParams(window.location.search).get("signup") === "google") track("signup_completed", "google");
        setUser({ id: user.id, name: user.name ?? "" });
      })
      .catch(() => setFailed(true));
  }, [router, pathname]);

  const userId = user?.id;
  const store = useMemo(() => (userId ? new AccountStore(backend(), userId) : null), [userId]);
  if (failed) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <Notice tone="error">
          We couldn&apos;t reach your account right now. Please try again in a few minutes, or use the trial in the meantime.
        </Notice>
      </div>
    );
  }
  if (!store)
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <Skeleton />
      </div>
    );
  return (
    <WorkspaceProvider store={store} basePath="/dashboard">
      <WorkspaceShell>
        <AccountGate suggestedName={user?.name ?? ""}>{children}</AccountGate>
      </WorkspaceShell>
    </WorkspaceProvider>
  );
}
