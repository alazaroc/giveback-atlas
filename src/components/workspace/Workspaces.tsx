"use client";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { backend, getSessionUser, isBackendConfigured } from "@/lib/backend/browser";
import { track } from "@/lib/analytics/client";
import { normalizeSlug, slugError } from "@/lib/domain/slug";
import type { Profile } from "@/lib/domain/types";
import { AccountStore } from "@/lib/store/accountStore";
import { SandboxStore } from "@/lib/store/sandboxStore";
import { useIsClient } from "@/lib/useIsClient";
import { Button, Field, Notice, Skeleton, inputClass } from "../ui";
import { WorkspaceProvider, useWorkspace } from "./WorkspaceContext";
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

/** Name suggested from the trial, so signing up doesn't ask for it twice. */
function trialName(): string {
  try {
    return new SandboxStore(window.localStorage).snapshot().profile?.displayName ?? "";
  } catch {
    return "";
  }
}

/** True when the visitor built something in the trial and already saw their profile preview there. */
function trialHasContributions(): boolean {
  try {
    return new SandboxStore(window.localStorage).snapshot().contributions.length > 0;
  } catch {
    return false;
  }
}

function AccountGate({ children }: { children: React.ReactNode }) {
  const [fromTrial] = useState(trialHasContributions);
  const { profile, loading, error, store, reload } = useWorkspace();
  const [name, setName] = useState(trialName);
  const [slug, setSlug] = useState("");
  const [touched, setTouched] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (loading) return <Skeleton />;
  if (error) return <Notice tone="error">{error}</Notice>;
  if (profile) return <>{children}</>;
  const effectiveSlug = touched ? slug : normalizeSlug(name);
  return (
    <form
      className="border-line bg-card mx-auto max-w-md space-y-4 rounded-2xl border p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        const publish = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "publish";
        const err = slugError(effectiveSlug) ?? (name.trim() ? null : "Add your name.");
        setProblem(err);
        if (err) return;
        try {
          const account = store as AccountStore;
          await account.createProfile({ slug: effectiveSlug, displayName: name.trim() });
          if (publish) {
            await account.setPublished(true, { discoverable: true, allowIndexing: true });
            track("profile_published", "onboarding");
          }
          await reload();
        } catch (e) {
          setProblem(
            (e as Error & { code?: string }).code === "WRITE_CONFLICT" ? "That address is taken. Try another one." : (e as Error).message,
          );
        }
      }}
    >
      <h2 className="font-serif text-2xl font-semibold">Create your Giveback Profile</h2>
      <p className="text-muted text-sm">
        A public page with the contributions you approve, so others can find them, read them and reuse them.
      </p>
      <Field label="Your name" htmlFor="onb-name">
        <input id="onb-name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} autoFocus />
      </Field>
      <Field label="Profile address" htmlFor="onb-slug" hint={`Your public link will end in /u/${effectiveSlug || "your-name"}`}>
        <input
          id="onb-slug"
          value={effectiveSlug}
          onChange={(e) => {
            setTouched(true);
            setSlug(e.target.value.toLowerCase());
          }}
          className={inputClass}
        />
      </Field>
      {fromTrial ? (
        <ul className="text-muted list-inside list-disc space-y-1 text-sm">
          <li>Anyone with the link sees your name and the contributions you approved, with their links. Nothing else.</li>
          <li>You appear in Discover and search engines can find you. You can turn both off.</li>
          <li>You can unpublish or delete everything at any time.</li>
        </ul>
      ) : (
        <p className="text-muted text-sm">It stays private while you add contributions. You&apos;ll see a preview before you publish.</p>
      )}
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <div className="flex flex-col gap-2">
        {fromTrial ? (
          <>
            <Button type="submit" variant="primary" name="mode" value="publish">
              Create and publish my profile
            </Button>
            <Button type="submit" variant="ghost" name="mode" value="private">
              Keep it private for now
            </Button>
          </>
        ) : (
          <Button type="submit" variant="primary" name="mode" value="private">
            Create my profile
          </Button>
        )}
      </div>
    </form>
  );
}

export function SandboxWorkspace({ children }: { children: React.ReactNode }) {
  const isClient = useIsClient();
  const store = useMemo(() => (isClient ? new SandboxStore(window.localStorage) : null), [isClient]);
  if (!store)
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <Skeleton />
      </div>
    );
  return (
    <WorkspaceProvider store={store} basePath="/try">
      <WorkspaceShell>
        <SandboxGate>{children}</SandboxGate>
      </WorkspaceShell>
    </WorkspaceProvider>
  );
}

export function AccountWorkspace({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [userId, setUserId] = useState<string | null>(null);
  const [sessionFailed, setFailed] = useState(false);
  const failed = sessionFailed || !isBackendConfigured();

  useEffect(() => {
    if (!isBackendConfigured()) return;
    getSessionUser()
      .then((user) => {
        if (!user) return router.replace(`/sign-in?next=${encodeURIComponent(pathname + window.location.search)}`);
        if (new URLSearchParams(window.location.search).get("signup") === "google") track("signup_completed", "google");
        setUserId(user.id);
      })
      .catch(() => setFailed(true));
  }, [router, pathname]);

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
        <AccountGate>{children}</AccountGate>
      </WorkspaceShell>
    </WorkspaceProvider>
  );
}
