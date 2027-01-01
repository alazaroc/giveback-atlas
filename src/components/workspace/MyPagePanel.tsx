"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CATEGORY_LABELS, COPY } from "@/content/en";
import { track } from "@/lib/analytics/client";
import { rememberMe } from "@/lib/auth/me";
import { reviewable } from "@/lib/dedupe/duplicates";
import { parseCommunities } from "@/lib/domain/profileCompleteness";
import { slugError } from "@/lib/domain/slug";
import { parseGithub, parseLinkedin } from "@/lib/domain/socialLinks";
import { isPublicContribution, publicYears, visibleCounts } from "@/lib/domain/publication";
import { CATEGORIES, LIMITS, type Profile } from "@/lib/domain/types";
import { COUNTRY_CODES, COUNTRY_NAMES } from "@/lib/geo/countries.generated";
import { AccountStore } from "@/lib/store/accountStore";
import { ProfilePreview } from "../ProfilePreview";
import { Button, Counter, Dialog, Field, Notice, Skeleton, inputClass } from "../ui";
import { AvatarEditor } from "./AvatarEditor";
import { ProfileCompleteness } from "./ProfileCompleteness";
import { useWorkspace } from "./WorkspaceContext";
import { YearPanel } from "./YearPanel";

type Message = { tone: "success" | "error"; text: string } | null;

const card = "border-line bg-card rounded-2xl border p-5";

export function PendingBanner() {
  const { store, basePath, contributions } = useWorkspace();
  const [pending, setPending] = useState(0);
  useEffect(() => {
    let cancelled = false;
    store
      .listCandidates()
      .then((c) => !cancelled && setPending(reviewable(c, contributions).length))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [store, contributions]);
  if (pending === 0) return null;
  return (
    <Link
      href={`${basePath}/import?step=review`}
      className="border-accent/30 bg-accent-soft text-accent-strong flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 font-semibold"
    >
      <span>
        {pending} found {pending === 1 ? "contribution is" : "contributions are"} waiting for you
      </span>
      <span aria-hidden>→</span>
    </Link>
  );
}

/** One line that says who can see your page, and the one action that changes it. */
function PublishCard({ setMessage }: { setMessage: (m: Message) => void }) {
  const { store, profile, contributions, reload } = useWorkspace();
  const [asking, setAsking] = useState(false);
  const [share, setShare] = useState({ discoverable: true, allowIndexing: true });
  const [busy, setBusy] = useState(false);
  if (!profile) return null;
  const account = store as AccountStore;
  const count = contributions.filter(isPublicContribution).length;
  const hidden = contributions.filter((c) => c.visibility === "hidden").length;
  const drafts = contributions.filter((c) => c.visibility !== "hidden" && c.editorialStatus !== "approved").length;

  async function publish() {
    setBusy(true);
    try {
      await account.setPublished(true, share);
      track("profile_published");
      await reload();
      setAsking(false);
      setMessage({ tone: "success", text: "Published. Share your link!" });
    } catch (e) {
      setMessage({ tone: "error", text: (e as Error).message || COPY.genericError });
    } finally {
      setBusy(false);
    }
  }

  async function unpublish() {
    setBusy(true);
    try {
      await account.setPublished(false);
      await reload();
      setMessage({ tone: "success", text: "Unpublished. Your page is private again." });
    } catch (e) {
      setMessage({ tone: "error", text: (e as Error).message || COPY.genericError });
    } finally {
      setBusy(false);
    }
  }

  if (profile.isPublished) {
    return (
      <section className={`${card} flex flex-wrap items-center gap-3`} aria-label="Who can see your page">
        <span className="bg-sage h-2.5 w-2.5 rounded-full" aria-hidden />
        <p className="min-w-0 flex-1 text-sm">
          Your page: <span className="font-semibold">Published</span> ·{" "}
          <Link href={`/u/${profile.slug}`} className="text-accent-strong font-semibold break-all underline">
            /u/{profile.slug}
          </Link>
        </p>
        <Button variant="secondary" disabled={busy} onClick={() => void unpublish()}>
          {busy ? "Unpublishing…" : "Unpublish"}
        </Button>
        <p className="text-muted w-full text-sm" data-testid="visibility-summary">
          {count} public {count === 1 ? "contribution" : "contributions"}
          {drafts > 0 ? ` · ${drafts} in drafts, not shown` : ""}
          {hidden > 0 ? ` · ${hidden} hidden` : ""}
          {profile.discoverable ? " · Listed in Discover" : " · Not listed in Discover"}
        </p>
      </section>
    );
  }

  return (
    <section className={card} aria-label="Who can see your page">
      <div className="flex flex-wrap items-center gap-3">
        <span className="bg-muted/50 h-2.5 w-2.5 rounded-full" aria-hidden />
        <p className="min-w-0 flex-1 text-sm">
          Your page: <span className="font-semibold">Private</span>. Only you can see it.
        </p>
        {asking ? null : (
          <Button variant="primary" onClick={() => setAsking(true)}>
            Publish
          </Button>
        )}
      </div>
      {asking ? (
        <div className="mt-4 space-y-3 text-sm">
          <p>
            Anyone with the link will see your name, photo, bio, country and {count} {count === 1 ? "contribution" : "contributions"} with
            their links. You can unpublish or delete everything at any time.
          </p>
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5"
              checked={share.discoverable}
              onChange={(e) => setShare({ ...share, discoverable: e.target.checked })}
            />
            <span>List me in Discover, so others can find me on the map and by topic</span>
          </label>
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              className="mt-0.5 h-5 w-5"
              checked={share.allowIndexing}
              onChange={(e) => setShare({ ...share, allowIndexing: e.target.checked })}
            />
            <span>Let search engines show my profile</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={busy} onClick={() => void publish()}>
              {busy ? "Publishing…" : "Publish my page"}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setAsking(false)}>
              Not now
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** Everything that appears at the top of the public page, in one place and in the order people read it. */
function AboutCard({ profile }: { profile: Profile }) {
  const { store, setProfile } = useWorkspace();
  // Feedback stays in this card, next to what it is about (a photo upload, a save).
  const [message, setMessage] = useState<Message>(null);
  const [form, setForm] = useState({ displayName: profile.displayName, bio: profile.bio, country: profile.country, slug: profile.slug });
  const [communities, setCommunities] = useState(profile.badges.join(", "));
  const [linkedin, setLinkedin] = useState(profile.linkedinHandle ?? "");
  const [github, setGithub] = useState(profile.githubLogin ?? "");
  const [busy, setBusy] = useState(false);
  const linkedinParsed = parseLinkedin(linkedin);
  const githubParsed = parseGithub(github);
  const slugProblem = slugError(form.slug);
  const changed =
    form.displayName !== profile.displayName ||
    form.bio !== profile.bio ||
    form.country !== profile.country ||
    form.slug !== profile.slug ||
    communities !== profile.badges.join(", ") ||
    linkedin !== (profile.linkedinHandle ?? "") ||
    github !== (profile.githubLogin ?? "");

  async function save() {
    const next: Profile = {
      ...profile,
      ...form,
      displayName: form.displayName.trim(),
      badges: parseCommunities(communities),
      linkedinHandle: "handle" in linkedinParsed ? linkedinParsed.handle : profile.linkedinHandle,
      githubLogin: "handle" in githubParsed ? githubParsed.handle : profile.githubLogin,
    };
    if ("error" in linkedinParsed) return setMessage({ tone: "error", text: linkedinParsed.error });
    if ("error" in githubParsed) return setMessage({ tone: "error", text: githubParsed.error });
    if (!next.displayName) return setMessage({ tone: "error", text: "Add your name." });
    if (slugProblem) return setMessage({ tone: "error", text: slugProblem });
    if (next.bio.length > LIMITS.bio) return setMessage({ tone: "error", text: `Keep your bio under ${LIMITS.bio} characters.` });
    setBusy(true);
    try {
      await store.saveProfile(next);
      setProfile(next);
      setMessage({ tone: "success", text: "Saved." });
    } catch (e) {
      setMessage({ tone: "error", text: (e as Error).message || COPY.genericError });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${card} space-y-5`} aria-labelledby="about-you">
      <h2 id="about-you" className="font-serif text-2xl font-semibold">
        About you
      </h2>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <AvatarEditor
        name={form.displayName}
        slug={profile.slug}
        version={profile.avatarVersion}
        onChange={(avatarVersion) => {
          setProfile({ ...profile, avatarVersion });
          rememberMe({ name: profile.displayName, slug: profile.slug, avatarVersion, providerImage: null });
        }}
        setMessage={setMessage}
      />
      <Field label="Name" htmlFor="p-name">
        <input
          id="p-name"
          value={form.displayName}
          onChange={(e) => setForm({ ...form, displayName: e.target.value })}
          maxLength={LIMITS.displayName}
          autoComplete="name"
          className={inputClass}
        />
      </Field>
      <div className="bg-accent-soft/50 border-accent/20 space-y-2 rounded-xl border p-4">
        <label htmlFor="p-country" className="block font-semibold">
          Where are you based?
        </label>
        <p className="text-muted text-sm">Your country lights up on the Discover map, so people nearby can find you.</p>
        <select
          id="p-country"
          value={form.country ?? ""}
          onChange={(e) => setForm({ ...form, country: e.target.value || null })}
          className={`${inputClass} cursor-pointer`}
        >
          <option value="">Choose your country</option>
          {COUNTRY_CODES.map((code) => (
            <option key={code} value={code}>
              {COUNTRY_NAMES[code]}
            </option>
          ))}
        </select>
      </div>
      <Field label="Short bio (optional)" htmlFor="p-bio" hint="What you work on and which communities you're part of.">
        <textarea id="p-bio" rows={3} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className={inputClass} />
        <Counter value={form.bio} max={LIMITS.bio} />
      </Field>
      <Field
        label="Communities and programs (optional)"
        htmlFor="p-badges"
        hint="Separated by commas, for example: AWS Community Builders, Python Madrid. Shown as labels, never counted as contributions."
      >
        <input id="p-badges" value={communities} onChange={(e) => setCommunities(e.target.value)} className={inputClass} />
      </Field>
      <Field
        label="LinkedIn (optional)"
        htmlFor="p-linkedin"
        hint="So people who like what you share can connect with you. Paste your profile address."
        error={"error" in linkedinParsed ? linkedinParsed.error : undefined}
      >
        <input
          id="p-linkedin"
          value={linkedin}
          onChange={(e) => setLinkedin(e.target.value)}
          placeholder="linkedin.com/in/your-name"
          autoCapitalize="none"
          spellCheck={false}
          className={inputClass}
        />
      </Field>
      <Field
        label="GitHub (optional)"
        htmlFor="p-github"
        hint="So people can follow your code."
        error={"error" in githubParsed ? githubParsed.error : undefined}
      >
        <input
          id="p-github"
          value={github}
          onChange={(e) => setGithub(e.target.value)}
          placeholder="your-user-name"
          autoCapitalize="none"
          spellCheck={false}
          className={inputClass}
        />
      </Field>
      <Field label="Profile address" htmlFor="p-slug" hint={`Your link ends in /u/${form.slug}`} error={slugProblem ?? undefined}>
        <input
          id="p-slug"
          value={form.slug}
          onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })}
          autoCapitalize="none"
          spellCheck={false}
          className={inputClass}
        />
      </Field>
      <Button variant="primary" disabled={busy || !changed} onClick={() => void save()}>
        {busy ? "Saving…" : changed ? "Save" : "Saved"}
      </Button>
    </section>
  );
}

/** The main page as visitors see it, with the only choice that belongs to it: which numbers to show (off by default). */
function MainPagePreview({ profile }: { profile: Profile }) {
  const { store, contributions, setProfile } = useWorkspace();
  const counts = visibleCounts(contributions, Object.fromEntries(CATEGORIES.map((c) => [c, true])));
  const shown = profile.countVisibility;
  return (
    <div className="space-y-4">
      <p className="text-muted text-sm">
        {profile.isPublished ? "This is what visitors see." : "This is what visitors will see once you publish it."}
      </p>
      {CATEGORIES.some((c) => (counts[c] ?? 0) > 0) ? (
        <fieldset className={card}>
          <legend className="sr-only">Numbers</legend>
          <p className="text-sm font-semibold">Numbers (optional, off by default)</p>
          <div className="mt-2 grid gap-1 sm:grid-cols-2">
            {CATEGORIES.filter((c) => (counts[c] ?? 0) > 0).map((c) => (
              <label key={c} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={!!shown[c]}
                  onChange={(e) => {
                    const next = { ...profile, countVisibility: { ...shown, [c]: e.target.checked } };
                    setProfile(next);
                    void store.saveProfile(next).catch(() => setProfile(profile));
                  }}
                />
                Show “{counts[c]} {CATEGORY_LABELS[c].toLowerCase()}”
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <ProfilePreview profile={profile} contributions={contributions} countVisibility={shown} />
    </div>
  );
}

/** My page: who can see it, who you are, and one preview per view (all years, or a single year to customize). */
export function MyPagePanel() {
  const { profile, contributions, loading } = useWorkspace();
  const [message, setMessage] = useState<Message>(null);
  // Rendered only after the workspace loaded in the browser, so the address is available (?edit=1 from "Finish it").
  const [editing, setEditing] = useState(() => new URLSearchParams(window.location.search).get("edit") === "1");
  const [year, setYear] = useState<number | null>(null);
  const years = useMemo(() => publicYears(contributions), [contributions]);
  const closeEditor = useCallback(() => setEditing(false), []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  if (loading) return <Skeleton />;
  if (!profile) return <Notice tone="error">{COPY.genericError}</Notice>;
  const selected = year !== null && years.includes(year) ? year : null;
  const chip = (active: boolean) =>
    `flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold ${active ? "border-ink bg-ink text-paper" : "border-line bg-card hover:border-ink"}`;

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-3xl font-semibold">My page</h1>
      <p className="text-muted -mt-3 text-sm">{COPY.myPageIntro}</p>
      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      <PublishCard setMessage={setMessage} />
      <ProfileCompleteness />
      <div>
        <Button onClick={() => setEditing(true)}>Edit profile</Button>
      </div>

      <section className="space-y-4" aria-labelledby="page-view">
        <h2 id="page-view" className="font-serif text-2xl font-semibold">
          Preview
        </h2>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="View">
          <label className={chip(selected === null)}>
            <input type="radio" name="my-page-year" className="sr-only" checked={selected === null} onChange={() => setYear(null)} />
            All years
          </label>
          {years.map((y) => (
            <label key={y} className={chip(selected === y)}>
              <input type="radio" name="my-page-year" className="sr-only" checked={selected === y} onChange={() => setYear(y)} />
              {y}
            </label>
          ))}
        </div>
        {selected === null ? <MainPagePreview profile={profile} /> : <YearPanel key={selected} year={selected} />}
      </section>

      {editing ? (
        <Dialog title="Edit profile" wide onClose={closeEditor}>
          <AboutCard profile={profile} />
          <Button className="mt-4 w-full" onClick={closeEditor}>
            Close
          </Button>
        </Dialog>
      ) : null}
    </div>
  );
}
