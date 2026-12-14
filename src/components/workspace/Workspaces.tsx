"use client";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { backend, getSessionUser, isBackendConfigured } from "@/lib/backend/browser";
import { normalizeSlug, slugError } from "@/lib/domain/slug";
import { AccountStore } from "@/lib/store/accountStore";
import { SandboxStore } from "@/lib/store/sandboxStore";
import { useIsClient } from "@/lib/useIsClient";
import { Button, Field, Notice, Skeleton, inputClass } from "../ui";
import { WorkspaceProvider, useWorkspace } from "./WorkspaceContext";
import { WorkspaceShell } from "./WorkspaceShell";

function SandboxGate({ children }: { children: React.ReactNode }) {
  const { profile, loading, store, setProfile } = useWorkspace();
  const [name, setName] = useState("");
  if (loading) return <Skeleton />;
  if (profile) return <>{children}</>;
  return (
    <form
      className="border-line bg-card mx-auto max-w-md space-y-4 rounded-2xl border p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        const p = {
          slug: normalizeSlug(name) || "you",
          displayName: name.trim() || "You",
          bio: "",
          badges: [],
          isPublished: false,
          countVisibility: {},
          country: null,
        };
        await store.saveProfile(p);
        setProfile(p);
      }}
    >
      <h2 className="font-serif text-2xl font-semibold">Let&apos;s start</h2>
      <p className="text-muted text-sm">No account, no email. Everything stays in this browser.</p>
      <Field label="What should we call you?" htmlFor="sandbox-name">
        <input
          id="sandbox-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={inputClass}
          placeholder="Your name"
          autoFocus
        />
      </Field>
      <Button type="submit" variant="primary">
        Start my catalog
      </Button>
    </form>
  );
}

function AccountGate({ children }: { children: React.ReactNode }) {
  const { profile, loading, error, store, reload } = useWorkspace();
  const [name, setName] = useState("");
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
        const err = slugError(effectiveSlug) ?? (name.trim() ? null : "Add your name.");
        setProblem(err);
        if (err) return;
        try {
          await (store as AccountStore).createProfile({ slug: effectiveSlug, displayName: name.trim() });
          await reload();
        } catch (e) {
          setProblem(
            (e as Error & { code?: string }).code === "WRITE_CONFLICT" ? "That address is taken. Try another one." : (e as Error).message,
          );
        }
      }}
    >
      <h2 className="font-serif text-2xl font-semibold">Create your Giveback Profile</h2>
      <p className="text-muted text-sm">It stays private until you choose to publish it.</p>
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
      {problem ? <Notice tone="error">{problem}</Notice> : null}
      <Button type="submit" variant="primary">
        Create my private profile
      </Button>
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
      .then((user) => (user ? setUserId(user.id) : router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`)))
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
