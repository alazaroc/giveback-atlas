"use client";
import { ProfilePreview } from "../ProfilePreview";
import { track } from "@/lib/analytics/client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CATEGORY_LABELS, COPY } from "@/content/en";
import { backend } from "@/lib/backend/browser";
import { slugError } from "@/lib/domain/slug";
import { isPublicContribution, visibleCounts } from "@/lib/domain/publication";
import { CATEGORIES, LIMITS, type Profile } from "@/lib/domain/types";
import { catalogToMarkdown } from "@/lib/export/markdown";
import { COUNTRY_CODES, COUNTRY_NAMES } from "@/lib/geo/countries.generated";
import { AccountStore } from "@/lib/store/accountStore";
import { Button, Counter, Field, Notice, Skeleton, inputClass } from "../ui";
import { AvatarEditor } from "./AvatarEditor";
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

export function SettingsPanel() {
  const { profile, loading } = useWorkspace();
  const [message, setMessage] = useState<Message>(null);
  if (loading) return <Skeleton />;
  if (!profile) return <Notice tone="error">{COPY.genericError}</Notice>;
  // Remount the form when the saved profile changes, so it always starts from the stored values.
  // The message lives here so it survives that remount.
  return (
    <div className="space-y-8">
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <SettingsForm key={JSON.stringify(profile)} profile={profile} setMessage={setMessage} />
    </div>
  );
}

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
        className="mt-1 h-4 w-4"
      />
      <div>
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        <p id={`${id}-hint`} className="text-muted text-sm">
          {hint}
        </p>
      </div>
    </div>
  );
}

function SettingsForm({ profile, setMessage }: { profile: Profile; setMessage: (m: Message) => void }) {
  const { store, contributions, reload, setProfile } = useWorkspace();
  const router = useRouter();
  const [form, setForm] = useState<Profile>(profile);
  const [badgeText, setBadgeText] = useState(profile.badges.join(", "));
  const [consent, setConsent] = useState(false);
  // Offered pre-selected when publishing, because the point of publishing is to be found and shared.
  const [shareOnPublish, setShareOnPublish] = useState({ discoverable: true, allowIndexing: true });
  // Shown at once; saved in the background and restored if saving fails.
  const [prefs, setPrefs] = useState({ discoverable: profile.discoverable, allowIndexing: profile.allowIndexing });
  const [deleteText, setDeleteText] = useState("");
  const [busy, setBusy] = useState(false);

  const account = store instanceof AccountStore ? store : null;
  const publicItems = contributions.filter(isPublicContribution);
  const counts = visibleCounts(contributions, Object.fromEntries(CATEGORIES.map((c) => [c, true])));
  const slugProblem = account ? slugError(form.slug) : null;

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

  async function saveProfile() {
    const badges = badgeText
      .split(",")
      .map((b) => b.trim())
      .filter(Boolean)
      .slice(0, LIMITS.badges);
    const next = { ...form, badges, displayName: form.displayName.trim() };
    if (!next.displayName) throw new Error("Add your name.");
    if (slugProblem) throw new Error(slugProblem);
    if (next.bio.length > LIMITS.bio) throw new Error(`Keep your bio under ${LIMITS.bio} characters.`);
    await store.saveProfile(next);
    setProfile(next);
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
    const response = await fetch("/api/account", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirm: deleteText }),
    });
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    if (!response.ok) throw new Error(body.error ?? COPY.genericError);
    await backend()
      .auth.signOut()
      .catch(() => undefined);
    router.push("/?deleted=1");
  }

  return (
    <div className="space-y-8">
      <section className="border-line bg-card space-y-4 rounded-2xl border p-5" aria-labelledby="about-you">
        <h2 id="about-you" className="font-serif text-2xl font-semibold">
          About you
        </h2>
        {account ? (
          <AvatarEditor
            name={form.displayName}
            slug={profile.slug}
            version={profile.avatarVersion}
            onChange={(avatarVersion) => setProfile({ ...profile, avatarVersion })}
            setMessage={setMessage}
          />
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="p-name">
            <input
              id="p-name"
              value={form.displayName}
              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
              maxLength={LIMITS.displayName}
              className={inputClass}
            />
          </Field>
          {account ? (
            <Field label="Profile address" htmlFor="p-slug" hint={`giveback…/u/${form.slug}`} error={slugProblem ?? undefined}>
              <input
                id="p-slug"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })}
                className={inputClass}
              />
            </Field>
          ) : null}
        </div>
        <Field label="Short bio" htmlFor="p-bio" hint="What you work on and which communities you're part of.">
          <textarea
            id="p-bio"
            rows={3}
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            className={inputClass}
          />
          <Counter value={form.bio} max={LIMITS.bio} />
        </Field>
        <Field
          label="Affiliations (optional)"
          htmlFor="p-badges"
          hint="Comma-separated, e.g. community programs you belong to. Shown as labels, never counted as contributions."
        >
          <input id="p-badges" value={badgeText} onChange={(e) => setBadgeText(e.target.value)} className={inputClass} />
        </Field>
        {account ? (
          <Field
            label="Country (optional)"
            htmlFor="p-country"
            hint="Shown on the Discover map when your profile is published. Leave it empty to stay off the map."
          >
            <select
              id="p-country"
              value={form.country ?? ""}
              onChange={(e) => setForm({ ...form, country: e.target.value || null })}
              className={inputClass}
            >
              <option value="">Prefer not to say</option>
              {COUNTRY_CODES.map((code) => (
                <option key={code} value={code}>
                  {COUNTRY_NAMES[code]}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
        <fieldset>
          <legend className="text-sm font-semibold">Numbers on your profile (optional)</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {CATEGORIES.filter((c) => (counts[c] ?? 0) > 0).map((c) => (
              <label key={c} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!form.countVisibility[c]}
                  onChange={(e) => setForm({ ...form, countVisibility: { ...form.countVisibility, [c]: e.target.checked } })}
                />
                Show the count of {CATEGORY_LABELS[c].toLowerCase()}
              </label>
            ))}
          </div>
        </fieldset>
        <Button variant="primary" disabled={busy} onClick={() => void run(saveProfile, "Profile saved.")}>
          Save
        </Button>
      </section>

      {account ? (
        <>
          <section className="border-line bg-card space-y-4 rounded-2xl border p-5" aria-labelledby="publish">
            <h2 id="publish" className="font-serif text-2xl font-semibold">
              Publishing
            </h2>
            {profile?.isPublished ? (
              <>
                <Notice tone="success">
                  Your profile is public at{" "}
                  <Link href={`/u/${profile.slug}`} className="font-semibold underline">
                    /u/{profile.slug}
                  </Link>
                  .
                </Notice>
                <Button
                  disabled={busy}
                  onClick={() => void run(() => account.setPublished(false), "Unpublished. Your profile and yearbooks are private again.")}
                >
                  Unpublish my profile
                </Button>
              </>
            ) : (
              <>
                <details className="text-sm">
                  <summary className="text-accent-strong cursor-pointer font-semibold">See how your profile will look</summary>
                  <div className="mt-3">
                    <ProfilePreview profile={profile} contributions={contributions} />
                  </div>
                </details>
                <p className="text-sm">When you publish, anyone with the link can see:</p>
                <ul className="text-ink/85 list-inside list-disc text-sm">
                  <li>your name, bio, affiliations and, if you chose one, your country on the Discover map;</li>
                  <li>{publicItems.length} approved, visible contributions with their links (drafts and hidden items stay private);</li>
                  <li>yearbooks you publish, and only the numbers you chose to show.</li>
                </ul>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />I want to
                  publish this information, and I can unpublish or delete it at any time.
                </label>
                {consent ? (
                  <div className="border-line ml-6 space-y-3 border-l-2 pl-4">
                    <PreferenceToggle
                      id="publish-discoverable"
                      checked={shareOnPublish.discoverable}
                      disabled={busy}
                      label="Also list me in Discover"
                      hint="Others can find you by searching and on the map. You can turn this off at any time."
                      onChange={(discoverable) => setShareOnPublish({ ...shareOnPublish, discoverable })}
                    />
                    <PreferenceToggle
                      id="publish-indexing"
                      checked={shareOnPublish.allowIndexing}
                      disabled={busy}
                      label="Also allow search engines"
                      hint="Google and others may show your profile in results. You can turn this off at any time."
                      onChange={(allowIndexing) => setShareOnPublish({ ...shareOnPublish, allowIndexing })}
                    />
                  </div>
                ) : null}
                <Button
                  variant="primary"
                  disabled={!consent || busy}
                  onClick={() =>
                    void run(async () => {
                      await account.setPublished(true, shareOnPublish);
                      setPrefs(shareOnPublish);
                      track("profile_published");
                    }, "Published. Share your profile link!")
                  }
                >
                  Publish my profile
                </Button>
              </>
            )}
          </section>

          {profile?.isPublished ? (
            <section className="border-line bg-card space-y-4 rounded-2xl border p-5" aria-labelledby="findable">
              <h2 id="findable" className="font-serif text-2xl font-semibold">
                Where people can find you
              </h2>
              <p className="text-muted text-sm">
                Publishing makes your profile reachable by its link. These two choices are separate from publishing, and you can change them
                at any time.
              </p>
              <PreferenceToggle
                id="p-discoverable"
                checked={prefs.discoverable}
                disabled={busy}
                label="Show me in Discover"
                hint="Your profile and public contributions appear in the Discover directory and map, next to other people's."
                onChange={(discoverable) =>
                  void savePrefs({ ...prefs, discoverable }, discoverable ? "You're in Discover." : "Removed from Discover.")
                }
              />
              <PreferenceToggle
                id="p-indexing"
                checked={prefs.allowIndexing}
                disabled={busy}
                label="Allow search engines"
                hint="Search engines may index your public profile and yearbooks. Off means we ask them not to."
                onChange={(allowIndexing) =>
                  void savePrefs(
                    { ...prefs, allowIndexing },
                    allowIndexing ? "Search engines may index your profile." : "We'll ask search engines not to index your profile.",
                  )
                }
              />
            </section>
          ) : null}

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
                      download(`giveback-${form.slug}.json`, "application/json", JSON.stringify(await account.exportAll(), null, 2)),
                    "Downloaded.",
                  )
                }
              >
                Download everything (JSON)
              </Button>
              <Button onClick={() => download(`giveback-${form.slug}.md`, "text/markdown", catalogToMarkdown(form, contributions))}>
                Public catalog (Markdown)
              </Button>
            </div>
          </section>

          <section className="border-danger/30 bg-danger-soft/40 space-y-3 rounded-2xl border p-5" aria-labelledby="danger">
            <h2 id="danger" className="text-danger font-serif text-2xl font-semibold">
              Delete my account
            </h2>
            <p className="text-sm">
              This deletes your profile, contributions, imports, yearbooks and your account. It can&apos;t be undone. Export first if you
              want a copy.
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
            <Button variant="danger" disabled={deleteText !== "DELETE" || busy} onClick={() => void run(deleteAccount, "Account deleted.")}>
              Delete everything
            </Button>
          </section>
        </>
      ) : (
        <section className="border-line bg-paper-2 rounded-2xl border p-5">
          <h2 className="font-serif text-2xl font-semibold">This trial lives in your browser</h2>
          <p className="mt-2 text-sm">
            Nothing is sent to our database. Sign up to publish a profile; your trial catalog comes with you as drafts.
          </p>
          <div className="mt-3 flex gap-2">
            <Link href="/sign-up?from=try" className="bg-accent rounded-lg px-4 py-2 text-sm font-semibold text-white">
              Sign up
            </Link>
            <Button
              variant="ghost"
              onClick={() => {
                if (window.confirm("Clear everything you added in this trial?")) {
                  window.localStorage.removeItem("giveback-sandbox-v1");
                  window.location.reload();
                }
              }}
            >
              Clear the trial
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
