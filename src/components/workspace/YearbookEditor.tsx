"use client";
import { givingYear } from "@/lib/import/sources";
import { track } from "@/lib/analytics/client";
import { storyPrompts } from "@/lib/yearbook/prompts";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CATEGORY_LABELS, COPY } from "@/content/en";
import {
  DEFAULT_HIGHLIGHTS,
  belongsToYear,
  isPublicContribution,
  latestYearOf,
  primaryUrl,
  sortByDateDesc,
  visibleCounts,
} from "@/lib/domain/publication";
import { CATEGORIES, LIMITS, MAX_FEATURED, type Yearbook } from "@/lib/domain/types";
import { emptyYearbook } from "@/lib/store/types";
import { buildLinkedInDraft, unverifiedClaims } from "@/lib/yearbook/linkedin";
import { IMAGE_FORMATS, type ImageFormat } from "@/lib/yearbook/layout";
import { absoluteUrl } from "@/lib/site";
import { useIsClient } from "@/lib/useIsClient";
import { CategoryChip } from "../ContributionCard";
import { YearbookView } from "../YearbookView";
import { Button, Counter, EmptyState, Field, Notice, Skeleton, inputClass } from "../ui";
import { useWorkspace } from "./WorkspaceContext";

const CURRENT_YEAR = givingYear();

export function YearbookEditor() {
  const { store, profile, setProfile, contributions, loading } = useWorkspace();
  const [nameDraft, setNameDraft] = useState("");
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
  const [loadedYear, setLoadedYear] = useState<number | null>(null);
  const ready = loadedYear === year;
  const [message, setMessage] = useState<{ tone: "success" | "error" | "warning"; text: string } | null>(null);
  const [format, setFormat] = useState<ImageFormat>("landscape");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const isClient = useIsClient();
  const origin = isClient ? window.location.origin : "";

  useEffect(() => {
    let cancelled = false;
    store
      .getYearbook(year)
      .then((y) => !cancelled && setYearbook(y ?? emptyYearbook(year)))
      .catch((e) => setMessage({ tone: "error", text: (e as Error).message }))
      .finally(() => !cancelled && setLoadedYear(year));
    return () => {
      cancelled = true;
    };
  }, [store, year]);

  const eligible = useMemo(
    () => sortByDateDesc(contributions.filter((c) => isPublicContribution(c) && belongsToYear(c, year))),
    [contributions, year],
  );
  // Only a published profile has a real address; before that the card and the post carry no link or QR.
  const profileUrl = profile && store.kind === "account" && profile.isPublished ? `${origin}/u/${profile.slug}` : null;
  const linkable = useMemo(
    () => contributions.map((c) => ({ ...c, urls: c.urls.map((u) => ({ ...u, url: absoluteUrl(origin, u.url) })) })),
    [contributions, origin],
  );
  const counts = visibleCounts(contributions, Object.fromEntries(CATEGORIES.map((c) => [c, true])), year);
  const update = (patch: Partial<Yearbook>) => setYearbook((y) => ({ ...y, ...patch }));

  function toggleFeatured(id: string) {
    const selected = yearbook.featuredIds.includes(id);
    if (!selected && yearbook.featuredIds.length >= MAX_FEATURED) {
      setMessage({ tone: "warning", text: `Pick up to ${MAX_FEATURED} highlights. Your profile still shows everything else.` });
      return;
    }
    const featuredIds = selected ? yearbook.featuredIds.filter((f) => f !== id) : [...yearbook.featuredIds, id];
    update({ featuredIds, favoriteId: featuredIds.includes(yearbook.favoriteId ?? "") ? yearbook.favoriteId : null });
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
    const next = { ...yearbook, publicationState, revision: yearbook.revision + 1 };
    try {
      await store.saveYearbook(next);
      setYearbook(next);
      setMessage({
        tone: "success",
        text:
          publicationState === "published"
            ? "Published. Your yearbook page is live."
            : store.kind === "sandbox"
              ? "Saved in this browser."
              : "Saved as a draft.",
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
          favoriteId: yearbook.favoriteId,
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

  if (loading || !ready) return <Skeleton />;
  if (!profile && store.kind === "account") return <Notice tone="info">Create your profile first.</Notice>;

  const draftText = yearbook.linkedinDraft;
  const allowedText = [profileUrl ?? "", ...linkable.flatMap((c) => c.urls.map((u) => u.url))].join(" ");
  const strangeLinks = draftText ? unverifiedClaims(draftText, allowedText) : [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        {years.length > 1 ? (
          <>
            <label className="text-sm font-semibold" htmlFor="yb-year">
              Year
            </label>
            <select
              id="yb-year"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="border-line min-h-10 cursor-pointer rounded-lg border bg-white px-3"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </>
        ) : (
          <h2 className="font-serif text-2xl font-semibold">My Year of Giving Back {year}</h2>
        )}
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${yearbook.publicationState === "published" ? "bg-sage-soft text-sage" : "bg-paper-2"}`}
        >
          {yearbook.publicationState === "published" ? "Published" : "Draft"}
        </span>
      </div>

      {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}

      <section className="border-line bg-card rounded-2xl border p-5" aria-labelledby="pick">
        <h2 id="pick" className="font-serif text-2xl font-semibold">
          1. Pick your highlights <span className="text-muted text-base font-normal">(optional)</span>
        </h2>
        <p className="text-muted mt-1 text-sm">
          Up to {MAX_FEATURED}, and mark one as your favorite. If you skip this, your yearbook shows your latest {DEFAULT_HIGHLIGHTS}.
        </p>
        {eligible.length === 0 ? (
          <div className="mt-4">
            <EmptyState title={`No approved contributions from ${year} yet`}>Add or accept some first, or pick another year.</EmptyState>
          </div>
        ) : (
          <ul className="divide-line border-line mt-4 divide-y rounded-xl border">
            {eligible.map((c) => {
              const selected = yearbook.featuredIds.includes(c.id);
              const position = yearbook.featuredIds.indexOf(c.id);
              return (
                <li key={c.id} className={`flex flex-wrap items-center gap-3 px-3 py-3 ${selected ? "bg-accent-soft/30" : ""}`}>
                  <label className="flex flex-1 items-center gap-3">
                    <input type="checkbox" checked={selected} onChange={() => toggleFeatured(c.id)} className="h-5 w-5" />
                    <span className="min-w-0">
                      <span className="block font-medium">{c.title}</span>
                      <CategoryChip category={c.category} />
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
                  {selected ? (
                    <div className="flex items-center gap-1">
                      <label className="flex items-center gap-1 text-sm">
                        <input
                          type="radio"
                          name="favorite"
                          checked={yearbook.favoriteId === c.id}
                          onChange={() => update({ favoriteId: c.id })}
                        />
                        Favorite
                      </label>
                      <Button variant="ghost" aria-label={`Move ${c.title} up`} onClick={() => move(c.id, -1)} disabled={position === 0}>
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
        )}
      </section>

      <section className="border-line bg-card space-y-4 rounded-2xl border p-5" aria-labelledby="story">
        <h2 id="story" className="font-serif text-2xl font-semibold">
          2. In your words <span className="text-muted text-base font-normal">(optional)</span>
        </h2>
        <p className="text-muted text-sm">Everything here is optional. Without it, your yearbook still shows what you shared.</p>
        <Field
          label="Headline"
          htmlFor="yb-headline"
          hint="One line, in your words. Example: A year of small tools and first-time speakers."
        >
          <input
            id="yb-headline"
            value={yearbook.headline}
            onChange={(e) => update({ headline: e.target.value })}
            className={inputClass}
            maxLength={LIMITS.headline}
          />
        </Field>
        <Field label="Your story" htmlFor="yb-story" hint="What did you share, and why? This is yours to write; nothing here is generated.">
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
              <p>Not sure how to start? Answer one of these in your own words:</p>
              <ul className="mt-1 list-inside list-disc">
                {storyPrompts(eligible, yearbook.favoriteId).map((prompt) => (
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
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">Show numbers (off by default)</summary>
          <p className="text-muted mt-1 text-xs">Show a plain count for a category. No totals, no charts, no rankings.</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {CATEGORIES.filter((c) => (counts[c] ?? 0) > 0).map((c) => (
              <label key={c} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!yearbook.countVisibility[c]}
                  onChange={(e) => update({ countVisibility: { ...yearbook.countVisibility, [c]: e.target.checked } })}
                />
                Show “{counts[c]} {CATEGORY_LABELS[c].toLowerCase()}”
              </label>
            ))}
          </div>
        </details>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => void save()}>
            Save
          </Button>
          <Button
            onClick={() => {
              if (!showPreview) track("yearbook_previewed", store.kind);
              setShowPreview((v) => !v);
            }}
            aria-expanded={showPreview}
          >
            {showPreview ? "Hide preview" : "Preview the yearbook page"}
          </Button>
        </div>
        {showPreview && profile ? (
          <div className="border-line bg-paper mt-4 rounded-2xl border p-4 sm:p-8">
            <YearbookView profile={profile} yearbook={yearbook} contributions={contributions} />
          </div>
        ) : null}
      </section>

      <section className="border-line bg-card space-y-4 rounded-2xl border p-5" aria-labelledby="share-image">
        <h2 id="share-image" className="font-serif text-2xl font-semibold">
          3. Create your image
        </h2>
        {profile && !profile.displayName ? (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const displayName = nameDraft.trim();
              if (!displayName) return;
              const next = { ...profile, displayName };
              void store
                .saveProfile(next)
                .then(() => setProfile(next))
                .catch((err: Error) => setMessage({ tone: "error", text: err.message || COPY.genericError }));
            }}
          >
            <Field label="Your name on the image" htmlFor="yb-name">
              <input
                id="yb-name"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className={inputClass}
                maxLength={LIMITS.displayName}
                autoComplete="name"
              />
            </Field>
            <Button type="submit">Use this name</Button>
          </form>
        ) : null}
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
          <Button variant="primary" onClick={() => void renderImage()} disabled={rendering}>
            {rendering ? "Creating…" : "Create image"}
          </Button>
        </div>
        {profileUrl ? null : (
          <Notice tone="info">
            Your profile isn&apos;t published yet, so the image has no link or QR code and the post has no profile link. Publish it, then
            create the final image.
          </Notice>
        )}
        {imageUrl ? (
          <div className="space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
            <img src={imageUrl} alt={`Preview of your ${year} yearbook image`} className="border-line w-full max-w-2xl rounded-xl border" />
            <a
              href={imageUrl}
              download={`giveback-${year}-${format}.png`}
              className="bg-ink text-paper inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold"
            >
              Download PNG
            </a>
          </div>
        ) : (
          <p className="text-muted text-sm">The image shows your favorite, your highlights, any numbers you chose and your profile link.</p>
        )}
      </section>

      <section className="border-line bg-card space-y-4 rounded-2xl border p-5" aria-labelledby="post">
        <h2 id="post" className="font-serif text-2xl font-semibold">
          4. Write your post
        </h2>
        <p className="text-muted text-sm">
          We draft it from your highlights and their real links. You edit it, copy it and post it yourself.
        </p>
        <Button
          onClick={() =>
            update({
              linkedinDraft: buildLinkedInDraft({
                profile: profile ?? { displayName: "", slug: "" },
                yearbook,
                contributions: linkable,
                profileUrl,
              }),
            })
          }
        >
          {draftText ? "Rebuild the draft" : "Draft my post"}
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
            <Notice tone="info">{COPY.reviewBeforePosting}</Notice>
            {strangeLinks.length ? (
              <Notice tone="warning">These links aren&apos;t in your catalog. Check them before posting: {strangeLinks.join(", ")}</Notice>
            ) : null}
            <div className="flex flex-wrap gap-2">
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
              <Button onClick={() => void save()}>Save draft</Button>
            </div>
          </>
        ) : null}
      </section>

      <section className="border-line bg-paper-2 rounded-2xl border p-5" aria-labelledby="publish-yb">
        <h2 id="publish-yb" className="font-serif text-2xl font-semibold">
          5. Publish
        </h2>
        {store.kind === "sandbox" ? (
          <p className="mt-2 text-sm">
            Publishing needs an account.{" "}
            <Link href="/sign-up?from=try" className="text-accent-strong font-semibold underline">
              Sign up
            </Link>{" "}
            and your trial catalog comes with you.
          </p>
        ) : !profile?.isPublished ? (
          <p className="mt-2 text-sm">
            Your profile is private. Publish it first in{" "}
            <Link href="/dashboard/settings" className="font-semibold underline">
              Profile &amp; privacy
            </Link>
            ; then this yearbook can go live.
          </p>
        ) : yearbook.publicationState === "published" ? (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Link href={`/u/${profile.slug}/${year}`} className="text-accent-strong font-semibold underline">
              View your yearbook page
            </Link>
            <Button onClick={() => void save("draft")}>Unpublish</Button>
          </div>
        ) : (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <p className="text-sm">Anyone with the link will see your highlights, story, thanks and the numbers you chose.</p>
            <Button variant="primary" onClick={() => void save("published")}>
              Publish yearbook
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
