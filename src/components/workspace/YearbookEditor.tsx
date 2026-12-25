"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CATEGORY_LABELS, COPY } from "@/content/en";
import { track } from "@/lib/analytics/client";
import { belongsToYear, isPublicContribution, latestYearOf, primaryUrl, sortByDateDesc, visibleCounts } from "@/lib/domain/publication";
import { CATEGORIES, LIMITS, MAX_FEATURED, type Yearbook } from "@/lib/domain/types";
import { givingYear } from "@/lib/import/sources";
import { absoluteUrl } from "@/lib/site";
import { emptyYearbook } from "@/lib/store/types";
import { useIsClient } from "@/lib/useIsClient";
import { IMAGE_FORMATS, type ImageFormat } from "@/lib/yearbook/layout";
import { buildLinkedInDraft, unverifiedClaims } from "@/lib/yearbook/linkedin";
import { storyPrompts } from "@/lib/yearbook/prompts";
import { CategoryChip } from "../ContributionCard";
import { YearbookView } from "../YearbookView";
import { Button, Counter, EmptyState, Field, Notice, Skeleton, inputClass } from "../ui";
import { useWorkspace } from "./WorkspaceContext";

const CURRENT_YEAR = givingYear();

/** An optional part of the yearbook: closed until you want it, with a one-line summary of what it holds. */
function Part({ id, title, summary, children }: { id: string; title: string; summary: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="border-line bg-card rounded-2xl border" aria-labelledby={`${id}-title`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-body`}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center gap-3 px-5 py-4 text-left"
      >
        <span className="min-w-0 flex-1">
          <span id={`${id}-title`} className="block font-semibold">
            {title}
          </span>
          <span className="text-muted block truncate text-sm">{summary}</span>
        </span>
        <span aria-hidden className={`text-muted text-xl transition-transform ${open ? "rotate-90" : ""}`}>
          ›
        </span>
      </button>
      {open ? (
        <div id={`${id}-body`} className="border-line space-y-4 border-t px-5 pt-4 pb-5">
          {children}
        </div>
      ) : null}
    </section>
  );
}

/**
 * Your Year of Giving Back: the page itself comes first, exactly as others would see it. Everything below it is
 * optional (highlights, your words, numbers, an image, a post); without any of it the yearbook already shows the year.
 */
export function YearbookEditor() {
  const { store, profile, contributions, loading } = useWorkspace();
  const years = useMemo(() => {
    const found = new Set(
      contributions
        .filter(isPublicContribution)
        .map(latestYearOf)
        .filter((y): y is number => y !== null),
    );
    found.add(CURRENT_YEAR);
    return [...found].sort((a, b) => b - a);
  }, [contributions]);
  const [year, setYear] = useState(CURRENT_YEAR);
  const [yearbook, setYearbook] = useState<Yearbook>(emptyYearbook(CURRENT_YEAR));
  const [saved, setSaved] = useState<Yearbook>(emptyYearbook(CURRENT_YEAR));
  const [loadedYear, setLoadedYear] = useState<number | null>(null);
  const [message, setMessage] = useState<{ tone: "success" | "error" | "warning"; text: string } | null>(null);
  const [format, setFormat] = useState<ImageFormat>("landscape");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const isClient = useIsClient();
  const origin = isClient ? window.location.origin : "";

  useEffect(() => {
    let cancelled = false;
    store
      .getYearbook(year)
      .then((y) => {
        if (cancelled) return;
        // Older versions kept a separate favorite; it is now simply the first highlight.
        const loaded = y
          ? { ...y, featuredIds: [...new Set([...(y.favoriteId ? [y.favoriteId] : []), ...y.featuredIds])], favoriteId: null }
          : emptyYearbook(year);
        setYearbook(loaded);
        setSaved(loaded);
      })
      .catch((e) => setMessage({ tone: "error", text: (e as Error).message }))
      .finally(() => !cancelled && setLoadedYear(year));
    return () => {
      cancelled = true;
    };
  }, [store, year]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [message]);

  const eligible = useMemo(
    () => sortByDateDesc(contributions.filter((c) => isPublicContribution(c) && belongsToYear(c, year))),
    [contributions, year],
  );
  const profileUrl = profile?.isPublished ? `${origin}/u/${profile.slug}` : null;
  const linkable = useMemo(
    () => contributions.map((c) => ({ ...c, urls: c.urls.map((u) => ({ ...u, url: absoluteUrl(origin, u.url) })) })),
    [contributions, origin],
  );
  const counts = visibleCounts(contributions, Object.fromEntries(CATEGORIES.map((c) => [c, true])), year);
  const update = (patch: Partial<Yearbook>) => setYearbook((y) => ({ ...y, ...patch }));
  const dirty = JSON.stringify(yearbook) !== JSON.stringify(saved);

  function toggleFeatured(id: string) {
    const selected = yearbook.featuredIds.includes(id);
    if (!selected && yearbook.featuredIds.length >= MAX_FEATURED) {
      setMessage({ tone: "warning", text: `Pick up to ${MAX_FEATURED}. Everything else still appears below them.` });
      return;
    }
    update({ featuredIds: selected ? yearbook.featuredIds.filter((f) => f !== id) : [...yearbook.featuredIds, id] });
  }

  function move(id: string, delta: number) {
    const ids = [...yearbook.featuredIds];
    const index = ids.indexOf(id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    update({ featuredIds: ids });
  }

  async function save(publicationState: Yearbook["publicationState"] = yearbook.publicationState) {
    const next = { ...yearbook, favoriteId: null, publicationState, revision: yearbook.revision + 1 };
    try {
      await store.saveYearbook(next);
      setYearbook(next);
      setSaved(next);
      setMessage({
        tone: "success",
        text:
          publicationState !== saved.publicationState
            ? publicationState === "published"
              ? "Published. Your yearbook page is live."
              : "Unpublished. Only you can see it now."
            : "Saved.",
      });
    } catch (e) {
      setMessage({ tone: "error", text: (e as Error).message || COPY.genericError });
    }
  }

  async function renderImage() {
    setRendering(true);
    try {
      const response = await fetch("/api/image", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          format,
          displayName: profile?.displayName ?? "",
          year,
          headline: yearbook.headline,
          profileUrl: profileUrl ? profileUrl.replace(/^https?:\/\//, "") : "",
          favoriteId: null,
          featuredIds: yearbook.featuredIds,
          countVisibility: yearbook.countVisibility,
          items: eligible.map((c) => ({
            id: c.id,
            title: c.title,
            category: c.category,
            firstPublishedAt: c.firstPublishedAt,
            lastUpdatedAt: c.lastUpdatedAt,
            sourcePlatform: c.sourcePlatform,
          })),
        }),
      });
      if (!response.ok) throw new Error(await response.text());
      const blob = await response.blob();
      track("yearbook_previewed", format);
      setImageUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(blob);
      });
    } catch (e) {
      console.error("image preview failed", e);
      setMessage({ tone: "error", text: "We couldn't create the image. Try again." });
    } finally {
      setRendering(false);
    }
  }

  if (loading || loadedYear !== year || !profile) return <Skeleton />;

  const published = yearbook.publicationState === "published";
  const draftText = yearbook.linkedinDraft;
  const allowedText = [profileUrl ?? "", ...linkable.flatMap((c) => c.urls.map((u) => u.url))].join(" ");
  const strangeLinks = draftText ? unverifiedClaims(draftText, allowedText) : [];
  const shownCounts = CATEGORIES.filter((c) => yearbook.countVisibility[c] && (counts[c] ?? 0) > 0);
  const words = [yearbook.headline && "headline", yearbook.narrative && "story", yearbook.acknowledgments && "thanks"].filter(Boolean);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold">My Year of Giving Back</h1>
        <p className="text-muted mt-1 text-sm">
          A yearbook is an extra page that sums up one year. It is separate from your public profile, which shows everything from all years.
          Pick the year:
        </p>
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Year">
          {years.map((y) => (
            <label
              key={y}
              className={`flex min-h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold ${year === y ? "border-ink bg-ink text-paper" : "border-line bg-card hover:border-ink"}`}
            >
              <input type="radio" name="yb-year" className="sr-only" checked={year === y} onChange={() => setYear(y)} />
              {y}
            </label>
          ))}
        </div>
      </div>

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      <section
        className="border-line bg-card flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center"
        aria-label="Who can see it"
      >
        <span className={`hidden h-2.5 w-2.5 shrink-0 rounded-full sm:block ${published ? "bg-sage" : "bg-muted/50"}`} aria-hidden />
        <div className="w-full min-w-0 flex-1 space-y-1 text-sm">
          <p>
            Your profile:{" "}
            {profile.isPublished ? (
              <>
                <span className="font-semibold">Published</span> ·{" "}
                <Link href={`/u/${profile.slug}`} className="text-accent-strong font-semibold break-all underline">
                  /u/{profile.slug}
                </Link>
              </>
            ) : (
              <>
                <span className="font-semibold">Private</span> ·{" "}
                <Link href="/dashboard/profile" className="underline">
                  publish it from the Profile tab
                </Link>
              </>
            )}
          </p>
          <p>
            Yearbook {year}:{" "}
            {published ? (
              <>
                <span className="font-semibold">Published</span> ·{" "}
                <Link href={`/u/${profile.slug}/${year}`} className="text-accent-strong font-semibold break-all underline">
                  /u/{profile.slug}/{year}
                </Link>
              </>
            ) : (
              <>
                <span className="font-semibold">Private</span>. Below is how it will look.
              </>
            )}
          </p>
        </div>
        {profile.isPublished ? (
          <Button
            variant={published ? "secondary" : "primary"}
            className="w-full sm:w-auto sm:shrink-0"
            onClick={() => void save(published ? "draft" : "published")}
          >
            {published ? `Unpublish ${year}` : `Publish my ${year} yearbook`}
          </Button>
        ) : null}
      </section>

      <section
        aria-label={`Preview of your ${year} yearbook`}
        className="border-line bg-paper overflow-hidden rounded-3xl border shadow-sm"
      >
        <p className="bg-paper-2 text-muted border-line border-b px-4 py-2 text-xs font-semibold tracking-wider uppercase">
          {published ? "Your yearbook page" : "Preview · only you can see this"}
        </p>
        <div className="p-4 sm:p-8">
          {eligible.length === 0 ? (
            <EmptyState title={`Nothing from ${year} yet`}>Add or accept contributions from {year}, or pick another year.</EmptyState>
          ) : (
            <YearbookView profile={profile} yearbook={yearbook} contributions={contributions} />
          )}
        </div>
      </section>

      {eligible.length > 0 ? (
        <>
          <h2 className="font-serif text-xl font-semibold">Make it yours (all optional)</h2>
          <div className="space-y-3">
            <Part
              id="pick"
              title="Highlights"
              summary={
                yearbook.featuredIds.length
                  ? `${yearbook.featuredIds.length} chosen`
                  : `None chosen: your latest ${Math.min(3, eligible.length)} go first`
              }
            >
              <p className="text-muted text-sm">
                Up to {MAX_FEATURED}, shown first on the page and on the image. The first one leads. Everything else still appears below.
              </p>
              <ul className="divide-line border-line divide-y rounded-xl border">
                {eligible.map((c) => {
                  const selected = yearbook.featuredIds.includes(c.id);
                  const position = yearbook.featuredIds.indexOf(c.id);
                  return (
                    <li key={c.id} className={`flex flex-wrap items-center gap-3 px-3 py-3 ${selected ? "bg-accent-soft/30" : ""}`}>
                      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                        <input type="checkbox" checked={selected} onChange={() => toggleFeatured(c.id)} className="h-5 w-5 shrink-0" />
                        <span className="min-w-0">
                          <span className="block font-medium break-words">
                            {selected ? <span className="text-accent-strong mr-1">{position + 1}.</span> : null}
                            {c.title}
                          </span>
                          <CategoryChip category={c.category} github={c.sourcePlatform === "github"} />
                        </span>
                      </label>
                      {primaryUrl(c) ? (
                        <a
                          href={primaryUrl(c)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-accent-strong text-sm font-semibold hover:underline"
                          aria-label={`Open ${c.title} (opens in a new tab)`}
                        >
                          Open ↗
                        </a>
                      ) : null}
                      {selected && yearbook.featuredIds.length > 1 ? (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            aria-label={`Move ${c.title} up`}
                            onClick={() => move(c.id, -1)}
                            disabled={position === 0}
                          >
                            ↑
                          </Button>
                          <Button
                            variant="ghost"
                            aria-label={`Move ${c.title} down`}
                            onClick={() => move(c.id, 1)}
                            disabled={position === yearbook.featuredIds.length - 1}
                          >
                            ↓
                          </Button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </Part>

            <Part
              id="story"
              title="Your words"
              summary={words.length ? `Has a ${words.join(", ")}` : "A headline, your story and a thank-you"}
            >
              <Field label="Headline" htmlFor="yb-headline" hint="One line. Example: A year of small tools and first-time speakers.">
                <input
                  id="yb-headline"
                  value={yearbook.headline}
                  onChange={(e) => update({ headline: e.target.value })}
                  className={inputClass}
                  maxLength={LIMITS.headline}
                />
              </Field>
              <Field label="Your story" htmlFor="yb-story" hint="What did you share, and why? Nothing here is generated.">
                <textarea
                  id="yb-story"
                  rows={5}
                  value={yearbook.narrative}
                  onChange={(e) => update({ narrative: e.target.value })}
                  className={inputClass}
                />
                <Counter value={yearbook.narrative} max={LIMITS.narrative} />
                {!yearbook.narrative.trim() ? (
                  <div className="text-muted mt-2 text-sm">
                    <p>Not sure how to start? Answer one of these:</p>
                    <ul className="mt-1 list-inside list-disc">
                      {storyPrompts(eligible, yearbook.featuredIds[0] ?? null).map((prompt) => (
                        <li key={prompt}>{prompt}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </Field>
              <Field label="Thank you" htmlFor="yb-thanks" hint="People and communities who made it possible.">
                <textarea
                  id="yb-thanks"
                  rows={2}
                  value={yearbook.acknowledgments}
                  onChange={(e) => update({ acknowledgments: e.target.value })}
                  className={inputClass}
                />
                <Counter value={yearbook.acknowledgments} max={LIMITS.acknowledgments} />
              </Field>
            </Part>

            <Part id="numbers" title="Numbers" summary={shownCounts.length ? `${shownCounts.length} shown` : "Off: no counts are shown"}>
              <p className="text-muted text-sm">A plain count per category. No totals, no charts, no rankings.</p>
              <div className="grid gap-1 sm:grid-cols-2">
                {CATEGORIES.filter((c) => (counts[c] ?? 0) > 0).map((c) => (
                  <label key={c} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="h-5 w-5"
                      checked={!!yearbook.countVisibility[c]}
                      onChange={(e) => update({ countVisibility: { ...yearbook.countVisibility, [c]: e.target.checked } })}
                    />
                    Show “{counts[c]} {CATEGORY_LABELS[c].toLowerCase()}”
                  </label>
                ))}
              </div>
            </Part>

            <Part id="image" title="Image to share" summary={imageUrl ? "Ready to download" : "A picture of your year for social media"}>
              <div className="flex flex-wrap items-center gap-2">
                {(Object.keys(IMAGE_FORMATS) as ImageFormat[]).map((f) => (
                  <label
                    key={f}
                    className={`cursor-pointer rounded-lg border px-3 py-2 text-sm ${format === f ? "border-ink bg-ink text-paper" : "border-line"}`}
                  >
                    <input type="radio" name="format" className="sr-only" checked={format === f} onChange={() => setFormat(f)} />
                    {IMAGE_FORMATS[f].label}
                  </label>
                ))}
              </div>
              <Button variant="primary" onClick={() => void renderImage()} disabled={rendering}>
                {rendering ? "Creating…" : imageUrl ? "Create it again" : "Create image"}
              </Button>
              {profileUrl ? null : <p className="text-muted text-sm">Until your profile is public, the image has no link or QR code.</p>}
              {imageUrl ? (
                <div className="space-y-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
                  <img src={imageUrl} alt={`Your ${year} yearbook image`} className="border-line w-full max-w-2xl rounded-xl border" />
                  <a
                    href={imageUrl}
                    download={`giveback-${year}-${format}.png`}
                    className="bg-ink text-paper inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold"
                  >
                    Download PNG
                  </a>
                </div>
              ) : null}
            </Part>

            <Part id="post" title="Post to share" summary={draftText ? "Drafted" : "A LinkedIn post with your highlights and their links"}>
              <Button
                onClick={() =>
                  update({
                    linkedinDraft: buildLinkedInDraft({ profile, yearbook, contributions: linkable, profileUrl }),
                  })
                }
              >
                {draftText ? "Write it again" : "Write my post"}
              </Button>
              {draftText ? (
                <>
                  <label htmlFor="yb-post" className="sr-only">
                    LinkedIn post
                  </label>
                  <textarea
                    id="yb-post"
                    rows={14}
                    value={draftText}
                    onChange={(e) => update({ linkedinDraft: e.target.value })}
                    className={`${inputClass} font-mono text-sm`}
                  />
                  <Counter value={draftText} max={LIMITS.linkedin} />
                  {strangeLinks.length ? (
                    <Notice tone="warning">These links aren&apos;t in your catalog: {strangeLinks.join(", ")}</Notice>
                  ) : null}
                  <Button
                    variant="primary"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(draftText)
                        .then(() => setMessage({ tone: "success", text: "Copied. Paste it into LinkedIn." }))
                        .catch(() => setMessage({ tone: "error", text: "Copy didn't work. Select the text and copy it by hand." }))
                    }
                  >
                    Copy post
                  </Button>
                </>
              ) : null}
            </Part>
          </div>
        </>
      ) : null}

      {dirty ? (
        <div className="border-line bg-paper/95 sticky bottom-20 z-20 flex items-center gap-3 rounded-2xl border p-3 shadow-lg backdrop-blur sm:bottom-4">
          <p className="flex-1 text-sm">You have changes that aren&apos;t saved.</p>
          <Button variant="primary" onClick={() => void save()}>
            Save
          </Button>
        </div>
      ) : null}
    </div>
  );
}
