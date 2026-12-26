"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { COPY } from "@/content/en";
import { rememberMe } from "@/lib/auth/me";
import { backend } from "@/lib/backend/browser";
import { catalogToMarkdown } from "@/lib/export/markdown";
import type { Profile } from "@/lib/domain/types";
import { AccountStore } from "@/lib/store/accountStore";
import { Button, Dialog, Field, Notice, Skeleton, inputClass } from "../ui";
import { useWorkspace } from "./WorkspaceContext";

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Message = { tone: "success" | "error"; text: string } | null;

function PreferenceToggle({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        aria-describedby={`${id}-hint`}
        className="mt-1 h-5 w-5 cursor-pointer"
      />
      <div>
        <label htmlFor={id} className="cursor-pointer text-sm font-semibold">
          {label}
        </label>
        <p id={`${id}-hint`} className="text-muted text-sm">
          {hint}
        </p>
      </div>
    </div>
  );
}

/** Privacy & account: where you can be found, your data, and leaving. Your profile and public pages live in My page. */
export function SettingsPanel() {
  const { profile, loading } = useWorkspace();
  const [message, setMessage] = useState<Message>(null);
  if (loading) return <Skeleton />;
  if (!profile) return <Notice tone="error">{COPY.genericError}</Notice>;
  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl font-semibold">Privacy &amp; account</h1>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <PrivacyForm key={`${profile.isPublished}`} profile={profile} setMessage={setMessage} />
    </div>
  );
}

function PrivacyForm({ profile, setMessage }: { profile: Profile; setMessage: (m: Message) => void }) {
  const { store, contributions, reload, setProfile } = useWorkspace();
  const router = useRouter();
  const account = store as AccountStore;
  // Shown at once; saved in the background and restored if saving fails.
  const [prefs, setPrefs] = useState({ discoverable: profile.discoverable, allowIndexing: profile.allowIndexing });
  const [deleteText, setDeleteText] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    try {
      await action();
      await reload();
      setMessage({ tone: "success", text: success });
    } catch (e) {
      setMessage({ tone: "error", text: (e as Error).message || COPY.genericError });
    } finally {
      setBusy(false);
    }
  }

  async function savePrefs(next: typeof prefs, success: string) {
    const previous = prefs;
    setPrefs(next);
    try {
      await store.saveProfile({ ...profile, ...next });
      setProfile({ ...profile, ...next });
      setMessage({ tone: "success", text: success });
    } catch (e) {
      setPrefs(previous);
      setMessage({ tone: "error", text: (e as Error).message || COPY.genericError });
    }
  }

  async function deleteAccount() {
    setDeleting(true);
    setDeleteError(null);
    try {
      const response = await fetch("/api/account", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: "DELETE" }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? COPY.genericError);
      await backend()
        .auth.signOut()
        .catch(() => undefined);
      rememberMe(null);
      router.push("/?deleted=1");
    } catch (e) {
      console.error("account deletion failed", e);
      setDeleteError((e as Error).message || COPY.genericError);
      setDeleting(false);
    }
  }

  return (
    <>
      <section className="border-line bg-card space-y-4 rounded-2xl border p-5" aria-labelledby="findable">
        <h2 id="findable" className="font-serif text-2xl font-semibold">
          Who can see you
        </h2>
        {profile.isPublished ? (
          <>
            <p className="text-sm">
              Your profile is public at{" "}
              <Link href={`/u/${profile.slug}`} className="font-semibold underline">
                /u/{profile.slug}
              </Link>
              .
            </p>
            <PreferenceToggle
              id="p-discoverable"
              checked={prefs.discoverable}
              disabled={busy}
              label="Show me in Discover"
              hint="Your profile and public contributions appear in the Discover directory and map."
              onChange={(discoverable) =>
                void savePrefs({ ...prefs, discoverable }, discoverable ? "You're in Discover." : "Removed from Discover.")
              }
            />
            <PreferenceToggle
              id="p-indexing"
              checked={prefs.allowIndexing}
              disabled={busy}
              label="Allow search engines"
              hint="Search engines may index your public page and its years. Off means we ask them not to."
              onChange={(allowIndexing) =>
                void savePrefs(
                  { ...prefs, allowIndexing },
                  allowIndexing ? "Search engines may index your profile." : "We'll ask search engines not to index your profile.",
                )
              }
            />
            <Button
              disabled={busy}
              onClick={() => void run(() => account.setPublished(false), "Unpublished. Your page and its years are private again.")}
            >
              Unpublish my profile
            </Button>
          </>
        ) : (
          <p className="text-sm">
            Your profile is private: only you can see it.{" "}
            <Link href="/dashboard/page" className="text-accent-strong font-semibold underline">
              Publish it from My page
            </Link>
            .
          </p>
        )}
      </section>

      <section className="border-line bg-card space-y-3 rounded-2xl border p-5" aria-labelledby="export">
        <h2 id="export" className="font-serif text-2xl font-semibold">
          Export your data
        </h2>
        <p className="text-muted text-sm">Everything you saved, in a file you keep.</p>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busy}
            onClick={() =>
              void run(
                async () =>
                  download(`giveback-${profile.slug}.json`, "application/json", JSON.stringify(await account.exportAll(), null, 2)),
                "Downloaded.",
              )
            }
          >
            Download everything (JSON)
          </Button>
          <Button onClick={() => download(`giveback-${profile.slug}.md`, "text/markdown", catalogToMarkdown(profile, contributions))}>
            Public catalog (Markdown)
          </Button>
        </div>
      </section>

      <section className="border-danger/30 bg-danger-soft/40 space-y-3 rounded-2xl border p-5" aria-labelledby="danger">
        <h2 id="danger" className="text-danger font-serif text-2xl font-semibold">
          Delete my account
        </h2>
        <p className="text-sm">
          This deletes your profile, contributions, imports, yearbook customizations and your account. It can&apos;t be undone. Export first
          if you want a copy.
        </p>
        <Field label="Type DELETE to confirm" htmlFor="p-delete">
          <input
            id="p-delete"
            value={deleteText}
            onChange={(e) => setDeleteText(e.target.value)}
            className={`${inputClass} max-w-xs`}
            autoComplete="off"
          />
        </Field>
        <Button variant="danger" disabled={deleteText !== "DELETE" || busy} onClick={() => setConfirming(true)}>
          Delete everything
        </Button>
      </section>

      {confirming ? (
        <Dialog
          title="Delete your account?"
          locked={deleting}
          onClose={() => {
            setConfirming(false);
            setDeleteError(null);
          }}
        >
          <div className="space-y-3 text-sm">
            <p>This permanently deletes:</p>
            <ul className="list-inside list-disc space-y-1">
              <li>your profile, photo and public page</li>
              <li>all your contributions and imported candidates</li>
              <li>your year customizations</li>
              <li>your sign-in account</li>
            </ul>
            <p className="font-semibold">This can&apos;t be undone. Export your data first if you want a copy.</p>
            {deleteError ? <Notice tone="error">{deleteError}</Notice> : null}
            <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
              <Button variant="danger" className="min-h-12 sm:flex-1" disabled={deleting} onClick={() => void deleteAccount()}>
                {deleting ? "Deleting…" : "Yes, delete everything"}
              </Button>
              <Button
                className="min-h-12 sm:flex-1"
                disabled={deleting}
                onClick={() => {
                  setConfirming(false);
                  setDeleteError(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
